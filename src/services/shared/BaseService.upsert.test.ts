jest.mock('../../utils/storageManager', () => ({ databaseServiceInstance: { database: null } }));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn(async () => ({ isConnected: true })) }));
jest.mock('./SyncService', () => ({ syncServiceInstance: { requestSend: jest.fn() } }));

import { BaseService } from './BaseService';
import { syncServiceInstance } from './SyncService';

function makeService() {
  const local = {
    tableName: 'issue',
    fromLocalToRemote: jest.fn((item) => ({ ...item })),
    upsert: jest.fn(async (item) => ({ ...item, id: item.id ?? 'phone-1' })),
  };
  const remote = { create: jest.fn(), update: jest.fn() };
  return { service: new BaseService<any>(local as any, remote as any), local, remote };
}

describe('BaseService.upsert: on the phone at once, on the server in the background', () => {
  beforeEach(() => (syncServiceInstance.requestSend as jest.Mock).mockClear());

  it('a change is saved on the phone without waiting for the server, then sent in the background', async () => {
    const { service, remote, local } = makeService();
    const saved = await service.upsert({ id: '57', title: 'Acceptée' });
    expect(local.upsert).toHaveBeenCalledTimes(1);
    expect(saved.id).toBe('57');
    expect(remote.update).not.toHaveBeenCalled();
    expect(syncServiceInstance.requestSend).toHaveBeenCalledTimes(1);
  });

  it('a new item gets a phone id at once; the server id comes with the sending', async () => {
    const { service, remote } = makeService();
    const saved = await service.upsert({ title: 'Nouvelle' });
    expect(saved.id).toBe('phone-1');
    expect(remote.create).not.toHaveBeenCalled();
    expect(syncServiceInstance.requestSend).toHaveBeenCalledTimes(1);
  });

  it('not saved on the phone: nothing to send, the screen is told (null)', async () => {
    const { service, local } = makeService();
    local.upsert.mockRejectedValueOnce(new Error('disk full'));
    expect(await service.upsert({ title: 'x' })).toBeNull();
    expect(syncServiceInstance.requestSend).not.toHaveBeenCalled();
  });
});
