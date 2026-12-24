import {
  attentionCount,
  computeAttention,
  currentKeys,
  isoDay,
  nextWorkingDay,
  planDeadlineNotifications,
  planUnsentNotification,
  previousWorkingDay,
} from './attention';

const open = { id: 1, open_status: true };
const resolved = { id: 2, final_status: true };
const me = { id: 7, name: 'CCGP' };
// Thursday 24 December 2026, 10:00
const now = new Date(2026, 11, 24, 10);

describe('working days', () => {
  it('skips the week-end', () => {
    expect(isoDay(nextWorkingDay(new Date(2026, 11, 25)))).toBe('2026-12-28'); // Friday -> Monday
    expect(isoDay(previousWorkingDay(new Date(2026, 11, 28)))).toBe('2026-12-25'); // Monday -> Friday
  });
});

describe('computeAttention', () => {
  const issues = [
    { id: 'a', deadline: '2026-12-24', status: open, assignee: me },
    { id: 'b', deadline: '2026-12-25', status: open, assignee: me },
    { id: 'c', deadline: '2026-12-31', status: open, assignee: me },
    { id: 'd', deadline: '2026-12-24', status: resolved, assignee: me },
    { id: 'e', deadline: '2026-12-24', status: open, assignee: { id: 9 } },
    { id: 'f', status: resolved, assignee: { id: 9 }, reporter: me },
  ];

  it('lists the deadlines of today and of the next working day, open issues of the account only', () => {
    const attention = computeAttention({ issues, userId: 7, seenKeys: ['r:a:', 'r:b:', 'r:c:', 'c:f'], now });
    expect(attention.dueToday.map((i) => i.id)).toEqual(['a']);
    expect(attention.dueNextWorkingDay.map((i) => i.id)).toEqual(['b']);
    expect(attention.newlyReceived).toEqual([]);
    expect(attention.reportedClosed).toEqual([]);
  });

  it('lists the issues received and the reported issues closed that were not seen yet', () => {
    const attention = computeAttention({ issues, userId: '7', seenKeys: ['r:a:'], now });
    expect(attention.newlyReceived.map((i) => i.id)).toEqual(['b', 'c']);
    expect(attention.reportedClosed.map((i) => i.id)).toEqual(['f']);
    // b is due and new: counted once; c new; f closed; 2 reminders
    expect(attentionCount(attention, 2)).toBe(1 + 1 + 1 + 1 + 2);
  });

  it('reads the closed statuses from the list when the issue has only a status id', () => {
    const attention = computeAttention({
      issues: [{ id: 'g', deadline: '2026-12-24', status: 2, assignee: me }],
      userId: 7,
      statuses: [resolved],
      seenKeys: ['r:g:'],
      now,
    });
    expect(attention.dueToday).toEqual([]);
  });
});

describe('seen keys', () => {
  it('shows again an issue seen before when it is escalated to the committee', () => {
    const issue = { id: 'h', status: open, assignee: me, escalated_date: '2026-12-23T10:00:00Z' };
    const attention = computeAttention({ issues: [issue], userId: 7, seenKeys: ['r:h:'], now });
    expect(attention.newlyReceived.map((i) => i.id)).toEqual(['h']);
    expect(currentKeys(attention)).toEqual(['r:h:2026-12-23T10:00:00Z']);
  });
});

describe('planDeadlineNotifications', () => {
  it('programs 8:00 the working day before and the day of each deadline, grouped by day', () => {
    const planned = planDeadlineNotifications({
      issues: [
        { id: 'a', deadline: '2026-12-28', status: open, assignee: me }, // Monday
        { id: 'b', deadline: '2026-12-28', status: open, assignee: me },
        { id: 'c', deadline: '2026-12-24', status: open, assignee: me }, // today, 8:00 already past
        { id: 'd', deadline: '2026-12-29', status: resolved, assignee: me },
        { id: 'e', deadline: null, status: open, assignee: me },
      ],
      userId: 7,
      now,
    });
    expect(planned.map((p) => [p.id, p.count, new Date(p.at).getHours()])).toEqual([
      ['emgp-due_tomorrow-2026-12-25', 2, 8],
      ['emgp-due_today-2026-12-28', 2, 8],
    ]);
  });
});

describe('planUnsentNotification', () => {
  it('reminds two days after the data was first left unsent, never in the past', () => {
    const since = now.getTime() - 3600 * 1000;
    expect(planUnsentNotification(since, now)!.at).toBe(since + 2 * 24 * 3600 * 1000);
    const old = now.getTime() - 10 * 24 * 3600 * 1000;
    expect(planUnsentNotification(old, now)!.at).toBe(now.getTime() + 60 * 1000);
  });
});
