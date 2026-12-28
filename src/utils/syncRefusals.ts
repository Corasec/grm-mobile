import { TABLE_NAMES } from '../migrations/tableName';
import { syncServiceInstance, SyncRefusal } from '../services/shared/SyncService';
import { i18n } from '../translations/i18n';

/** Message shown when the server did not take something sent by this phone. */
export function refusalText(refusal: SyncRefusal): string {
  const code = refusal.trackingCode ?? '';
  if (refusal.table === TABLE_NAMES.issue) {
    return refusal.kind === 'update'
      ? i18n.t('sync_refused_update', { code, message: refusal.message })
      : i18n.t('sync_refused_issue', { code, message: refusal.message });
  }
  return i18n.t('sync_refused_step', { message: refusal.message });
}

/** Marker of an issue not sent yet: waiting for the connection, or refused with the reason. */
export function pendingUploadText(issue: { tracking_code?: string | null }): string {
  const refusal = syncServiceInstance.getIssueRefusalByTrackingCode(issue?.tracking_code);
  return refusal
    ? i18n.t('issue_refused_by_server', { message: refusal.message })
    : i18n.t('issue_pending_upload');
}
