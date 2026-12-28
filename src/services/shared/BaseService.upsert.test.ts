jest.mock('../../utils/storageManager', () => ({ databaseServiceInstance: { database: null } }));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn() }));
jest.mock('./SyncService', () => ({ syncServiceInstance: { syncAll: jest.fn(async () => undefined) } }));

import NetInfo from '@react-native-community/netinfo';
import { BaseService } from './BaseService';

function makeService() {
  const local = {
    tableName: 'issue',
    fromLocalToRemote: jest.fn((item) => ({ ...item })),
    upsert: jest.fn(async (item, serverId) => ({ ...item, savedWith: serverId ?? null })),
  };
  const remote = {
    create: jest.fn(async () => ({ data: { id: 412 } })),
    update: jest.fn(async () => ({ data: {} })),
  };
  return { service: new BaseService<any>(local as any, remote as any), local, remote };
}

describe('BaseService.upsert (save online, else for the next synchronisation)', () => {
  beforeEach(() => (NetInfo.fetch as jest.Mock).mockResolvedValue({ isConnected: true }));

  it('an action on an issue of the server is sent as a change, never as a new issue', async () => {
    const { service, remote } = makeService();
    await service.upsert({ id: '57', title: 'Acceptée' });
    expect(remote.update).toHaveBeenCalledWith('57', expect.objectContaining({ id: '57' }));
    expect(remote.create).not.toHaveBeenCalled();
  });

  it('a new issue is created and kept with the server id', async () => {
    const { service, remote, local } = makeService();
    const saved = await service.upsert({ title: 'Nouvelle' });
    expect(remote.create).toHaveBeenCalledTimes(1);
    expect(local.upsert).toHaveBeenCalledWith(expect.objectContaining({ title: 'Nouvelle' }), 412);
    expect(saved.savedWith).toBe(412);
  });

  it('not sent: saved on the phone for the next synchronisation', async () => {
    const { service, remote, local } = makeService();
    remote.update.mockRejectedValueOnce({ message: 'Network Error' });
    await service.upsert({ id: '57', title: 'Hors ligne' });
    expect(local.upsert).toHaveBeenCalledWith(expect.objectContaining({ id: '57' }));
  });

  it('an issue still under a phone id is only saved on the phone', async () => {
    const { service, remote, local } = makeService();
    await service.upsert({ id: 'k3j4h5g6f7d8s9a0', title: 'En attente' });
    expect(remote.create).not.toHaveBeenCalled();
    expect(remote.update).not.toHaveBeenCalled();
    expect(local.upsert).toHaveBeenCalledTimes(1);
  });

  it('offline: the server is tried all the same, saved on the phone when it does not answer', async () => {
    (NetInfo.fetch as jest.Mock).mockResolvedValue({ isConnected: false });
    const { service, remote, local } = makeService();
    remote.create.mockRejectedValueOnce({ message: 'Network Error' });
    await service.upsert({ title: 'Hors ligne' });
    expect(remote.create).toHaveBeenCalledTimes(1);
    expect(local.upsert).toHaveBeenCalledTimes(1);
  });

  it('phone wrongly saying offline: the server takes the change', async () => {
    (NetInfo.fetch as jest.Mock).mockResolvedValue({ isConnected: false });
    const { service, remote, local } = makeService();
    await service.upsert({ title: 'En ligne en réalité' });
    expect(remote.create).toHaveBeenCalledTimes(1);
    expect(local.upsert).toHaveBeenCalledWith(expect.anything(), 412);
  });
});
