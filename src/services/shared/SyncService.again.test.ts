// A synchronisation asked while one runs: one more right after (changes saved meanwhile are sent).
jest.mock('../../utils/storageManager', () => ({ databaseServiceInstance: { database: {} } }));
jest.mock('./BaseService', () => ({ watermelonController: { isManuallyUpdating: false } }));

import { SyncService } from './SyncService';

describe('synchronisation asked while one runs', () => {
  it('runs once more after the current one, whatever the number of calls', async () => {
    const service: any = new SyncService();
    let runs = 0;
    let release: () => void = () => undefined;
    service.runSyncSteps = jest.fn(async () => {
      runs += 1;
      if (runs === 1) await new Promise<void>((resolve) => (release = resolve));
    });

    const first = service.syncAll();
    await Promise.resolve();
    const second = service.syncAll();
    const third = service.syncAll();
    expect(second).toBe(third);
    release();
    await first;
    await second;
    expect(runs).toBe(2);

    await service.syncAll();
    expect(runs).toBe(3);
  });
});
