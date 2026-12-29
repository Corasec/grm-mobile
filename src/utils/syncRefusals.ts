import { TABLE_NAMES } from '../migrations/tableName';
import { syncServiceInstance, SyncRefusal } from '../services/shared/SyncService';
import { i18n } from '../translations/i18n';

/** Server explanation, with the name of the field concerned when there is one. */
function explanation(refusal: { message: string; field?: string | null }): string {
  if (!refusal.field) return refusal.message;
  const key = `field_${refusal.field}`;
  const label = i18n.t(key, { defaultValue: refusal.field });
  return `${label} : ${refusal.message}`;
}

/** Message shown when the server did not take something sent by this phone. */
export function refusalText(refusal: SyncRefusal): string {
  const code = refusal.trackingCode ?? '';
  const message = explanation(refusal);
  if (refusal.table === TABLE_NAMES.issue) {
    return refusal.kind === 'update'
      ? i18n.t('sync_refused_update', { code, message })
      : i18n.t('sync_refused_issue', { code, message });
  }
  return i18n.t('sync_refused_step', { message });
}

/** Marker of an issue not sent yet: waiting for the connection, or refused with the reason. */
export function pendingUploadText(issue: { tracking_code?: string | null }): string {
  const refusal = syncServiceInstance.getIssueRefusalByTrackingCode(issue?.tracking_code);
  return refusal
    ? i18n.t('issue_refused_by_server', { message: explanation(refusal) })
    : i18n.t('issue_pending_upload');
}

/** Refusal of a step not sent (null when it is only waiting to be sent). */
export function stepRefusalText(step: { id?: string | null; pending_upload?: boolean }): string | null {
  if (!step?.pending_upload || !step.id) return null;
  const refusal = syncServiceInstance.getRefusal(TABLE_NAMES.issueComment, String(step.id));
  return refusal ? i18n.t('sync_refused_step', { message: explanation(refusal) }) : null;
}
