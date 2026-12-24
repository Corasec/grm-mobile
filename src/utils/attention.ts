/**
 * What needs the attention of the account logged in, computed on the phone from its local data
 * (works offline; the server data comes with each sync):
 * - committee: issues whose deadline is today or the next working day (the server escalates them
 *   automatically once it has passed), and issues newly received (assigned or escalated to it);
 * - facilitator: issues it reported that were resolved or rejected (to inform the complainant);
 * - everybody: reminders sent from "Committee follow-up" (see services/reminders).
 *
 * Phone notifications never contain the content of an issue, only counts.
 */
import { isIssueClosed } from './issueStatus';

export type AttentionIssue = {
  id: string | number;
  tracking_code?: string;
  deadline?: string | null;
  escalated_date?: string | null;
  status?: any;
  assignee?: any;
  reporter?: any;
};

export type Attention<T extends AttentionIssue = AttentionIssue> = {
  dueToday: T[];
  dueNextWorkingDay: T[];
  newlyReceived: T[];
  reportedClosed: T[];
};

const idOf = (user: any) => (user && typeof user === 'object' ? user.id : user);
const same = (a: any, b: any) => a != null && b != null && String(a) === String(b);

/** "Seen" key of an issue received by the committee: a new escalation to it makes it new again. */
export const receivedKey = (issue: AttentionIssue) => `r:${issue.id}:${issue.escalated_date ?? ''}`;
/** "Seen" key of a reported issue once closed (resolved or rejected). */
export const closedKey = (issue: AttentionIssue) => `c:${issue.id}`;

/** Local calendar date YYYY-MM-DD. */
export function isoDay(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Next working day (Monday to Friday) after ``date``. */
export function nextWorkingDay(date: Date): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  while (next.getDay() === 0 || next.getDay() === 6) next.setDate(next.getDate() + 1);
  return next;
}

/** Previous working day before ``date``. */
export function previousWorkingDay(date: Date): Date {
  const prev = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  while (prev.getDay() === 0 || prev.getDay() === 6) prev.setDate(prev.getDate() - 1);
  return prev;
}

/** Date of a "YYYY-MM-DD" deadline, at midnight local time; null if invalid. */
export function parseDay(day?: string | null): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day ?? '');
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function computeAttention<T extends AttentionIssue>({
  issues,
  userId,
  statuses = [],
  seenKeys = [],
  now = new Date(),
}: {
  issues: T[];
  userId: string | number;
  statuses?: any[];
  // Keys (receivedKey / closedKey) of what the account has already looked at
  seenKeys?: string[];
  now?: Date;
}): Attention<T> {
  const today = isoDay(now);
  const nextDay = isoDay(nextWorkingDay(now));
  const seen = new Set(seenKeys);
  const result: Attention<T> = { dueToday: [], dueNextWorkingDay: [], newlyReceived: [], reportedClosed: [] };

  for (const issue of issues) {
    const closed = isIssueClosed(issue.status, statuses);
    if (same(idOf(issue.assignee), userId) && !closed) {
      const deadline = (issue.deadline ?? '').slice(0, 10);
      if (deadline === today) result.dueToday.push(issue);
      else if (deadline && deadline > today && deadline <= nextDay) result.dueNextWorkingDay.push(issue);
      if (!seen.has(receivedKey(issue))) result.newlyReceived.push(issue);
    }
    if (same(idOf(issue.reporter), userId) && !same(idOf(issue.assignee), userId) && closed && !seen.has(closedKey(issue))) {
      result.reportedClosed.push(issue);
    }
  }
  return result;
}

/** Keys of everything currently listed: used to mark all as seen (and at the first start). */
export function currentKeys(attention: Attention): string[] {
  return [...attention.newlyReceived.map(receivedKey), ...attention.reportedClosed.map(closedKey)];
}

export function attentionCount(attention: Attention, unreadReminders = 0): number {
  const due = new Set([...attention.dueToday, ...attention.dueNextWorkingDay].map((i) => String(i.id)));
  const others = [...attention.newlyReceived, ...attention.reportedClosed].filter((i) => !due.has(String(i.id)));
  return due.size + others.length + unreadReminders;
}

export type PlannedNotification = { id: string; at: number; kind: 'due_tomorrow' | 'due_today' | 'unsent'; count: number };

export const MORNING_HOUR = 8;

/**
 * Phone notifications to program in advance for the open issues assigned to ``userId``: at 8:00
 * on the working day before the deadline and on the deadline day (grouped by day). Shown even if
 * the app is closed and offline. Past moments are skipped.
 */
export function planDeadlineNotifications({
  issues,
  userId,
  statuses = [],
  now = new Date(),
}: {
  issues: AttentionIssue[];
  userId: string | number;
  statuses?: any[];
  now?: Date;
}): PlannedNotification[] {
  const byMoment = new Map<string, PlannedNotification>();
  const add = (day: Date, kind: PlannedNotification['kind']) => {
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), MORNING_HOUR).getTime();
    if (at <= now.getTime()) return;
    const id = `emgp-${kind}-${isoDay(day)}`;
    const entry = byMoment.get(id) ?? { id, at, kind, count: 0 };
    entry.count += 1;
    byMoment.set(id, entry);
  };
  for (const issue of issues) {
    if (!same(idOf(issue.assignee), userId) || isIssueClosed(issue.status, statuses)) continue;
    const deadline = parseDay(issue.deadline);
    if (!deadline) continue;
    add(previousWorkingDay(deadline), 'due_tomorrow');
    add(deadline, 'due_today');
  }
  return [...byMoment.values()].sort((a, b) => a.at - b.at);
}

export const UNSENT_REMINDER_DAYS = 2;

/** Notification "data not sent" two days after ``since`` (when the unsent data was first seen). */
export function planUnsentNotification(since: number, now = new Date()): PlannedNotification | null {
  const at = Math.max(since + UNSENT_REMINDER_DAYS * 24 * 3600 * 1000, now.getTime() + 60 * 1000);
  return { id: 'emgp-unsent', at, kind: 'unsent', count: 1 };
}
