import type { Model } from '@nozbe/watermelondb';
import { Q, RawRecord } from '@nozbe/watermelondb';
import NetInfo from '@react-native-community/netinfo';
import { BaseLocalRepository, LocalGetAllEventInfo, LatestValueAtCurrentPage } from '../../repositories/shared/BaseLocalRepository';
import { BaseRemoteRepository } from '../../repositories/shared/BaseRemoteRepository';
import { SortOrder } from '@nozbe/watermelondb/QueryDescription';
import { TABLE_NAMES } from '../../migrations/tableName';
import { prepareMarkAsSynced } from '@nozbe/watermelondb/sync/impl/helpers';
import { isServerId } from './syncErrors';
import { databaseServiceInstance } from '../../utils/storageManager';
import type { OfflinePagingInitialTrackingInfo, OfflinePaginatedListRequestControls } from './types';

export type WatermelonId = string;
export type CreatedResponseWithBackendId = unknown;

class WatermelonController {
  isManuallyUpdating = false;
}

export const watermelonController = new WatermelonController();

export type EndOfList = {
  detail: string;
};

/**
 * A change could not be sent at once although the phone is online (server not reached, answer
 * lost): send it with a synchronisation a few seconds later instead of the next round.
 */
const KEPT_SYNC_DELAY_MS = 5 * 1000;
let keptTimer: ReturnType<typeof setTimeout> | null = null;
export function keptForSync() {
  if (keptTimer) clearTimeout(keptTimer);
  keptTimer = setTimeout(() => {
    keptTimer = null;
    // Imported here: the synchronisation service itself uses this module
    const { syncServiceInstance } = require('./SyncService');
    syncServiceInstance?.syncAll?.().catch?.(() => undefined);
  }, KEPT_SYNC_DELAY_MS);
}

import { logActivity } from '../../utils/activityLog';

/**
 * The connection state given by the phone is only a hint: it said "offline" while the server
 * answered (the synchronisation, which does not ask it, kept working), and the screens then read
 * the copy kept on the phone instead of the server: issues missing from the lists, old status,
 * steps missing from the history, actions kept on the phone. The server is always tried first;
 * the copy on the phone is used when it does not answer. A wrong hint is logged.
 */
function logWrongOfflineHint(state: any, what: string) {
  if (state && state.isConnected === false) {
    console.log(`[BaseService] Phone said offline (${state.type}), server answered: ${what}`);
    logActivity('net', 'phone said offline, the server answered', { what, type: state.type });
  }
}

export class BaseService<T> {
  forcePaginateFromLocalNoAccessToBackendList = false;
  constructor(
    private localRepository: BaseLocalRepository<T>,
    private remoteRepository: BaseRemoteRepository<T>
  ) {}

  async bulkCreate(entries: T[]): Promise<void> {
    let formattedEntries = entries.slice();
    for (let index = 0; index < entries.length; index++) {
      const element = formattedEntries[index];
      formattedEntries[index] = this.localRepository.fromRemoteToLocal(element);
    }
    this.localRepository.bulkCreate(formattedEntries);
  }

  /**
   * Save an item on the phone and, when online, on the server.
   *
   * - Item already on the server (server id): sent as an update. Accepted: the local copy is marked
   *   synced (the synchronisation will not send it again). Not sent: it waits for the next
   *   synchronisation, which also handles a refusal.
   * - New item (no id yet): sent as a creation. Accepted: kept locally with the server id. Not
   *   sent: kept with a phone id, the synchronisation sends it later.
   * - Offline: saved on the phone only.
   */
  async upsert(item: any): Promise<any | null> {
    watermelonController.isManuallyUpdating = true;
    try {
      const state = await NetInfo.fetch();
      {
        const payload: any = this.localRepository.fromLocalToRemote(item);
        if (isServerId(payload?.id)) {
          try {
            await this.remoteRepository.update(payload.id, payload);
            logWrongOfflineHint(state, 'update');
            const saved = await this.localRepository.upsert(item);
            await markRecordSynced(saved);
            return saved;
          } catch (error) {
            console.log('[BaseService] Update kept for the next synchronisation', error?.message);
            logActivity('data', 'change kept on the phone for the next synchronisation', { table: this.localRepository.tableName, error: error?.message });
          }
        } else if (!item?.id) {
          try {
            const created: any = await this.remoteRepository.create(payload);
            const serverId = created?.data?.id;
            if (serverId != null) {
              logWrongOfflineHint(state, 'creation');
              return await this.localRepository.upsert(item, serverId);
            }
          } catch (error) {
            console.log('[BaseService] Creation kept for the next synchronisation', error?.message);
            logActivity('data', 'creation kept on the phone for the next synchronisation', { table: this.localRepository.tableName, error: error?.message });
          }
        }
      }
      const kept = await this.localRepository.upsert(item);
      // Sent by a synchronisation a few seconds later (nothing happens when really offline)
      keptForSync();
      return kept;
    } catch (err) {
      console.warn('[BaseService] Upsert failed. Reason: ', err);
      return null;
    } finally {
      watermelonController.isManuallyUpdating = false;
    }
  }

  async getAll(
    parentId: string | null = null,
    endpointType: string | null = null,
    forceFetchFromLocal: boolean | null = null,
    page: number | null = null,
    allPages: boolean | null = null,
    sortBy: string | null = null,
    sortOrder: SortOrder | null = null,
    extraQueries: any[] | null = null,
    searchTerm: string | null = null
  ): Promise<T[]> {
    const state = await NetInfo.fetch();

    if (!forceFetchFromLocal) {
      try {
        const remoteResult = await this.remoteRepository.fetchAll(
          endpointType,
          null,
          null,
          page,
          null,
          allPages,
          null,
          null,
          null,
          parentId,
          searchTerm
        );

        if (Array.isArray(remoteResult)) {
          this.forcePaginateFromLocalNoAccessToBackendList = false;
          logWrongOfflineHint(state, `list ${endpointType ?? parentId ?? ''}`);
          return remoteResult;
        } else {
          this.forcePaginateFromLocalNoAccessToBackendList = true;

          console.warn(
            '[BaseService] Remote sync failed. Will retry later. Proceeding with local retrieval'
          );
          logActivity('data', 'list read from the phone copy (server answer not usable)', { list: endpointType ?? parentId });

          const getAllResponse = await this.localRepository.getAll(
            sortBy,
            sortOrder,
            null,
            null,
            parentId,
            page,
            null,
            allPages,
            extraQueries
          );

          return getAllResponse.results;
        }
      } catch (err) {
        this.forcePaginateFromLocalNoAccessToBackendList = true;
        console.warn(
          '[BaseService] Remote sync failed. Will retry later. Proceeding with local retrieval. Reason: '
        );
        logActivity('data', 'list read from the phone copy (server not reached)', { list: endpointType ?? parentId, error: err?.message });
        const getAllResponse = await this.localRepository.getAll(
          sortBy,
          sortOrder,
          null,
          null,
          parentId,
          page,
          null,
          allPages,
          extraQueries
        );
        return getAllResponse.results;
      }
    } else {
      this.forcePaginateFromLocalNoAccessToBackendList = true;
      const getAllResponse = await this.localRepository.getAll(
        sortBy,
        sortOrder,
        null,
        null,
        parentId,
        null,
        null,
        allPages,
        extraQueries
      );
      return getAllResponse.results;
    }
  }

  // NOTE: Currently used only by issue lists (reporter/assignee/resolved). Consider generalizing if reused.
  async getMore(
    endpointType: string | null,
    offlinePaginatedListRequest: OfflinePaginatedListRequestControls,
    offlinePagingInitialTrackingInfo?: OfflinePagingInitialTrackingInfo<T>,
    firstLocalPageRetry: boolean = false,
    extraQueries: any[] | null = null
  ): Promise<{ event: LocalGetAllEventInfo; results: T[] }> {
    try {
      console.log('FORCE TO OFFLINE PAGINATE: ', this.forcePaginateFromLocalNoAccessToBackendList);
      // Fetch From Remote
      if (!this.forcePaginateFromLocalNoAccessToBackendList) {
        const remoteResult = await this.remoteRepository.fetchMore(endpointType);
        if (Array.isArray(remoteResult)) {
          // Return event null indicating that a remote data fetch
          // was made
          return { event: null, results: remoteResult };
        } else {
          console.log('LOCAL PAGINATION');
          // Fetch From Local From Latest Value
          this.forcePaginateFromLocalNoAccessToBackendList = true;
          // Call Paging With Latest Value Removed To Query With Q.Lte
          const getAllResponse = await this.localRepository.getAll(
            'intake_date',
            'desc',
            offlinePaginatedListRequest.pageSize,
            null,
            null,
            offlinePaginatedListRequest.nextPage,
            offlinePagingInitialTrackingInfo,
            false,
            extraQueries
          );
          // return { result: getAllResponse, from: 'offline' };
          return getAllResponse;
        }
      } else {
        // Fetch From Local Regular Slice Paging, Except if offline current page equals 0
        this.forcePaginateFromLocalNoAccessToBackendList = true;
        const getAllResponse = await this.localRepository.getAll(
          'intake_date',
          'desc',
          offlinePaginatedListRequest.pageSize,
          null,
          null,
          offlinePaginatedListRequest.nextPage,
          firstLocalPageRetry || offlinePaginatedListRequest.prevPage === 0
            ? offlinePagingInitialTrackingInfo
            : undefined,
          false,
          extraQueries
        );
        return getAllResponse;
      }
    } catch (err) {
      if (!this.forcePaginateFromLocalNoAccessToBackendList) {
        this.forcePaginateFromLocalNoAccessToBackendList = true;
        console.error('Pagination from remote/local failed. Retrying...');
        try {
          const firstLocalPageRetry = true;
          const response = await this.getMore(
            endpointType,
            offlinePaginatedListRequest,
            offlinePagingInitialTrackingInfo,
            firstLocalPageRetry
          );
          return response;
        } catch (error) {
          console.error('Error');
          console.error(error);
        }
      } else {
        console.error('Pagination from remote/local retry failed.');
      }
    }
  }

  // --- Synchronisation primitives (used by SyncService) -------------------------------------

  /**
   * Records of a top level list changed on the server since `since` (all of them when null),
   * formatted for the local table. `failed`: the list could not be read completely.
   */
  async pullChanges({
    tableName,
    lastPulledAt,
    endPointType = null,
    forceFetchAllPages = null,
  }: {
    tableName: string;
    lastPulledAt: number | null;
    endPointType?: string | null;
    forceFetchAllPages?: boolean | null;
  }): Promise<PulledTable> {
    const records = new Map<string, any>();
    let failed = false;
    const add = (list: any) => {
      if (!Array.isArray(list)) {
        failed = true;
        return;
      }
      for (const item of list) {
        const record = this.localRepository.fromRemoteToLocal(item);
        if (record && record.id != null) records.set(String(record.id), { ...record, id: String(record.id) });
      }
    };
    // created since / updated since (all records at the first synchronisation)
    const dateFilters: [number | null, number | null][] = lastPulledAt
      ? [[lastPulledAt, null], [null, lastPulledAt]]
      : [[null, null]];
    for (const [createdSince, updatedSince] of dateFilters) {
      try {
        add(
          await this.remoteRepository.fetchAll(
            endPointType, null, null, null, null, forceFetchAllPages,
            createdSince, updatedSince, null, null, null
          )
        );
      } catch (error) {
        failed = true;
      }
    }
    return { tableName, records: Array.from(records.values()), failed };
  }

  /** All the records of a parent (steps or files of an issue); null when they could not be read. */
  async fetchChildren(parentId: string): Promise<any[] | null> {
    try {
      const list: any = await this.remoteRepository.fetchAll(
        null, null, null, null, null, true, null, null, null, parentId, null
      );
      if (!Array.isArray(list)) return null;
      return list
        .map((item) => this.localRepository.fromRemoteToLocal(item, parentId))
        .filter((record) => record && record.id != null)
        .map((record) => ({ ...record, id: String(record.id), parent_id: String(parentId) }));
    } catch (error) {
      return null;
    }
  }

  /** Create a local record on the server; returns the server id. Throws when not done. */
  async pushCreate(raw: any, overrides: Record<string, any> = {}): Promise<string> {
    const payload: any = { ...this.localRepository.fromLocalToRemote(raw), ...overrides };
    const created: any = await this.remoteRepository.create(payload);
    const serverId = created?.data?.id;
    if (serverId == null) throw new Error('No identifier in the answer of the server');
    return String(serverId);
  }

  /** Send a local change of a server record. Throws when not done. */
  async pushUpdate(raw: any): Promise<void> {
    const payload: any = this.localRepository.fromLocalToRemote(raw);
    await this.remoteRepository.update(payload.id, payload);
  }

  /** The server version of one record, formatted for the local table (null when unavailable). */
  async fetchOne(id: string): Promise<any | null> {
    try {
      const item: any = await this.remoteRepository.fetchById(id);
      if (!item || item.id == null) return null;
      const record = this.localRepository.fromRemoteToLocal(item);
      return record ? { ...record, id: String(record.id) } : null;
    } catch (error) {
      return null;
    }
  }
}

export type PulledTable = { tableName: string; records: any[]; failed: boolean };

/** Mark a record as identical to the server version (nothing left to send). */
export async function markRecordSynced(record: Model | null | undefined): Promise<void> {
  if (!record) return;
  const database = databaseServiceInstance.database;
  if (!database) return;
  await database.write(async () => {
    await database.batch(prepareMarkAsSynced(record));
  });
}
