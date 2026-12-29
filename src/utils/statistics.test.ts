import {
  ageGroupKey,
  closedIds,
  countBy,
  deadlineBuckets,
  filterIssues,
  genderKey,
  keyOfField,
  nameFrom,
  namesInIssues,
  OTHERS_KEY,
  summary,
  UNKNOWN_KEY,
  weeklyCounts,
} from './statistics';

// Wednesday 28 January 2026, local time
const NOW = new Date(2026, 0, 28, 10, 0);
const day = (offset: number) => {
  const d = new Date(2026, 0, 28 + offset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const statuses = [
  { id: 1, name: 'Enregistrée' },
  { id: 2, name: 'Acceptée' },
  { id: 3, name: 'Résolue', final_status: true },
  { id: 4, name: 'Rejetée', rejected_status: true },
];
const closed = closedIds(statuses);
const me = 7;

const issues = [
  { id: 'a', status: { id: 2 }, assignee: { id: me }, reporter: { id: 9 }, deadline: day(-2), intake_date: day(-3) },
  { id: 'b', status: '1', assignee: me, reporter: { id: me }, deadline: day(0), intake_date: day(-1) },
  { id: 'c', status: { id: 2 }, assignee: { id: 5 }, reporter: { id: me }, deadline: day(5), intake_date: day(-40) },
  { id: 'd', status: { id: 3 }, assignee: { id: me }, reporter: { id: me }, deadline: null, intake_date: day(-100) },
  { id: 'e', status: { id: 2 }, assignee: { id: me }, reporter: { id: 9 }, deadline: day(30), created_date: day(-10) },
  { id: 'f', status: { id: 4 }, assignee: { id: me }, reporter: { id: 9 }, deadline: null, intake_date: day(-5) },
];

it('keeps the issues of the scope and of the period chosen', () => {
  const ids = (period: any, scope: any) => filterIssues(issues, { period, scope, userId: me, now: NOW }).map((i: any) => i.id);
  expect(ids('all', 'all')).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
  expect(ids('all', 'assigned')).toEqual(['a', 'b', 'd', 'e', 'f']);
  expect(ids('all', 'reported')).toEqual(['b', 'c', 'd']);
  expect(ids('30d', 'all')).toEqual(['a', 'b', 'e', 'f']); // creation date when no intake date
  expect(ids('3m', 'all')).toEqual(['a', 'b', 'c', 'e', 'f']);
});

it('sums up: followed, to handle (open and mine), late (deadline passed), closed', () => {
  expect(summary(issues, closed, me, NOW)).toEqual({ followed: 6, toHandle: 3, late: 1, closed: 2 });
});

it('sorts the open issues by deadline', () => {
  expect(deadlineBuckets(issues, closed, NOW)).toEqual({ late: 1, today: 1, week: 1, later: 1, none: 0 });
});

it('counts the issues received each week, Monday to Sunday, oldest week first', () => {
  const weeks = weeklyCounts(issues, NOW, 8);
  expect(weeks).toHaveLength(8);
  expect(weeks[7].start).toEqual(new Date(2026, 0, 26)); // Monday of this week
  expect(weeks[7].count).toBe(1); // b (Tuesday 27); a (Sunday 25) is in the week before
  expect(weeks[6].count).toBe(2); // a and f (Friday 23)
  // a, b, c (40 days ago), e, f: within the 8 weeks; d (100 days ago) is not
  expect(weeks.reduce((sum, w) => sum + w.count, 0)).toBe(5);
});

it('counts by value, most frequent first, zeros hidden, unknown last, the rest grouped', () => {
  const rows = countBy(
    [{ t: 'x' }, { t: 'y' }, { t: 'x' }, {}, { t: 'z' }, { t: 'w' }],
    (i) => i.t ?? null,
    (key) => key.toUpperCase(),
    { unknownLabel: 'Non renseigné', top: 2, othersLabel: 'Autres' }
  );
  expect(rows.map((r) => [r.key, r.label, r.count, r.percent])).toEqual([
    ['x', 'X', 2, 33],
    ['w', 'W', 1, 17],
    [OTHERS_KEY, 'Autres', 2, 33],
    [UNKNOWN_KEY, 'Non renseigné', 1, 17],
  ]);
  // Not grouped when only one would be left over
  expect(countBy([{ t: 'x' }, { t: 'y' }, { t: 'z' }], (i) => i.t, (k) => k, { top: 2, unknownLabel: '?' })).toHaveLength(3);
});

it('names the values from the lists, else from the copy carried by the issues', () => {
  const name = nameFrom(statuses, namesInIssues([{ status: { id: 99, name: 'Ancien statut' } }], 'status'));
  expect(name('2')).toBe('Acceptée');
  expect(name('99')).toBe('Ancien statut');
  expect(keyOfField('status')(issues[1])).toBe('1');
});

it('reads the age group and the sex of the complainant, sent or not', () => {
  expect(ageGroupKey({ citizen: { age_group: 3 } })).toBe('3');
  expect(ageGroupKey({ citizen: { age_group: { id: 4, name: '15 - 29' } } })).toBe('4');
  expect(ageGroupKey({ citizen: null })).toBeNull();
  expect(genderKey({ citizen: { gender: 'female' } })).toBe('female');
  expect(genderKey({ citizen: { gender: '' } })).toBeNull();
});
