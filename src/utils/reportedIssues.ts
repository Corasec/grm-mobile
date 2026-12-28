/**
 * "Reported" list: the server only knows an issue once the phone has sent it (synchronisation).
 * Issues recorded on the phone and not sent yet are added to the list, marked "pending upload",
 * so the reporter sees the issue as soon as it is recorded.
 */

function sameUser(value: any, userId: any): boolean {
  if (value === null || value === undefined || userId === null || userId === undefined) return false;
  const id = typeof value === 'object' ? value.id : value;
  return String(id) === String(userId);
}

export function isReportedBy(issue: any, userId: any): boolean {
  return sameUser(issue?.reporter, userId);
}

export function hasAssignee(issue: any): boolean {
  const assignee = issue?.assignee;
  if (assignee === null || assignee === undefined || assignee === '' || assignee === 'null') return false;
  if (typeof assignee === 'object') return assignee.id !== null && assignee.id !== undefined;
  return true;
}

function intakeTime(issue: any): number {
  const time = new Date(issue?.intake_date ?? issue?.created_date ?? 0).getTime();
  return Number.isNaN(time) ? 0 : time;
}

export function mergeUnsentReportedIssues(list: any[] | null | undefined, unsent: any[] | null | undefined, userId: any): any[] {
  const base = list ?? [];
  const mine = (unsent ?? []).filter((issue) => isReportedBy(issue, userId) && issue?.tracking_code);
  if (mine.length === 0) return base;
  const unsentCodes = new Set(mine.map((issue) => issue.tracking_code));
  const known = new Set(base.map((issue) => issue?.tracking_code).filter(Boolean));
  // Offline, the list already comes from the phone: the unsent issues are in it, only marked here
  const marked = base.map((issue) => (unsentCodes.has(issue?.tracking_code) ? { ...issue, pending_upload: true } : issue));
  const extra = mine.filter((issue) => !known.has(issue.tracking_code)).map((issue) => ({ ...issue, pending_upload: true }));
  return [...extra, ...marked].sort((a, b) => intakeTime(b) - intakeTime(a));
}
