// Configuration lists: read on the phone (refreshed by the synchronisation), the server only
// when the phone has none yet.
jest.mock('../../utils/storageManager', () => ({ databaseServiceInstance: { database: null } }));
jest.mock('@react-native-community/netinfo', () => ({ fetch: jest.fn(async () => ({ isConnected: true })) }));
jest.mock('./SyncService', () => ({ syncServiceInstance: { requestSend: jest.fn() } }));

import { BaseService } from './BaseService';

function makeService(localRows: any[]) {
  const local = {
    tableName: 'issue_status',
    getAll: jest.fn(async () => ({ results: localRows, count: localRows.length })),
    fromRemoteToLocal: jest.fn((row) => row),
    bulkCreate: jest.fn(),
  };
  const remote = { fetchAll: jest.fn(async () => [{ id: '1' }]) };
  return { service: new BaseService<any>(local as any, remote as any, { reference: true }), local, remote };
}

describe('configuration lists', () => {
  it('on the phone: read there, nothing asked to the server', async () => {
    const { service, remote } = makeService([{ id: '1', name: 'Enregistrée' }]);
    const list = await service.getAll(null, null, null, null, true);
    expect(list).toEqual([{ id: '1', name: 'Enregistrée' }]);
    expect(remote.fetchAll).not.toHaveBeenCalled();
  });

  it('none on the phone yet: asked to the server', async () => {
    const { service, remote } = makeService([]);
    await service.getAll(null, null, null, null, true);
    expect(remote.fetchAll).toHaveBeenCalled();
  });
});
