import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  closedStatusIds,
  latestChildTimes,
  lastActivity,
  loadIssueOrder,
  orderIssues,
  saveIssueOrder,
} from './issueOrder';

const statuses = [
  { id: 1, final_status: false },
  { id: 2, final_status: true }, // resolved
  { id: 5, rejected_status: true }, // rejected
];
const closed = closedStatusIds(statuses);
const issue = (id: string, status: any, intake: string, updated?: string) => ({
  id,
  status,
  intake_date: intake,
  created_date: intake,
  updated_date: updated ?? intake,
});

it('puts the resolved and rejected issues at the bottom, each group most recent first', () => {
  const list = [
    issue('resolved-new', { id: 2 }, '2026-12-20'),
    issue('open-old', { id: 1 }, '2026-12-01'),
    issue('rejected', '5', '2026-12-15'),
    issue('open-new', { id: '1' }, '2026-12-10'),
    issue('resolved-old', { id: '2' }, '2026-11-01'),
  ];
  expect(orderIssues(list, { mode: 'intake', closed }).map((i) => i.id)).toEqual([
    'open-new',
    'open-old',
    'resolved-new',
    'rejected',
    'resolved-old',
  ]);
});

it('orders by last activity: the issue worked on last comes first, steps on the phone included', () => {
  const list = [
    issue('a', { id: 1 }, '2026-12-20'),
    issue('b', { id: 1 }, '2026-12-01', '2026-12-25T10:00:00Z'), // escalated recently on the server
    issue('c', { id: 1 }, '2026-11-01'),
  ];
  const childTimes = new Map([['c', new Date('2026-12-28T09:00:00Z').getTime()]]); // step not sent yet
  expect(orderIssues(list, { mode: 'activity', closed, childTimes }).map((i) => i.id)).toEqual(['c', 'b', 'a']);
  expect(orderIssues(list, { mode: 'intake', closed, childTimes }).map((i) => i.id)).toEqual(['a', 'b', 'c']);
  expect(lastActivity(list[2], childTimes)).toBe(new Date('2026-12-28T09:00:00Z').getTime());
});

it('keeps the list given when the dates are equal or missing, and does not change it', () => {
  const list = [{ id: 'x' }, { id: 'y' }, issue('z', null, 'not a date')];
  const copy = [...list];
  expect(orderIssues(list, { mode: 'activity', closed }).map((i: any) => i.id)).toEqual(['x', 'y', 'z']);
  expect(list).toEqual(copy);
  expect(orderIssues(undefined, { mode: 'activity', closed })).toEqual([]);
});

it('reads the latest step, comment or attachment of each issue on the phone', async () => {
  const rows: Record<string, any[]> = {
    issue_comment: [
      { _raw: { parent_id: '7', created_date: '2026-12-01T08:00:00Z' } },
      { _raw: { parent_id: '7', created_date: '2026-12-03T08:00:00Z' } },
    ],
    issue_attachment: [{ _raw: { parent_id: '7', created_date: '2026-12-02T08:00:00Z', updated_date: 0 } }],
  };
  const database = { get: (table: string) => ({ query: () => ({ fetch: async () => rows[table] }) }) };
  const times = await latestChildTimes(database, ['issue_comment', 'issue_attachment', 'missing']);
  expect(times.get('7')).toBe(new Date('2026-12-03T08:00:00Z').getTime());
  expect(await latestChildTimes(null, ['issue_comment'])).toEqual(new Map());
});

it('remembers the order chosen, last activity by default', async () => {
  await AsyncStorage.clear();
  expect(await loadIssueOrder()).toBe('activity');
  await saveIssueOrder('intake');
  expect(await loadIssueOrder()).toBe('intake');
});
