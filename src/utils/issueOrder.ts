/**
 * Order of the issue lists: the issues still to handle first, the resolved and rejected ones at
 * the bottom (nothing left to do), each group most recent first, by last activity (default) or by
 * intake date.
 *
 * Last activity = the latest of the issue's own dates (intake, creation, last change on the server)
 * and of the dates of its steps, comments and attachments on the phone, those not sent yet included:
 * the issue just worked on comes first even offline.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Q } from '@nozbe/watermelondb';

export type IssueOrderMode = 'activity' | 'intake';
export const DEFAULT_ISSUE_ORDER: IssueOrderMode = 'activity';
export const ISSUE_ORDER_STORAGE_KEY = 'issue-list-order';

type StatusLike = { id?: string | number | null; final_status?: boolean; rejected_status?: boolean };

const time = (value: unknown): number => {
  if (!value) return 0;
  const t = new Date(value as string).getTime();
  return Number.isNaN(t) ? 0 : t;
};

const statusId = (issue: any): string | null => {
  const status = issue?.status;
  if (status == null) return null;
  return String(typeof status === 'object' ? status.id : status);
};

/** Ids of the statuses that close an issue (resolved, rejected). */
export function closedStatusIds(statuses: StatusLike[] | null | undefined): Set<string> {
  return new Set(
    (statuses ?? [])
      .filter((s) => s && (s.final_status === true || s.rejected_status === true) && s.id != null)
      .map((s) => String(s.id))
  );
}

export function isClosed(issue: any, closed: Set<string>): boolean {
  const id = statusId(issue);
  return id != null && closed.has(id);
}

/** Time (ms) of the last activity of an issue; childTimes: latest step/comment/attachment by issue id. */
export function lastActivity(issue: any, childTimes?: Map<string, number>): number {
  return Math.max(
    time(issue?.updated_date),
    time(issue?.created_date),
    time(issue?.intake_date),
    childTimes?.get(String(issue?.id)) ?? 0
  );
}

/** Ordered copy: open issues then closed ones, each most recent first by the chosen date. */
export function orderIssues<T>(
  issues: T[] | null | undefined,
  options: { mode: IssueOrderMode; closed: Set<string>; childTimes?: Map<string, number> }
): T[] {
  const key = (issue: any) =>
    options.mode === 'intake'
      ? time(issue?.intake_date) || time(issue?.created_date)
      : lastActivity(issue, options.childTimes);
  return (issues ?? [])
    .map((issue, index) => ({ issue, index, closed: isClosed(issue, options.closed), key: key(issue) }))
    .sort((a, b) => Number(a.closed) - Number(b.closed) || b.key - a.key || a.index - b.index)
    .map((entry) => entry.issue);
}

/** Latest date of the steps, comments and attachments of each issue on the phone. */
export async function latestChildTimes(database: any, tableNames: string[]): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (!database) return result;
  for (const table of tableNames) {
    try {
      const rows = await database.get(table).query(Q.where('parent_id', Q.notEq(null))).fetch();
      for (const row of rows) {
        const raw = row?._raw ?? row;
        const parent = raw?.parent_id;
        if (parent == null || parent === '') continue;
        const t = Math.max(time(raw.created_date), time(raw.updated_date));
        const id = String(parent);
        if (t > (result.get(id) ?? 0)) result.set(id, t);
      }
    } catch {
      // Table not available: the issue's own dates are enough
    }
  }
  return result;
}

export async function loadIssueOrder(): Promise<IssueOrderMode> {
  try {
    const stored = await AsyncStorage.getItem(ISSUE_ORDER_STORAGE_KEY);
    return stored === 'intake' || stored === 'activity' ? stored : DEFAULT_ISSUE_ORDER;
  } catch {
    return DEFAULT_ISSUE_ORDER;
  }
}

export async function saveIssueOrder(mode: IssueOrderMode): Promise<void> {
  try {
    await AsyncStorage.setItem(ISSUE_ORDER_STORAGE_KEY, mode);
  } catch {
    // Kept for this session only
  }
}
