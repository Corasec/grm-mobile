jest.mock('../../utils/storageManager', () => ({ databaseServiceInstance: { database: null } }));

import { mergeUnsentSteps } from './IssueCommentService';

describe('history: steps not sent yet', () => {
  const server = [{ id: '10', client_id: 'c-1', comment: 'Acceptée', created_date: '2026-12-28T08:00:00Z' }];

  it('are shown with the server ones, newest first, marked pending', () => {
    const merged = mergeUnsentSteps(server, [{ id: 'abc', client_id: 'c-2', comment: 'Visite', created_date: '2026-12-28T09:00:00Z' }]);
    expect(merged.map((c) => c.comment)).toEqual(['Visite', 'Acceptée']);
    expect(merged[0].pending_upload).toBe(true);
    expect(merged[1].pending_upload).toBeUndefined();
  });

  it('a step the server already has is not shown twice', () => {
    expect(mergeUnsentSteps(server, [{ id: 'abc', client_id: 'c-1', comment: 'Acceptée' }])).toEqual(server);
  });

  it('read on the phone: a step not sent yet already in the list gets the mark', () => {
    const list = [{ id: 'phone-1', client_id: 'c1', created_date: '2026-12-28T09:00:00Z' }, { id: '12', created_date: '2026-12-27T09:00:00Z' }];
    const merged = mergeUnsentSteps(list, [{ id: 'phone-1', client_id: 'c1' }]);
    expect(merged).toHaveLength(2);
    expect(merged[0].pending_upload).toBe(true);
    expect(merged[1].pending_upload).toBeUndefined();
  });
});
