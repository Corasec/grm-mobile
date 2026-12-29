// Synchronisation on a real (in-memory) WatermelonDB against a simulated server: field cases of
// a phone working offline (issue with steps and files, network lost, answer lost, refusals).
jest.mock('../../utils/storageManager', () => ({ databaseServiceInstance: { database: null } }));
jest.mock('./BaseService', () => ({ watermelonController: { isManuallyUpdating: false } }));

import { Database, Q } from '@nozbe/watermelondb';
import { databaseServiceInstance } from '../../utils/storageManager';
import { createMemoryDatabase } from '../../testing/memoryDatabase';
import { PULL_MARGIN_MS, SyncService } from './SyncService';

const ISSUE = 'issue';
const COMMENT = 'issue_comment';
const ATTACHMENT = 'issue_attachment';

const refused = (status: number, data: any) => ({ message: `http ${status}`, response: { status, data } });
const networkDown = () => ({ message: 'Network Error' });

/** Simulated server: ids are numbers, creation is idempotent by tracking code / step id. */
class FakeServer {
  online = true;
  nextId = 100;
  issues = new Map<string, any>();
  comments = new Map<string, any>();
  attachments = new Map<string, any>();
  refuseIssueCodes = new Map<string, any>();
  refuseUpdates = new Map<string, any>();
  loseNextCreateAnswer = false;
  failChildrenRead = false;
  createCalls = 0;
  updateCalls: string[] = [];

  private id() {
    this.nextId += 1;
    return String(this.nextId);
  }

  addIssue(fields: any) {
    const id = this.id();
    this.issues.set(id, { id, updated_at: Date.now(), ...fields });
    return id;
  }

  addComment(issueId: string, fields: any) {
    const id = this.id();
    this.comments.set(id, { id, parent_id: issueId, ...fields });
    this.touch(issueId);
    return id;
  }

  touch(issueId: string) {
    this.issues.get(issueId).updated_at = Date.now();
  }

  issueSyncable() {
    return {
      tableName: ISSUE,
      pullChanges: async ({ lastPulledAt }: any) => {
        if (!this.online) return { tableName: ISSUE, records: [], failed: true };
        const records = Array.from(this.issues.values())
          .filter((issue) => !lastPulledAt || issue.updated_at > lastPulledAt)
          .map(({ updated_at, ...issue }) => ({ ...issue }));
        return { tableName: ISSUE, records, failed: false };
      },
      pushCreate: async (raw: any) => {
        this.createCalls += 1;
        if (!this.online) throw networkDown();
        if (this.refuseIssueCodes.has(raw.tracking_code)) throw this.refuseIssueCodes.get(raw.tracking_code);
        const existing = Array.from(this.issues.values()).find((issue) => issue.tracking_code === raw.tracking_code);
        const id = existing ? existing.id : this.addIssue({ tracking_code: raw.tracking_code, title: raw.title });
        if (this.loseNextCreateAnswer) {
          this.loseNextCreateAnswer = false;
          throw networkDown();
        }
        return id;
      },
      pushUpdate: async (raw: any) => {
        this.updateCalls.push(raw.id);
        if (!this.online) throw networkDown();
        if (this.refuseUpdates.has(raw.id)) throw this.refuseUpdates.get(raw.id);
        const issue = this.issues.get(raw.id);
        issue.title = raw.title;
        issue.updated_at = Date.now();
      },
      fetchOne: async (id: string) => {
        const issue = this.issues.get(id);
        if (!issue) return null;
        const { updated_at, ...record } = issue;
        return { ...record };
      },
    };
  }

  childSyncable(tableName: string, store: Map<string, any>) {
    return {
      tableName,
      fetchChildren: async (parentId: string) => {
        if (!this.online || this.failChildrenRead) return null;
        return Array.from(store.values()).filter((record) => record.parent_id === parentId).map((record) => ({ ...record }));
      },
      pushCreate: async (raw: any, overrides: any) => {
        if (!this.online) throw networkDown();
        const parentId = overrides.parent_id;
        if (!this.issues.has(parentId)) throw refused(404, { detail: 'Not found.' });
        const existing = raw.client_id && Array.from(store.values()).find((record) => record.client_id === raw.client_id);
        if (existing) return existing.id;
        const id = this.id();
        store.set(id, { id, parent_id: parentId, comment: raw.comment, client_id: raw.client_id ?? null, file_name: raw.file_name });
        this.touch(parentId);
        return id;
      },
    };
  }

  service() {
    return new SyncService(
      [this.issueSyncable()] as any,
      [this.childSyncable(ATTACHMENT, this.attachments), this.childSyncable(COMMENT, this.comments)] as any
    );
  }
}

let db: Database;

async function rows(table: string) {
  const records = await db.get(table).query().fetch();
  return records.map((record) => record._raw as any);
}

/** What the app does when a complaint is recorded offline (phone id, status "created"). */
async function recordOffline(table: string, fields: any) {
  let id = '';
  await db.write(async () => {
    const record = await db.get(table).create((r: any) => {
      Object.assign(r._raw, fields);
    });
    id = record.id;
  });
  return id;
}

async function editLocally(table: string, id: string, fields: any) {
  await db.write(async () => {
    const record = await db.get(table).find(id);
    await record.update((r: any) => {
      Object.keys(fields).forEach((key) => {
        r._raw[key] = fields[key];
        r._raw._changed = r._raw._changed ? `${r._raw._changed},${key}` : key;
      });
      if (r._raw._status === 'synced') r._raw._status = 'updated';
    });
  });
}

beforeEach(() => {
  db = createMemoryDatabase();
  (databaseServiceInstance as any).database = db;
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  (console.log as jest.Mock).mockRestore?.();
});

describe('synchronisation of a phone working offline', () => {
  it('sends an issue recorded offline with its step and its file, under the server ids', async () => {
    const server = new FakeServer();
    const sync = server.service();
    const issueId = await recordOffline(ISSUE, { tracking_code: 'AB12', title: 'Puits' });
    await recordOffline(COMMENT, { parent_id: issueId, comment: 'Plainte reçue', client_id: 'step-1' });
    await recordOffline(ATTACHMENT, { parent_id: issueId, file_name: 'photo.png', local_url: 'file:///photo.png' });

    await sync.syncAll();

    expect(server.issues.size).toBe(1);
    const serverIssueId = Array.from(server.issues.keys())[0];
    expect(Array.from(server.comments.values())).toEqual([expect.objectContaining({ parent_id: serverIssueId, client_id: 'step-1' })]);
    expect(Array.from(server.attachments.values())).toEqual([expect.objectContaining({ parent_id: serverIssueId })]);

    // On the phone: one copy of each, under the server ids, nothing left to send
    const issues = await rows(ISSUE);
    expect(issues).toEqual([expect.objectContaining({ id: serverIssueId, tracking_code: 'AB12', _status: 'synced' })]);
    const comments = await rows(COMMENT);
    expect(comments).toHaveLength(1);
    expect(comments[0]).toEqual(expect.objectContaining({ parent_id: serverIssueId, _status: 'synced' }));
    expect(server.comments.has(comments[0].id)).toBe(true);
    const attachments = await rows(ATTACHMENT);
    expect(attachments).toHaveLength(1);
    expect(attachments[0]).toEqual(expect.objectContaining({ parent_id: serverIssueId, local_url: 'file:///photo.png', _status: 'synced' }));

    // A second synchronisation changes nothing (no double sending, no duplicate)
    await sync.syncAll();
    expect(server.comments.size).toBe(1);
    expect(server.attachments.size).toBe(1);
    expect(await rows(ISSUE)).toHaveLength(1);
    expect(await rows(COMMENT)).toHaveLength(1);
    expect(await rows(ATTACHMENT)).toHaveLength(1);
  });

  it('keeps what could not be sent and sends it when the network is back', async () => {
    const server = new FakeServer();
    const sync = server.service();
    // First synchronisation online (the phone knows the server), then the network goes
    await sync.syncAll();
    server.online = false;
    const issueId = await recordOffline(ISSUE, { tracking_code: 'CD34', title: 'Route' });
    await recordOffline(COMMENT, { parent_id: issueId, comment: 'Plainte reçue', client_id: 'step-2' });

    await sync.syncAll();
    expect((await rows(ISSUE))[0]._status).toBe('created');
    expect((await rows(COMMENT))[0]._status).toBe('created');

    server.online = true;
    await sync.syncAll();
    expect(server.issues.size).toBe(1);
    expect(server.comments.size).toBe(1);
    expect((await rows(ISSUE)).map((issue) => issue._status)).toEqual(['synced']);
  });

  it('one issue refused by the server does not hold back the others, and the reason is kept', async () => {
    const server = new FakeServer();
    const sync = server.service();
    server.refuseIssueCodes.set('BAD1', refused(400, { message: 'Validation failed', errors: { administrative_region: ['Lieu interdit'] } }));
    const told = jest.fn();
    sync.onRefusals(told);
    const badId = await recordOffline(ISSUE, { tracking_code: 'BAD1', title: 'Refusée' });
    await recordOffline(COMMENT, { parent_id: badId, comment: 'Étape', client_id: 'step-bad' });
    await recordOffline(ISSUE, { tracking_code: 'OK22', title: 'Acceptée' });

    await sync.syncAll();

    expect(Array.from(server.issues.values()).map((issue) => issue.tracking_code)).toEqual(['OK22']);
    const local = await rows(ISSUE);
    expect(local.find((issue) => issue.tracking_code === 'BAD1')._status).toBe('created');
    expect(local.find((issue) => issue.tracking_code === 'OK22')._status).toBe('synced');
    expect((await rows(COMMENT))[0]._status).toBe('created');
    expect(sync.getIssueRefusalByTrackingCode('BAD1')?.message).toBe('Lieu interdit');
    expect(told).toHaveBeenCalledTimes(1);

    // Refused again: still listed, the person is not told again
    await sync.syncAll();
    expect(sync.getIssueRefusalByTrackingCode('BAD1')).not.toBeNull();
    expect(told).toHaveBeenCalledTimes(1);

    // Accepted later (the reason was fixed on the server): sent with its step
    server.refuseIssueCodes.clear();
    await sync.syncAll();
    expect(server.issues.size).toBe(2);
    expect(server.comments.size).toBe(1);
    expect(sync.getIssueRefusalByTrackingCode('BAD1')).toBeNull();
  });

  it('an answer lost on the way does not create a duplicate', async () => {
    const server = new FakeServer();
    const sync = server.service();
    await sync.syncAll();
    const issueId = await recordOffline(ISSUE, { tracking_code: 'LOST', title: 'Réponse perdue' });
    await recordOffline(COMMENT, { parent_id: issueId, comment: 'Étape', client_id: 'step-lost' });
    server.loseNextCreateAnswer = true;

    await sync.syncAll();
    // Created on the server, but the phone did not get the answer: still to send
    expect(server.issues.size).toBe(1);
    expect((await rows(ISSUE))[0]._status).toBe('created');

    await sync.syncAll();
    const serverIssueId = Array.from(server.issues.keys())[0];
    expect(server.issues.size).toBe(1);
    expect(await rows(ISSUE)).toEqual([expect.objectContaining({ id: serverIssueId, _status: 'synced' })]);
    expect(server.comments.size).toBe(1);
    expect((await rows(COMMENT))[0]).toEqual(expect.objectContaining({ parent_id: serverIssueId, _status: 'synced' }));
  });

  it('a change refused for good brings back the server version', async () => {
    const server = new FakeServer();
    const issueId = server.addIssue({ tracking_code: 'CLOS', title: 'Titre serveur' });
    const sync = server.service();
    await sync.syncAll();
    await editLocally(ISSUE, issueId, { title: 'Changé hors ligne' });
    server.refuseUpdates.set(issueId, refused(403, { detail: 'Plainte clôturée' }));
    const told = jest.fn();
    sync.onRefusals(told);

    await sync.syncAll();

    const issue = (await rows(ISSUE))[0];
    expect(issue).toEqual(expect.objectContaining({ id: issueId, title: 'Titre serveur', _status: 'synced' }));
    expect(told).toHaveBeenCalledWith([expect.objectContaining({ kind: 'update', message: 'Plainte clôturée' })]);
    // Not sent again
    server.updateCalls = [];
    await sync.syncAll();
    expect(server.updateCalls).toEqual([]);
  });

  it('a change not sent for lack of network is sent next time', async () => {
    const server = new FakeServer();
    const issueId = server.addIssue({ tracking_code: 'NET1', title: 'Avant' });
    const sync = server.service();
    await sync.syncAll();
    await editLocally(ISSUE, issueId, { title: 'Après' });

    server.online = false;
    await sync.syncAll();
    expect((await rows(ISSUE))[0]._status).toBe('updated');

    server.online = true;
    await sync.syncAll();
    expect(server.issues.get(issueId).title).toBe('Après');
    expect((await rows(ISSUE))[0]._status).toBe('synced');
  });

  it('receives the steps added on the server and removes those deleted there', async () => {
    const server = new FakeServer();
    const issueId = server.addIssue({ tracking_code: 'STEP', title: 'Étapes' });
    const first = server.addComment(issueId, { comment: 'Étape 1', client_id: 'c1' });
    const sync = server.service();
    await sync.syncAll();
    expect((await rows(COMMENT)).map((comment) => comment.id)).toEqual([first]);

    // Another phone adds a step (the issue counts as changed), one is deleted on the server
    server.comments.delete(first);
    const second = server.addComment(issueId, { comment: 'Étape 2', client_id: 'c2' });
    await sync.syncAll();

    expect((await rows(COMMENT)).map((comment) => comment.id)).toEqual([second]);
  });

  it('a reception not complete is asked again (the date of last reception does not move)', async () => {
    const server = new FakeServer();
    const issueId = server.addIssue({ tracking_code: 'PART', title: 'Partielle' });
    const sync = server.service();
    const pull = jest.spyOn((sync as any).syncables[0], 'pullChanges');
    await sync.syncAll();
    const firstSince = pull.mock.calls.length;
    expect(firstSince).toBe(1);

    server.addComment(issueId, { comment: 'Nouvelle étape', client_id: 'c3' });
    server.failChildrenRead = true;
    await sync.syncAll();
    const sinceAfterFailure = (pull.mock.calls[1][0] as any).lastPulledAt;

    server.failChildrenRead = false;
    await sync.syncAll();
    const sinceAfterRetry = (pull.mock.calls[2][0] as any).lastPulledAt;

    // Same date asked again after the failure, and the step finally arrives
    expect(sinceAfterRetry).toBe(sinceAfterFailure);
    expect((await rows(COMMENT)).map((comment) => comment.comment)).toEqual(['Nouvelle étape']);
  });

  it('asks again for a little before the previous reception (phone clock ahead)', async () => {
    const server = new FakeServer();
    const sync = server.service();
    const pull = jest.spyOn((sync as any).syncables[0], 'pullChanges');
    const before = Date.now();
    await sync.syncAll();
    await sync.syncAll();
    const since = (pull.mock.calls[1][0] as any).lastPulledAt;
    expect(since).toBeLessThanOrEqual(Date.now() - PULL_MARGIN_MS + 1000);
    expect(since).toBeGreaterThanOrEqual(before - PULL_MARGIN_MS);
  });

  it('removes a copy kept under a phone id of an issue the server already has', async () => {
    const server = new FakeServer();
    const sync = server.service();
    // Left by an older version: sent, marked synced, still under its phone id
    const phoneId = await recordOffline(ISSUE, { tracking_code: 'OLD1', title: 'Ancienne', _status: 'synced' });
    const stepId = await recordOffline(COMMENT, { parent_id: phoneId, comment: 'Pas encore envoyée', client_id: 'old-step' });
    const serverIssueId = server.addIssue({ tracking_code: 'OLD1', title: 'Ancienne' });

    await sync.syncAll();

    expect(await rows(ISSUE)).toEqual([expect.objectContaining({ id: serverIssueId })]);
    expect(Array.from(server.comments.values())).toEqual([expect.objectContaining({ parent_id: serverIssueId, client_id: 'old-step' })]);
    expect((await db.get(COMMENT).query(Q.where('parent_id', phoneId)).fetch())).toHaveLength(0);
    expect(stepId).toBeTruthy();
  });

  it('a first reception that fails leaves nothing half done', async () => {
    const server = new FakeServer();
    server.addIssue({ tracking_code: 'FIRST', title: 'Première' });
    server.online = false;
    const sync = server.service();
    await sync.syncAll();
    expect(await rows(ISSUE)).toEqual([]);

    server.online = true;
    await sync.syncAll();
    expect(await rows(ISSUE)).toHaveLength(1);
  });

  it('first reception not complete: what the phone holds is sent all the same, everything asked again', async () => {
    const server = new FakeServer();
    const issueId = server.addIssue({ tracking_code: 'OLD', title: 'Ancienne' });
    server.addComment(issueId, { comment: 'Étape serveur', client_id: 's1' });
    const sync = server.service();
    const pull = jest.spyOn((sync as any).syncables[0], 'pullChanges');
    await recordOffline(ISSUE, { tracking_code: 'NEW1', title: 'Saisie hors ligne' });

    server.failChildrenRead = true;
    await sync.syncAll();
    expect(Array.from(server.issues.values()).some((issue) => issue.tracking_code === 'NEW1')).toBe(true);

    server.failChildrenRead = false;
    await sync.syncAll();
    expect((pull.mock.calls[1][0] as any).lastPulledAt).toBeFalsy();
    expect((await rows(COMMENT)).map((comment) => comment.comment)).toEqual(['Étape serveur']);
  });
});
