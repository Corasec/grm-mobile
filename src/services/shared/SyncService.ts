import { Database, Model, Q } from '@nozbe/watermelondb';
import { sanitizedRaw } from '@nozbe/watermelondb/RawRecord';
import { SyncDatabaseChangeSet, synchronize } from '@nozbe/watermelondb/sync';
import { watermelonController } from './BaseService';
import { TABLE_NAMES } from '../../migrations/tableName';
import { Syncable } from './types';
import { databaseServiceInstance } from '../../utils/storageManager';
import schema from '../../migrations/appSchema';
import { isRefusedByServer, isServerId, refusalMessage, refusedField } from './syncErrors';
import { logActivity } from '../../utils/activityLog';
import AsyncStorage from '@react-native-async-storage/async-storage';
import request from '../../utils/request';
import { setScreensReadThePhone } from './readMode';

// Local database schema version, shown with the app version for support.
export const DB_VERSION = schema.version;

/**
 * Each reception asks again for what changed a little before the previous one: a phone clock
 * ahead of the server, or a change saved on the server during the previous reception, is not
 * missed. Receiving a record twice is harmless.
 */
/** Date of last reception kept when the first one was not complete: everything is asked again. */
export const FIRST_RECEPTION_INCOMPLETE = 1;

type SyncMode = 'full' | 'send';
/** Saves made within this time are sent together. */
export const SEND_GROUP_MS = 1000;
export const SEND_RETRY_DELAYS_MS = [5 * 1000, 30 * 1000, 2 * 60 * 1000, 5 * 60 * 1000];

/** Configuration lists asked again at most once an hour. */
export const REFERENCE_REFRESH_MS = 60 * 60 * 1000;
const ISSUE_LIST_TABLES: string[] = [TABLE_NAMES.issue];

/**
 * Time given by the server ("2026-12-28T10:10:14.123456Z"): the fraction is cut to milliseconds,
 * which every JavaScript engine reads (cut downward: at worst a change is received twice).
 */
export function serverTime(value: string): number {
  return Date.parse(String(value).replace(/(\.\d{3})\d+/, '$1'));
}

/** Server time of the last answer of /issues/sync/ (same as the date of the last reception). */
export const SYNC_CURSOR_KEY = 'issue-sync-cursor';
export const REFERENCES_VERSION_KEY = 'issue-sync-references-version';
/** Pages of /issues/sync/ read in one synchronisation (the rest comes with the next one). */
export const SYNC_MAX_PAGES = 100;

export const PULL_MARGIN_MS = 10 * 60 * 1000;

/** Why the server did not take something from this phone (shown to the person). */
export type SyncRefusal = {
  table: string;
  id: string;
  message: string;
  /** Field the server complains about (null when it is not about one field). */
  field?: string | null;
  /** created: still on the phone, sent again at each synchronisation. update: the server version was restored. */
  kind: 'created' | 'update';
  trackingCode?: string | null;
};

type ServerId = { table: string; localId: string; serverId: string; parentId?: string };

type TableChanges = { created: any[]; updated: any[]; deleted: string[] };

const CHILD_TABLES: string[] = [TABLE_NAMES.issueComment, TABLE_NAMES.issueAttachment];

export class SyncService {
  isSyncFinished = true;

  private refusals = new Map<string, SyncRefusal>();
  private refusalListeners = new Set<(refusals: SyncRefusal[]) => void>();

  constructor(
    private syncables: Syncable[] = [],
    private childSyncables: Syncable[] = []
  ) {}

  register(syncable: Syncable) {
    this.syncables.push(syncable);
  }

  registerChildSyncables(syncable: Syncable) {
    this.childSyncables.push(syncable);
  }

  removeAll() {
    this.syncables = [];
    this.childSyncables = [];
  }

  private syncListeners = new Set<(mode: SyncMode) => void>();

  private running: Promise<void> | null = null;
  private lastSyncAt = 0;

  /**
   * Called after each synchronisation that ran (not when it was skipped because another one was
   * running): the screens reload then, never in a loop on skipped attempts. The mode tells a
   * complete synchronisation ('full') from a sending only ('send').
   */
  onSyncFinished(listener: (mode: SyncMode) => void): () => void {
    this.syncListeners.add(listener);
    return () => this.syncListeners.delete(listener);
  }

  /** A sending was asked while a synchronisation ran: done right after it. */
  private sendRequested = false;
  private sendTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryIndex = 0;
  /** Last complete reception of the configuration lists. */
  private referencesAt = 0;
  /** Something could not be sent for lack of an answer (network, server down): retried later. */
  private sendFailed = false;

  /**
   * Full synchronisation (reception then sending). One at a time: a call made while one runs
   * waits for that one (never two in a row for nothing); what is saved meanwhile is sent by
   * requestSend().
   */
  syncAll(): Promise<void> {
    if (this.running) return this.running;
    return this.start('full');
  }

  /**
   * What was just saved on the phone is sent in the background, without reception (a few
   * requests only). Grouped: the saves made within a second (status, step, files) go together.
   * Asked during a synchronisation: done right after it.
   */
  requestSend(delayMs = SEND_GROUP_MS): void {
    if (this.sendTimer) clearTimeout(this.sendTimer);
    this.sendTimer = setTimeout(() => {
      this.sendTimer = null;
      if (this.running) {
        this.sendRequested = true;
        return;
      }
      this.start('send').catch(() => undefined);
    }, delayMs);
  }

  private start(mode: SyncMode): Promise<void> {
    this.running = (async () => {
      let ran = false;
      try {
        ran = await this.runSync(mode);
      } finally {
        this.running = null;
        if (ran) {
          if (mode === 'full') this.lastSyncAt = Date.now();
          this.syncListeners.forEach((listener) => {
            try {
              listener(mode);
            } catch (error) {
              console.log('Sync listener error', error);
            }
          });
          this.planRetry();
        } else if (mode === 'send') {
          // Skipped (a save was in progress): tried again in a moment
          this.sendRequested = true;
        }
        if (this.sendRequested) {
          this.sendRequested = false;
          this.requestSend(0);
        }
      }
    })();
    return this.running;
  }

  /** Pending sending and retry stopped (logout, tests). */
  stopTimers(): void {
    if (this.sendTimer) clearTimeout(this.sendTimer);
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.sendTimer = null;
    this.retryTimer = null;
    this.retryIndex = 0;
    this.sendRequested = false;
  }

  /** Not sent for lack of an answer: tried again after 5 s, 30 s, 2 min, then every 5 min. */
  private planRetry() {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (!this.sendFailed) {
      this.retryIndex = 0;
      return;
    }
    const delay = SEND_RETRY_DELAYS_MS[Math.min(this.retryIndex, SEND_RETRY_DELAYS_MS.length - 1)];
    this.retryIndex += 1;
    logActivity('sync', 'sending retried later', { in_s: Math.round(delay / 1000) });
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.requestSend(0);
    }, delay);
  }

  /** Automatic triggers (back to the app): nothing when a synchronisation ran less than minAgeMs ago. */
  syncIfOlderThan(minAgeMs: number): Promise<void> {
    if (Date.now() - this.lastSyncAt < minAgeMs) return Promise.resolve();
    return this.syncAll();
  }

  /** Returns whether a synchronisation ran. */
  private async runSync(mode: SyncMode = 'full'): Promise<boolean> {
    console.log('SYNCING ALL');
    if (!databaseServiceInstance.database) {
      throw new Error('Database not initialized. Call initDB() first.');
    }

    if (!this.isSyncFinished) {
      logActivity('sync', 'skipped: one already running');
      return false;
    }

    if (watermelonController.isManuallyUpdating) {
      logActivity('sync', 'skipped: a save is in progress');
      return false;
    }

    this.isSyncFinished = false;
    const startedAt = Date.now();
    logActivity('sync', mode === 'full' ? 'start' : 'start (sending only)');
    try {
      await this.runSyncSteps(mode);
    } finally {
      // Whatever happened, the next synchronisation can run
      this.isSyncFinished = true;
      logActivity('sync', 'end', { duration_ms: Date.now() - startedAt });
    }
    return true;
  }

  /** Why the server refused a record of this phone (null when it was not refused). */
  getRefusal(table: string, id: string): SyncRefusal | null {
    return this.refusals.get(`${table}:${id}`) ?? null;
  }

  /** Refused issue of the phone, found by its tracking code (the list shows the code). */
  getIssueRefusalByTrackingCode(trackingCode: string | null | undefined): SyncRefusal | null {
    if (!trackingCode) return null;
    for (const refusal of this.refusals.values()) {
      if (refusal.table === TABLE_NAMES.issue && refusal.trackingCode === trackingCode) return refusal;
    }
    return null;
  }

  /** Called after a synchronisation in which the server refused something new. */
  onRefusals(listener: (refusals: SyncRefusal[]) => void): () => void {
    this.refusalListeners.add(listener);
    return () => this.refusalListeners.delete(listener);
  }

  /**
   * One synchronisation, in a single WatermelonDB `synchronize`:
   * 1. reception: lists (issues, reference tables), then all the steps and files of each issue
   *    received; copies kept under a phone id of records the server already has are removed;
   * 2. sending: issues created, issue changes, then steps and files. What is not sent (network,
   *    issue not on the server yet, refusal) stays on the phone for the next synchronisation,
   *    without holding back the rest;
   * 3. records created on the server take the server id on the phone, with their steps and files.
   */
  private async runSyncSteps(mode: SyncMode = 'full'): Promise<void> {
    const database = databaseServiceInstance.database;
    const serverIds: ServerId[] = [];
    const toRestore: string[] = [];
    const refusals: SyncRefusal[] = [];
    this.sendFailed = false;

    try {
      await synchronize({
        database,
        // Sending only: nothing asked to the server, the date of the last reception does not move
        pullChanges: ({ lastPulledAt }) =>
          mode === 'send'
            ? Promise.resolve({ changes: {} as SyncDatabaseChangeSet, timestamp: lastPulledAt ?? FIRST_RECEPTION_INCOMPLETE })
            : this.pull(database, lastPulledAt ?? null),
        pushChanges: ({ changes }) => this.push(changes as any, serverIds, toRestore, refusals),
        sendCreatedAsUpdated: true,
      });
    } catch (error) {
      this.sendFailed = true;
      console.log('Synchronisation not completed', error?.message ?? error);
      logActivity('error', 'synchronisation not completed', { error: error?.message ?? String(error) });
    }

    try {
      await this.applyServerIds(database, serverIds);
    } catch (error) {
      console.log('Server ids not applied', error?.message ?? error);
    }
    await this.restoreFromServer(database, toRestore);
    this.keepRefusals(refusals);
  }

  // --- 1. Reception --------------------------------------------------------------------------

  private async pull(database: Database, lastPulledAt: number | null) {
    // Lists of issues not registered (should not happen): nothing received, and the date of the
    // last reception does not move (it moved before, so the next receptions missed changes)
    if (!this.syncables.some((syncable) => ISSUE_LIST_TABLES.includes(syncable.tableName))) {
      logActivity('sync', 'reception skipped: lists not registered');
      return { changes: {} as SyncDatabaseChangeSet, timestamp: lastPulledAt ?? FIRST_RECEPTION_INCOMPLETE };
    }
    if (!this.syncEndpointMissing) {
      const answer = await this.pullInOneRequest(database, lastPulledAt);
      if (answer) return answer;
    }
    return this.pullList(database, lastPulledAt);
  }

  /** The server has no /issues/sync/ (older version): the lists are read one by one. */
  private syncEndpointMissing = false;

  /**
   * Reception in one request (/issues/sync/, see the server): the issues followed by the user
   * changed since the previous answer, with their steps and files, the issues still followed
   * (the others are removed from the phone) and the version of the configuration lists
   * (downloaded again only when it changed). Null: the server does not offer it.
   */
  private async pullInOneRequest(database: Database, lastPulledAt: number | null) {
    const startedAt = Date.now();
    const storedCursor = await AsyncStorage.getItem(SYNC_CURSOR_KEY).catch(() => null);
    // The date of the last reception is the server time of its answer: else (first time,
    // reception made the other way) everything is asked
    const complete = !!lastPulledAt && lastPulledAt > FIRST_RECEPTION_INCOMPLETE && storedCursor === String(lastPulledAt);
    let since: string | null = complete ? new Date(lastPulledAt as number).toISOString() : null;
    let afterId = 0;
    const changes: Record<string, TableChanges> = {};
    const tableOf = (name: string) => {
      if (!changes[name]) changes[name] = { created: [], updated: [], deleted: [] };
      return changes[name];
    };
    const issueSyncable = this.syncables.find((syncable) => syncable.tableName === TABLE_NAMES.issue && syncable.toLocal);
    if (!issueSyncable) return null;

    let answer: any = null;
    let pages = 0;
    const issueIds: string[] = [];
    try {
      do {
        const params = new URLSearchParams();
        if (since) params.append('since', since);
        if (afterId) params.append('after_id', String(afterId));
        // request() gives the HTTP response: the content is in "data"
        const response: any = await request({ url: '/issues/sync/', method: 'GET', params });
        answer = response?.data;
        if (!answer || !Array.isArray(answer.issues)) throw new Error('Answer of /issues/sync/ not usable');
        pages += 1;
        const children = answer?.children ?? {};
        for (const item of answer?.issues ?? []) {
          const record = issueSyncable.toLocal?.(item);
          if (!record) continue;
          tableOf(TABLE_NAMES.issue).updated.push(record);
          issueIds.push(record.id);
          for (const syncable of this.childSyncables) {
            if (!syncable.syncKey || !syncable.toLocal) continue;
            const records = (children[String(item.id)]?.[syncable.syncKey] ?? [])
              .map((child: any) => syncable.toLocal?.(child, record.id))
              .filter(Boolean);
            const table = tableOf(syncable.tableName);
            table.updated.push(...records);
            table.deleted.push(...(await this.staleChildren(database, syncable.tableName, record.id, records)));
          }
        }
        since = answer?.next?.since ?? null;
        afterId = Number(answer?.next?.after_id ?? 0);
      } while (answer?.more && since && pages < SYNC_MAX_PAGES);
    } catch (error) {
      if (error?.response?.status === 404) {
        this.syncEndpointMissing = true;
        logActivity('sync', 'server without the reception in one request: lists read one by one');
        return null;
      }
      // Not received: the date of the last reception does not move, everything is asked again
      logActivity('sync', 'reception not completed: asked again next time', { error: error?.message });
      return { changes: {} as SyncDatabaseChangeSet, timestamp: lastPulledAt ?? FIRST_RECEPTION_INCOMPLETE };
    }

    const issues = changes[TABLE_NAMES.issue]?.updated ?? [];
    if (issues.length > 0) await this.dropLocalCopies(database, issues, tableOf(TABLE_NAMES.issue));

    // Issues no longer followed (escalated to another committee, reassigned...): removed from the
    // phone with their steps and files, except what was changed on the phone and is not sent yet
    if (Array.isArray(answer?.issue_ids)) {
      await this.removeIssuesNoLongerFollowed(database, new Set(answer.issue_ids.map(String)), tableOf);
    }

    // Configuration lists: only when they changed on the server (or nothing received yet)
    const version = answer?.references_version ?? null;
    const storedVersion = await AsyncStorage.getItem(REFERENCES_VERSION_KEY).catch(() => null);
    let referencesFailed = false;
    if (!complete || !version || version !== storedVersion) {
      for (const syncable of this.syncables) {
        if (!syncable.pullChanges || ISSUE_LIST_TABLES.includes(syncable.tableName)) continue;
        try {
          const result = await syncable.pullChanges({ tableName: syncable.tableName, lastPulledAt: null });
          if (result.failed) referencesFailed = true;
          tableOf(syncable.tableName).updated.push(...result.records);
        } catch (error) {
          referencesFailed = true;
        }
      }
      if (!referencesFailed && version) await AsyncStorage.setItem(REFERENCES_VERSION_KEY, version).catch(() => undefined);
    }

    const cursor = since ? serverTime(since) : NaN;
    if (Number.isNaN(cursor) || answer?.more) {
      // Too many pages for once: what was received is kept, the rest comes next time
      logActivity('sync', 'reception continued next time', { pages, ...this.countChanges(changes) });
      return { changes: changes as SyncDatabaseChangeSet, timestamp: lastPulledAt ?? FIRST_RECEPTION_INCOMPLETE };
    }
    await AsyncStorage.setItem(SYNC_CURSOR_KEY, String(cursor)).catch(() => undefined);
    setScreensReadThePhone(true);
    logActivity('sync', 'reception (one request)', {
      since: complete ? new Date(lastPulledAt as number).toISOString() : 'all',
      pages,
      duration_ms: Date.now() - startedAt,
      references: !complete || version !== storedVersion ? (referencesFailed ? 'failed' : 'downloaded') : 'unchanged',
      ...this.countChanges(changes),
    });
    return { changes: changes as SyncDatabaseChangeSet, timestamp: cursor };
  }

  /** Server issues of the phone not in the followed list, unchanged on the phone. */
  private async removeIssuesNoLongerFollowed(
    database: Database,
    followed: Set<string>,
    tableOf: (name: string) => TableChanges
  ) {
    const local = await database.get(TABLE_NAMES.issue).query().fetch();
    const gone = local
      .filter((record) => isServerId(record.id) && !followed.has(record.id) && (record._raw as any)._status === 'synced')
      .map((record) => record.id);
    if (gone.length === 0) return;
    tableOf(TABLE_NAMES.issue).deleted.push(...gone);
    for (const syncable of this.childSyncables) {
      const children = await database.get(syncable.tableName).query(Q.where('parent_id', Q.oneOf(gone))).fetch();
      const removable = children.filter((child) => (child._raw as any)._status === 'synced').map((child) => child.id);
      tableOf(syncable.tableName).deleted.push(...removable);
    }
    logActivity('sync', 'issues no longer followed removed from the phone', { count: gone.length });
  }

  /** Reception list by list (server without /issues/sync/). */
  private async pullList(database: Database, lastPulledAt: number | null) {
    const startedAt = Date.now();
    // Nothing received completely yet: everything is asked
    const nothingYet = !lastPulledAt || lastPulledAt <= FIRST_RECEPTION_INCOMPLETE;
    const since = nothingYet ? null : Math.max(0, (lastPulledAt as number) - PULL_MARGIN_MS);
    let failed = false;
    const changes: Record<string, TableChanges> = {};
    const tableOf = (name: string) => {
      if (!changes[name]) changes[name] = { created: [], updated: [], deleted: [] };
      return changes[name];
    };

    // Lists (an issue can come from both the reporter and the assignee lists)
    const received = new Map<string, Map<string, any>>();
    // Configuration lists (statuses, categories, types...) change rarely and come whole: asked
    // when the app starts, after a login, then at most once an hour
    const askReferences = nothingYet || Date.now() - this.referencesAt >= REFERENCE_REFRESH_MS;
    let referencesFailed = false;
    for (const syncable of this.syncables) {
      if (!syncable.pullChanges) continue;
      const isReference = !ISSUE_LIST_TABLES.includes(syncable.tableName);
      if (isReference && !askReferences) continue;
      try {
        const result = await syncable.pullChanges({ tableName: syncable.tableName, lastPulledAt: since });
        if (result.failed) {
          failed = true;
          if (isReference) referencesFailed = true;
        }
        const records = received.get(syncable.tableName) ?? new Map<string, any>();
        result.records.forEach((record) => records.set(String(record.id), record));
        received.set(syncable.tableName, records);
      } catch (error) {
        failed = true;
        if (isReference) referencesFailed = true;
      }
    }
    if (askReferences && !referencesFailed) this.referencesAt = Date.now();
    received.forEach((records, name) => {
      tableOf(name).updated = Array.from(records.values());
    });

    const issues = changes[TABLE_NAMES.issue]?.updated ?? [];
    if (issues.length > 0) {
      // Issues kept under a phone id that the server already has (sent, answer lost)
      await this.dropLocalCopies(database, issues, tableOf(TABLE_NAMES.issue));

      // Steps and files: all of those of each issue received
      for (const issue of issues) {
        for (const syncable of this.childSyncables) {
          if (!syncable.fetchChildren) continue;
          const records = await syncable.fetchChildren(String(issue.id));
          if (records === null) {
            failed = true;
            continue;
          }
          const table = tableOf(syncable.tableName);
          table.updated.push(...records);
          table.deleted.push(...(await this.staleChildren(database, syncable.tableName, String(issue.id), records)));
        }
      }
    }

    if (failed && nothingYet) {
      // First reception incomplete: everything is asked again next time, but what was received is
      // kept and what the phone holds is sent now (stopping here blocked every sending after a
      // new login as long as one read failed)
      logActivity('sync', 'reception incomplete (first): everything asked again next time', this.countChanges(changes));
      return { changes: changes as SyncDatabaseChangeSet, timestamp: FIRST_RECEPTION_INCOMPLETE };
    }
    // Something could not be read: the date of the last reception does not move, it is asked again
    logActivity('sync', failed ? 'reception incomplete: asked again next time' : 'reception', {
      since: since ? new Date(since).toISOString() : 'all',
      ...this.countChanges(changes),
    });
    return { changes: changes as SyncDatabaseChangeSet, timestamp: failed ? lastPulledAt : startedAt };
  }

  /** Local issues with a phone id whose tracking code came back from the server. */
  private async dropLocalCopies(database: Database, issues: any[], table: TableChanges) {
    const serverIdByCode = new Map<string, string>();
    issues.forEach((issue) => {
      if (issue.tracking_code) serverIdByCode.set(String(issue.tracking_code), String(issue.id));
    });
    if (serverIdByCode.size === 0) return;
    const copies = await database
      .get(TABLE_NAMES.issue)
      .query(Q.where('tracking_code', Q.oneOf(Array.from(serverIdByCode.keys()))))
      .fetch();
    for (const copy of copies) {
      const serverId = serverIdByCode.get(String((copy._raw as any).tracking_code));
      if (!serverId || copy.id === serverId || isServerId(copy.id)) continue;
      table.deleted.push(copy.id);
      // Its steps and files go to the server issue (those not sent yet are sent with it)
      await database.write(async () => {
        await database.batch(...(await this.prepareParentChange(database, copy.id, serverId)));
      });
    }
  }

  /**
   * Local steps or files of an issue to remove once its full list was read from the server: copies
   * under a phone id of records already sent, records deleted on the server, and steps not sent
   * yet that the server already has (same step identifier).
   */
  private async staleChildren(database: Database, tableName: string, parentId: string, records: any[]) {
    const serverIds = new Set(records.map((record) => String(record.id)));
    const clientIds = new Set(records.map((record) => record.client_id).filter(Boolean));
    const local = await database.get(tableName).query(Q.where('parent_id', parentId)).fetch();
    const stale: string[] = [];
    for (const record of local) {
      const raw: any = record._raw;
      if (serverIds.has(record.id)) continue;
      const sentCopy = raw._status === 'synced';
      const alreadyThere = raw._status === 'created' && raw.client_id && clientIds.has(raw.client_id);
      if (sentCopy || alreadyThere) stale.push(record.id);
    }
    return stale;
  }

  // --- 2. Sending ----------------------------------------------------------------------------

  private async push(
    changes: Record<string, TableChanges>,
    serverIds: ServerId[],
    toRestore: string[],
    refusals: SyncRefusal[]
  ) {
    const rejectedIds: Record<string, string[]> = {};
    const keep = (table: string, id: string, error?: any) => {
      if (!rejectedIds[table]) rejectedIds[table] = [];
      rejectedIds[table].push(id);
      // No answer (network, server down): tried again later; a refusal is not retried this way
      if (error !== undefined && !isRefusedByServer(error)) this.sendFailed = true;
    };
    const issueServerIds = new Map<string, string>();

    const issueTarget = this.syncables.find((syncable) => syncable.tableName === TABLE_NAMES.issue && syncable.pushCreate);
    const issues = changes[TABLE_NAMES.issue];
    if (issues && issueTarget) {
      for (const raw of issues.created) {
        try {
          const serverId = await issueTarget.pushCreate(raw);
          issueServerIds.set(raw.id, serverId);
          serverIds.push({ table: TABLE_NAMES.issue, localId: raw.id, serverId });
        } catch (error) {
          keep(TABLE_NAMES.issue, raw.id, error);
          if (isRefusedByServer(error)) {
            refusals.push({ table: TABLE_NAMES.issue, id: raw.id, kind: 'created', message: refusalMessage(error), field: refusedField(error), trackingCode: raw.tracking_code });
          }
        }
      }
      for (const raw of issues.updated) {
        if (!isServerId(raw.id)) {
          keep(TABLE_NAMES.issue, raw.id);
          continue;
        }
        try {
          await issueTarget.pushUpdate(raw);
        } catch (error) {
          if (isRefusedByServer(error)) {
            // Refused for good (issue closed, no right...): the server version comes back
            toRestore.push(raw.id);
            refusals.push({ table: TABLE_NAMES.issue, id: raw.id, kind: 'update', message: refusalMessage(error), field: refusedField(error), trackingCode: raw.tracking_code });
          } else {
            keep(TABLE_NAMES.issue, raw.id, error);
          }
        }
      }
      // Issues are never deleted on the phone: nothing to send for deletions
    }

    for (const syncable of this.childSyncables) {
      const table = changes[syncable.tableName];
      if (!table || !syncable.pushCreate) continue;
      for (const raw of table.created) {
        const parentId = issueServerIds.get(String(raw.parent_id)) ?? String(raw.parent_id);
        if (!isServerId(parentId)) {
          // Its issue is not on the server yet: sent with it at a next synchronisation
          keep(syncable.tableName, raw.id);
          continue;
        }
        try {
          const serverId = await syncable.pushCreate(raw, { parent_id: parentId });
          serverIds.push({ table: syncable.tableName, localId: raw.id, serverId, parentId });
        } catch (error) {
          keep(syncable.tableName, raw.id, error);
          if (isRefusedByServer(error)) {
            refusals.push({ table: syncable.tableName, id: raw.id, kind: 'created', message: refusalMessage(error), field: refusedField(error) });
          }
        }
      }
      // Steps and files are not changed on the server once sent: nothing to send for updates
    }

    logActivity('sync', 'sending', {
      ...this.countChanges(changes as any, 'pending'),
      server_ids: serverIds.length,
      refused: refusals.length,
      kept: Object.values(rejectedIds).reduce((total: number, ids: any) => total + (ids?.length ?? 0), 0),
    });
    return { experimentalRejectedIds: rejectedIds };
  }

  // --- 3. Server ids on the phone ------------------------------------------------------------

  private async applyServerIds(database: Database, serverIds: ServerId[]) {
    for (const item of serverIds) {
      await database.write(async () => {
        const collection = database.get(item.table);
        const operations: Model[] = [];
        const local = await findOrNull(collection, item.localId);
        if (local) {
          const existing = await findOrNull(collection, item.serverId);
          if (!existing) {
            const raw: any = { ...local._raw, id: item.serverId };
            if (item.parentId) raw.parent_id = item.parentId;
            // Changed again on the phone during the synchronisation: still to send (as a change)
            if (raw._status === 'created') raw._status = 'updated';
            operations.push(collection.prepareCreateFromDirtyRaw(raw));
          }
          operations.push(local.prepareDestroyPermanently());
        }
        if (item.table === TABLE_NAMES.issue) {
          operations.push(...(await this.prepareParentChange(database, item.localId, item.serverId)));
        }
        if (operations.length) await database.batch(...operations);
      });
    }
  }

  /** Steps and files of an issue moved to another id of the same issue (their status is kept). */
  private async prepareParentChange(database: Database, fromId: string, toId: string): Promise<Model[]> {
    const operations: Model[] = [];
    for (const tableName of CHILD_TABLES) {
      const children = await database.get(tableName).query(Q.where('parent_id', fromId)).fetch();
      children.forEach((child) =>
        operations.push(
          child.prepareUpdate((record) => {
            (record._raw as any).parent_id = toId;
          })
        )
      );
    }
    return operations;
  }

  /** Issues whose change was refused for good: the server version replaces the local one. */
  private async restoreFromServer(database: Database, ids: string[]) {
    const issueTarget = this.syncables.find((syncable) => syncable.tableName === TABLE_NAMES.issue && syncable.fetchOne);
    if (!issueTarget) return;
    for (const id of ids) {
      try {
        const serverVersion = await issueTarget.fetchOne(id);
        if (!serverVersion) continue;
        await database.write(async () => {
          const collection = database.get(TABLE_NAMES.issue);
          const local = await findOrNull(collection, id);
          const raw: any = sanitizedRaw({ ...serverVersion, id, _status: 'synced', _changed: '' }, collection.schema);
          if (local) {
            await database.batch(
              local.prepareUpdate((record) => {
                Object.assign(record._raw, raw);
              })
            );
          } else {
            await database.batch(collection.prepareCreateFromDirtyRaw(raw));
          }
        });
      } catch (error) {
        console.log('Issue not restored from the server', id, error?.message ?? error);
      }
    }
  }

  /** Number of records per table (for the activity log). */
  private countChanges(changes: Record<string, any>, prefix = '') {
    const counts: Record<string, number> = {};
    Object.keys(changes ?? {}).forEach((table) => {
      const change = changes[table] ?? {};
      const total = (change.created?.length ?? 0) + (change.updated?.length ?? 0) + (change.deleted?.length ?? 0);
      if (total > 0) counts[`${prefix ? prefix + '_' : ''}${table}`] = total;
    });
    return counts;
  }

  private keepRefusals(refusals: SyncRefusal[]) {
    refusals.forEach((refusal) =>
      logActivity('sync', `refused by the server (${refusal.kind})`, { table: refusal.table, id: refusal.id, field: refusal.field })
    );
    const previous = this.refusals;
    // Pending records refused again stay listed; restored changes are reported once
    this.refusals = new Map(
      refusals.filter((refusal) => refusal.kind === 'created').map((refusal) => [`${refusal.table}:${refusal.id}`, refusal])
    );
    const fresh = refusals.filter((refusal) => refusal.kind === 'update' || !previous.has(`${refusal.table}:${refusal.id}`));
    if (fresh.length === 0) return;
    this.refusalListeners.forEach((listener) => {
      try {
        listener(fresh);
      } catch (error) {
        console.log('Refusal listener error', error);
      }
    });
  }
}

async function findOrNull(collection: any, id: string): Promise<Model | null> {
  try {
    return await collection.find(id);
  } catch (error) {
    return null;
  }
}

export const syncServiceInstance = new SyncService();
