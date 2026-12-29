// One synchronisation at a time, never two in a row for nothing; what is saved is sent in the
// background (sending only, nothing downloaded), and tried again when the server does not answer.
jest.mock('../../utils/storageManager', () => ({ databaseServiceInstance: { database: {} } }));
jest.mock('./BaseService', () => ({ watermelonController: { isManuallyUpdating: false } }));

import { SEND_GROUP_MS, SEND_RETRY_DELAYS_MS, SyncService } from './SyncService';

const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

function makeService() {
  const service: any = new SyncService();
  const runs: string[] = [];
  const releases: Array<() => void> = [];
  service.runSyncSteps = jest.fn(async (mode: string) => {
    runs.push(mode);
    await new Promise<void>((resolve) => releases.push(resolve));
  });
  return { service, runs, releases };
}

describe('synchronisation and background sending', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('a synchronisation asked while one runs waits for it, no second one', async () => {
    const { service, runs, releases } = makeService();
    const first = service.syncAll();
    const second = service.syncAll();
    expect(second).toBe(first);
    await settle();
    releases[0]();
    await first;
    expect(runs).toEqual(['full']);
  });

  it('saves grouped and sent without reception; asked during a synchronisation: right after it', async () => {
    const { service, runs, releases } = makeService();
    const full = service.syncAll();
    service.requestSend();
    service.requestSend();
    jest.advanceTimersByTime(SEND_GROUP_MS);
    await settle();
    expect(runs).toEqual(['full']);
    releases[0]();
    await full;
    jest.advanceTimersByTime(0);
    await settle();
    expect(runs).toEqual(['full', 'send']);
  });

  it('no answer from the server: sending tried again later, then quiet once sent', async () => {
    const { service, runs, releases } = makeService();
    service.runSyncSteps = jest.fn(async (mode: string) => {
      runs.push(mode);
      service.sendFailed = runs.length === 1;
    });
    service.requestSend();
    jest.advanceTimersByTime(SEND_GROUP_MS);
    await settle();
    expect(runs).toEqual(['send']);
    jest.advanceTimersByTime(SEND_RETRY_DELAYS_MS[0]);
    jest.advanceTimersByTime(1);
    await settle();
    expect(runs).toEqual(['send', 'send']);
    jest.advanceTimersByTime(SEND_RETRY_DELAYS_MS[SEND_RETRY_DELAYS_MS.length - 1] * 2);
    await settle();
    expect(runs).toEqual(['send', 'send']);
    expect(releases).toHaveLength(0);
  });
});
