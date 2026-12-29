jest.mock('../../utils/storageManager', () => ({ databaseServiceInstance: { database: {} } }));
jest.mock('@nozbe/watermelondb/sync', () => ({ synchronize: jest.fn() }));
jest.mock('./BaseService', () => ({ watermelonController: { isManuallyUpdating: false } }));
jest.mock('../../migrations/appSchema', () => ({ __esModule: true, default: { version: 5 } }));
jest.mock('../issues/IssueService', () => ({ fetchIssueList: jest.fn() }));

import { synchronize } from '@nozbe/watermelondb/sync';
import { SyncService } from './SyncService';

describe('SyncService', () => {
  beforeEach(() => jest.clearAllMocks());

  it('runs one synchronisation at a time and tells the screens once', async () => {
    let finish: () => void = () => undefined;
    (synchronize as jest.Mock).mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)));
    const service = new SyncService();
    const listener = jest.fn();
    service.onSyncFinished(listener);

    const first = service.syncAll();
    const second = service.syncAll(); // waits for the first: never two in a row for nothing
    expect(second).toBe(first);
    await new Promise((r) => setTimeout(r, 0));
    finish();
    await first;
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith('full');
    expect(synchronize).toHaveBeenCalledTimes(1);
  });

  it('does not tell the screens when the synchronisation was skipped', async () => {
    const { watermelonController } = require('./BaseService');
    watermelonController.isManuallyUpdating = true;
    const service = new SyncService();
    const listener = jest.fn();
    service.onSyncFinished(listener);

    await service.syncAll();

    expect(listener).not.toHaveBeenCalled();
    expect(synchronize).not.toHaveBeenCalled();
    watermelonController.isManuallyUpdating = false;
  });

  it('can run again after a failed synchronisation', async () => {
    (synchronize as jest.Mock).mockRejectedValueOnce(new Error('network')).mockResolvedValue(undefined);
    const service = new SyncService();
    await service.syncAll();
    await service.syncAll();
    expect(service.isSyncFinished).toBe(true);
    expect((synchronize as jest.Mock).mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('sends what waits on the phone even when the server has nothing new', async () => {
    let pullResult: any;
    (synchronize as jest.Mock).mockImplementationOnce(async ({ pullChanges }) => {
      pullResult = await pullChanges({ lastPulledAt: 1700000000000 });
    });
    const service = new SyncService([
      { tableName: 'issue', pullChanges: jest.fn().mockResolvedValue({ tableName: 'issue', records: [], failed: false }) } as any,
    ]);
    const before = Date.now();
    await service.syncAll();
    // Resolved (not rejected): WatermelonDB goes on with the push; the reception is complete
    expect(pullResult.changes).toEqual({ issue: { created: [], updated: [], deleted: [] } });
    expect(pullResult.timestamp).toBeGreaterThanOrEqual(before);
  });

  it('skips an automatic synchronisation when one just ran', async () => {
    (synchronize as jest.Mock).mockResolvedValue(undefined);
    const service = new SyncService();
    await service.syncAll();
    (synchronize as jest.Mock).mockClear();
    await service.syncIfOlderThan(60 * 1000);
    expect(synchronize).not.toHaveBeenCalled();
  });
});
