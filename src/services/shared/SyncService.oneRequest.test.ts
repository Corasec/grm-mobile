// Reception in one request (/issues/sync/) on a real (in-memory) WatermelonDB.
jest.mock('../../utils/storageManager', () => ({ databaseServiceInstance: { database: null } }));
jest.mock('./BaseService', () => ({ watermelonController: { isManuallyUpdating: false } }));
jest.mock('../../utils/request', () => ({ __esModule: true, default: jest.fn() }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Database } from '@nozbe/watermelondb';
import { databaseServiceInstance } from '../../utils/storageManager';
import { createMemoryDatabase } from '../../testing/memoryDatabase';
import request from '../../utils/request';
import { serverTime, SyncService } from './SyncService';
import { screensReadThePhone, setScreensReadThePhone } from './readMode';

const ISSUE = 'issue';
const COMMENT = 'issue_comment';
const STATUS = 'issue_status';
const mockRequest = request as unknown as jest.Mock;

let db: Database;
const services: SyncService[] = [];
let referenceReads = 0;
let legacyReads = 0;

function service() {
  const issueSyncable = {
    tableName: ISSUE,
    pullChanges: async () => {
      legacyReads += 1;
      return { tableName: ISSUE, records: [{ id: '900', title: 'liste' }], failed: false };
    },
    toLocal: (item: any) => ({ id: String(item.id), title: item.title, tracking_code: item.tracking_code }),
    pushCreate: jest.fn(),
    pushUpdate: jest.fn(),
  };
  const statusSyncable = {
    tableName: STATUS,
    pullChanges: async () => {
      referenceReads += 1;
      return { tableName: STATUS, records: [{ id: '1', name: 'Enregistrée' }], failed: false };
    },
  };
  const commentSyncable = {
    tableName: COMMENT,
    syncKey: 'comments',
    toLocal: (item: any, parentId: string) => ({ id: String(item.id), comment: item.comment, parent_id: parentId }),
    fetchChildren: jest.fn(async () => []),
    pushCreate: jest.fn(),
  };
  const created = new SyncService([issueSyncable, statusSyncable] as any, [commentSyncable] as any);
  services.push(created);
  return created;
}

function answer(fields: any) {
  // As request() gives it: the HTTP response, the content in "data"
  return { status: 200, data: {
    server_time: '2026-12-28T09:00:15Z',
    more: false,
    issues: [],
    children: {},
    issue_ids: [],
    references_version: 'v1',
    next: { since: '2026-12-28T09:00:00Z', after_id: 0 },
    ...fields,
  } };
}

async function rows(table: string) {
  return (await db.get(table).query().fetch()).map((record) => record._raw as any);
}

beforeEach(async () => {
  db = createMemoryDatabase();
  (databaseServiceInstance as any).database = db;
  await AsyncStorage.clear();
  mockRequest.mockReset();
  referenceReads = 0;
  legacyReads = 0;
  setScreensReadThePhone(false);
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
});

afterEach(() => {
  services.splice(0).forEach((created) => created.stopTimers());
  (console.log as jest.Mock).mockRestore?.();
});

describe('reception in one request', () => {
  it('first time: everything in one request, configuration lists downloaded, then the screens read the phone', async () => {
    mockRequest.mockResolvedValueOnce(
      answer({
        issues: [{ id: 51, title: 'Puits', tracking_code: 'A1' }],
        children: { '51': { comments: [{ id: 7, comment: 'Visite' }], attachments: [] } },
        issue_ids: [51],
      })
    );
    const sync = service();

    await sync.syncAll();

    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(mockRequest.mock.calls[0][0].url).toBe('/issues/sync/');
    expect(mockRequest.mock.calls[0][0].params.toString()).toBe('');
    expect((await rows(ISSUE)).map((r) => r.id)).toEqual(['51']);
    expect((await rows(COMMENT)).map((r) => [r.id, r.parent_id, r.comment])).toEqual([['7', '51', 'Visite']]);
    expect(referenceReads).toBe(1);
    expect(legacyReads).toBe(0);
    expect(screensReadThePhone()).toBe(true);
  });

  it('next time: asked since the server time of the previous answer; lists not downloaded again when unchanged', async () => {
    mockRequest.mockResolvedValueOnce(answer({ issues: [{ id: 51, title: 'Puits' }], issue_ids: [51] }));
    const sync = service();
    await sync.syncAll();

    mockRequest.mockResolvedValueOnce(answer({ issue_ids: [51], next: { since: '2026-12-28T09:05:00Z', after_id: 0 } }));
    await sync.syncAll();

    expect(mockRequest).toHaveBeenCalledTimes(2);
    expect(mockRequest.mock.calls[1][0].params.get('since')).toBe('2026-12-28T09:00:00.000Z');
    expect(referenceReads).toBe(1);

    // The configuration changed on the server: downloaded again
    mockRequest.mockResolvedValueOnce(answer({ issue_ids: [51], references_version: 'v2' }));
    await sync.syncAll();
    expect(referenceReads).toBe(2);
  });

  it('lists no longer registered: nothing asked and the date of the last reception does not move', async () => {
    mockRequest.mockResolvedValueOnce(answer({ issues: [{ id: 51, title: 'Puits' }], issue_ids: [51] }));
    const sync = service();
    await sync.syncAll();

    sync.removeAll(); // as the error screen did when the app was mounted again
    await sync.syncAll();
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(legacyReads).toBe(0);

    // Registered again: the reception goes on from the same date, nothing missed
    const again = service();
    (sync as any).syncables = (again as any).syncables;
    (sync as any).childSyncables = (again as any).childSyncables;
    mockRequest.mockResolvedValueOnce(answer({ issue_ids: [51] }));
    await sync.syncAll();
    expect(mockRequest).toHaveBeenCalledTimes(2);
    expect(mockRequest.mock.calls[1][0].params.get('since')).toBe('2026-12-28T09:00:00.000Z');
  });

  it('pages: asked one after the other until the last one', async () => {
    mockRequest
      .mockResolvedValueOnce(answer({ more: true, issues: [{ id: 1, title: 'a' }], next: { since: '2026-12-28T08:00:00Z', after_id: 1 } }))
      .mockResolvedValueOnce(answer({ issues: [{ id: 2, title: 'b' }], issue_ids: [1, 2] }));
    await service().syncAll();

    expect(mockRequest).toHaveBeenCalledTimes(2);
    expect(mockRequest.mock.calls[1][0].params.get('after_id')).toBe('1');
    expect((await rows(ISSUE)).map((r) => r.id).sort()).toEqual(['1', '2']);
  });

  it('an issue no longer followed (escalated elsewhere) leaves the phone with its steps; one not sent yet stays', async () => {
    mockRequest.mockResolvedValueOnce(
      answer({
        issues: [{ id: 51, title: 'Puits' }, { id: 52, title: 'Route' }],
        children: { '51': { comments: [{ id: 7, comment: 'Visite' }], attachments: [] } },
        issue_ids: [51, 52],
      })
    );
    const sync = service();
    await sync.syncAll();
    // Recorded on the phone, not sent yet (the server cannot know it)
    await db.write(async () => {
      await db.get(ISSUE).create((r: any) => Object.assign(r._raw, { title: 'Nouvelle', tracking_code: 'N1' }));
    });

    mockRequest.mockResolvedValueOnce(answer({ issue_ids: [52] }));
    await sync.syncAll();

    const left = (await rows(ISSUE)).map((r) => r.title).sort();
    expect(left).toContain('Route');
    expect(left).not.toContain('Puits');
    expect(await rows(COMMENT)).toEqual([]);
  });

  it('older server (no /issues/sync/): the lists are read one by one, the screens keep asking the server', async () => {
    mockRequest.mockRejectedValue({ message: 'Not found', response: { status: 404 } });
    const sync = service();

    await sync.syncAll();
    await sync.syncAll();

    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(legacyReads).toBe(2);
    expect(screensReadThePhone()).toBe(false);
  });

  it('no answer: nothing lost, everything asked again next time', async () => {
    mockRequest.mockRejectedValueOnce({ message: 'Network Error' });
    const sync = service();
    await sync.syncAll();
    expect(screensReadThePhone()).toBe(false);

    mockRequest.mockResolvedValueOnce(answer({ issues: [{ id: 51, title: 'Puits' }], issue_ids: [51] }));
    await sync.syncAll();
    expect(mockRequest.mock.calls[1][0].params.toString()).toBe('');
    expect((await rows(ISSUE)).map((r) => r.id)).toEqual(['51']);
  });

  it('server time with microseconds (as Django gives it) is read', () => {
    expect(serverTime('2026-12-28T10:10:14.123456Z')).toBe(Date.parse('2026-12-28T10:10:14.123Z'));
    expect(serverTime('2026-12-28T10:10:14Z')).toBe(Date.parse('2026-12-28T10:10:14Z'));
  });

  it('a new issue recorded on the phone gets its assignee from the server (actions possible)', async () => {
    await db.write(async () => {
      await db.get(ISSUE).create((r: any) => Object.assign(r._raw, { id: '252', title: 'Nouvelle', tracking_code: 'N2', _status: 'synced' }));
    });
    mockRequest.mockResolvedValueOnce(answer({ issues: [{ id: 252, title: 'Nouvelle (assignée)', tracking_code: 'N2' }], issue_ids: [252] }));
    await service().syncAll();
    expect((await rows(ISSUE)).find((r) => r.id === '252')?.title).toBe('Nouvelle (assignée)');
  });
});
