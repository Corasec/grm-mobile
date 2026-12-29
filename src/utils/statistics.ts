/**
 * Figures of the Statistics screen, from the issues held on the phone (reported by the user or
 * assigned to them). Pure functions, tested apart from the screen.
 */

export type StatsPeriod = '30d' | '3m' | 'all';
export type StatsScope = 'all' | 'assigned' | 'reported';
export type Row = { key: string; label: string; count: number; percent: number };

type StatusLike = { id?: string | number | null; name?: string; final_status?: boolean; rejected_status?: boolean };
type Named = { id?: string | number | null; name?: string };

const DAY_MS = 24 * 60 * 60 * 1000;
export const UNKNOWN_KEY = '__unknown__';
export const OTHERS_KEY = '__others__';

const idOf = (value: any): string | null => {
  if (value == null || value === '') return null;
  if (typeof value === 'object') return value.id == null ? null : String(value.id);
  return String(value);
};

const sameUser = (person: any, userId: string | number | null | undefined) =>
  userId != null && idOf(person) != null && idOf(person) === String(userId);

/** Start of the day (local time) of a date. */
export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Date the issue was received: intake date, else creation date. */
export function receivedAt(issue: any): Date | null {
  const value = issue?.intake_date || issue?.created_date;
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Issues of the chosen scope and received in the chosen period. */
export function filterIssues<T>(
  issues: T[] | null | undefined,
  options: { period: StatsPeriod; scope: StatsScope; userId: string | number | null | undefined; now?: Date }
): T[] {
  const now = options.now ?? new Date();
  const since =
    options.period === '30d'
      ? new Date(startOfDay(now).getTime() - 29 * DAY_MS)
      : options.period === '3m'
        ? new Date(now.getFullYear(), now.getMonth() - 3, now.getDate())
        : null;
  return (issues ?? []).filter((issue: any) => {
    if (options.scope === 'assigned' && !sameUser(issue?.assignee, options.userId)) return false;
    if (options.scope === 'reported' && !sameUser(issue?.reporter, options.userId)) return false;
    if (since) {
      const received = receivedAt(issue);
      if (!received || received < since) return false;
    }
    return true;
  });
}

/** Ids of the statuses that close an issue (resolved, rejected). */
export function closedIds(statuses: StatusLike[] | null | undefined): Set<string> {
  return new Set(
    (statuses ?? []).filter((s) => s && (s.final_status || s.rejected_status) && s.id != null).map((s) => String(s.id))
  );
}

export const isClosed = (issue: any, closed: Set<string>) => {
  const id = idOf(issue?.status);
  return id != null && closed.has(id);
};

/** Deadline (YYYY-MM-DD) as a local day; null when none. */
function deadlineDay(issue: any): Date | null {
  const value: string | undefined = issue?.deadline;
  if (!value) return null;
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
}

export type Summary = { followed: number; toHandle: number; late: number; closed: number };

/**
 * Followed: all the issues; to handle: open and assigned to the user; late: open with the deadline
 * passed; closed: resolved or rejected.
 */
export function summary(issues: any[], closed: Set<string>, userId: string | number | null | undefined, now = new Date()): Summary {
  const today = startOfDay(now);
  let toHandle = 0;
  let late = 0;
  let closedCount = 0;
  for (const issue of issues) {
    if (isClosed(issue, closed)) {
      closedCount += 1;
      continue;
    }
    if (sameUser(issue?.assignee, userId)) toHandle += 1;
    const deadline = deadlineDay(issue);
    if (deadline && deadline < today) late += 1;
  }
  return { followed: issues.length, toHandle, late, closed: closedCount };
}

export type DeadlineBuckets = { late: number; today: number; week: number; later: number; none: number };

/** Open issues by deadline: passed, today, within 7 days, later, without deadline. */
export function deadlineBuckets(issues: any[], closed: Set<string>, now = new Date()): DeadlineBuckets {
  const today = startOfDay(now).getTime();
  const buckets: DeadlineBuckets = { late: 0, today: 0, week: 0, later: 0, none: 0 };
  for (const issue of issues) {
    if (isClosed(issue, closed)) continue;
    const deadline = deadlineDay(issue);
    if (!deadline) buckets.none += 1;
    else if (deadline.getTime() < today) buckets.late += 1;
    else if (deadline.getTime() === today) buckets.today += 1;
    else if (deadline.getTime() <= today + 7 * DAY_MS) buckets.week += 1;
    else buckets.later += 1;
  }
  return buckets;
}

export type WeekCount = { start: Date; count: number };

/** Issues received each week (weeks starting on Monday), the last `weeks` weeks, oldest first. */
export function weeklyCounts(issues: any[], now = new Date(), weeks = 8): WeekCount[] {
  const today = startOfDay(now);
  const monday = new Date(today.getTime() - ((today.getDay() + 6) % 7) * DAY_MS);
  const result: WeekCount[] = [];
  for (let i = weeks - 1; i >= 0; i -= 1) {
    const start = new Date(monday);
    start.setDate(monday.getDate() - 7 * i);
    result.push({ start, count: 0 });
  }
  for (const issue of issues) {
    const received = receivedAt(issue);
    if (!received) continue;
    for (let i = result.length - 1; i >= 0; i -= 1) {
      if (received >= result[i].start) {
        const end = new Date(result[i].start);
        end.setDate(end.getDate() + 7);
        if (received < end) result[i].count += 1;
        break;
      }
    }
  }
  return result;
}

/**
 * Counts by a value of the issues, most frequent first, without the values at zero. Issues without
 * the value are counted under UNKNOWN_KEY (shown last). With `top`, the rest is grouped under
 * OTHERS_KEY.
 */
export function countBy(
  issues: any[],
  keyOf: (issue: any) => string | null,
  labelOf: (key: string) => string,
  options: { top?: number; unknownLabel: string; othersLabel?: string }
): Row[] {
  const counts = new Map<string, number>();
  let unknown = 0;
  for (const issue of issues) {
    const key = keyOf(issue);
    if (key == null) unknown += 1;
    else counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const total = issues.length || 1;
  const row = (key: string, label: string, count: number): Row => ({
    key,
    label,
    count,
    percent: Math.round((count / total) * 100),
  });
  let rows = Array.from(counts.entries())
    .map(([key, count]) => row(key, labelOf(key), count))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  if (options.top && rows.length > options.top + 1) {
    const rest = rows.slice(options.top).reduce((sum, r) => sum + r.count, 0);
    rows = [...rows.slice(0, options.top), row(OTHERS_KEY, options.othersLabel ?? '…', rest)];
  }
  if (unknown > 0) rows.push(row(UNKNOWN_KEY, options.unknownLabel, unknown));
  return rows;
}

/** Name of a value from a list (statuses, types...), else the issue's own copy of it. */
export function nameFrom(list: Named[] | null | undefined, fallback: Map<string, string>) {
  const names = new Map((list ?? []).filter((x) => x?.id != null).map((x) => [String(x.id), x.name ?? '']));
  return (key: string) => names.get(key) || fallback.get(key) || key;
}

/** Names carried by the issues themselves (status, type, category objects), by id. */
export function namesInIssues(issues: any[], field: string): Map<string, string> {
  const names = new Map<string, string>();
  for (const issue of issues) {
    const value = issue?.[field];
    if (value && typeof value === 'object' && value.id != null && value.name) names.set(String(value.id), value.name);
  }
  return names;
}

export const keyOfField = (field: string) => (issue: any) => idOf(issue?.[field]);

/** Age group of the complainant (citizen.age_group: id, or object on an issue not sent yet). */
export const ageGroupKey = (issue: any) => idOf(issue?.citizen?.age_group ?? issue?.citizen_age_group ?? issue?.ageGroup);

/** Sex of the complainant: "male" / "female", else unknown. */
export const genderKey = (issue: any) => {
  const value = issue?.citizen?.gender ?? issue?.gender;
  return value === 'male' || value === 'female' ? value : null;
};
