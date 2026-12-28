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
});
