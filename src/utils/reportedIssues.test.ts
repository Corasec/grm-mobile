import { hasAssignee, isReportedBy, mergeUnsentReportedIssues } from './reportedIssues';

describe('reported issues', () => {
  it('recognises the reporter as an object or an id', () => {
    expect(isReportedBy({ reporter: { id: 7 } }, '7')).toBe(true);
    expect(isReportedBy({ reporter: '7' }, 7)).toBe(true);
    expect(isReportedBy({ reporter: { id: 8 } }, 7)).toBe(false);
    expect(isReportedBy({}, 7)).toBe(false);
  });

  it('tells an issue without assignee', () => {
    expect(hasAssignee({ assignee: null })).toBe(false);
    expect(hasAssignee({ assignee: 'null' })).toBe(false);
    expect(hasAssignee({})).toBe(false);
    expect(hasAssignee({ assignee: { id: null } })).toBe(false);
    expect(hasAssignee({ assignee: { id: 3, name: 'CCGP' } })).toBe(true);
    expect(hasAssignee({ assignee: '3' })).toBe(true);
  });

  it('adds the unsent issues of the user, marked pending, most recent first', () => {
    const server = [{ tracking_code: 'lac7-1', reporter: { id: 7 }, intake_date: '2026-12-01' }];
    const unsent = [
      { tracking_code: 'lac7-2', reporter: { id: 7 }, intake_date: '2026-12-20' },
      { tracking_code: 'lac8-1', reporter: { id: 8 }, intake_date: '2026-12-21' },
    ];
    const merged = mergeUnsentReportedIssues(server, unsent, 7);
    expect(merged.map((i) => i.tracking_code)).toEqual(['lac7-2', 'lac7-1']);
    expect(merged[0].pending_upload).toBe(true);
    expect(merged[1].pending_upload).toBeUndefined();
  });

  it('does not duplicate an issue already in the list (offline list read from the phone)', () => {
    const local = [{ tracking_code: 'lac7-1', reporter: { id: 7 } }, { tracking_code: 'lac7-0', reporter: { id: 7 } }];
    const unsent = [{ tracking_code: 'lac7-1', reporter: { id: 7 } }];
    const merged = mergeUnsentReportedIssues(local, unsent, 7);
    expect(merged).toHaveLength(2);
    expect(merged.find((i) => i.tracking_code === 'lac7-1').pending_upload).toBe(true);
    expect(merged.find((i) => i.tracking_code === 'lac7-0').pending_upload).toBeUndefined();
    expect(mergeUnsentReportedIssues(undefined, unsent, 7)).toHaveLength(1);
  });

  it('returns the list unchanged when nothing is waiting', () => {
    const server = [{ tracking_code: 'lac7-1', reporter: { id: 7 } }];
    expect(mergeUnsentReportedIssues(server, [], 7)).toBe(server);
  });
});
