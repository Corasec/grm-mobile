/**
 * Session rejected by the server (account deactivated in the dashboard, token deleted):
 * every API call answering 401 with a token notifies the listeners (the private router shows
 * a blocking screen). Nothing is deleted: unsent data stays on the phone.
 *
 * Local data owner: unsent data belongs to the account that created it. Another account cannot
 * log in on the phone while such data is waiting (it would be sent under the wrong name).
 */

/** ``obsolete``: the server refuses this app version (an update is needed), not the account. */
export type SessionRejection = { obsolete: boolean };
type Listener = (rejection: SessionRejection) => void;
const listeners = new Set<Listener>();

export function onSessionRejected(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifySessionRejected(rejection: SessionRejection = { obsolete: false }): void {
  listeners.forEach((listener) => listener(rejection));
}

/** Code sent by the server when the app version is older than the last mandatory release. */
export const APP_VERSION_OBSOLETE_CODE = 'app_version_obsolete';

export function isAppVersionObsolete(data: any): boolean {
  return !!data && typeof data === 'object' && data.code === APP_VERSION_OBSOLETE_CODE;
}

/** A 401 on a call sent with a token (not the login call itself, which answers 401 on a wrong password). */
export function isSessionRejected(status?: number, config?: { url?: string; headers?: any }): boolean {
  if (status !== 401 || !config) return false;
  if ((config.url ?? '').includes('authentication/login')) return false;
  const headers = config.headers ?? {};
  return Boolean(headers.Authorization ?? headers.authorization ?? headers.common?.Authorization);
}

export const LOCAL_DATA_OWNER_KEY = 'local_data_owner';

export function normalizeAccount(username?: string | null): string {
  return (username ?? '').trim().toLowerCase();
}

/** Whether ``username`` may log in, given the owner of the local data and whether some of it is unsent. */
export function canLogInOnThisPhone(owner: string | null, username: string, hasUnsentData: boolean): boolean {
  if (!owner || !hasUnsentData) return true;
  return normalizeAccount(owner) === normalizeAccount(username);
}

/** Server id of the account the local data belongs to (set at each successful login). */
export const LOCAL_DATA_OWNER_ID_KEY = 'local_data_owner_id';

/**
 * Whether the local data must be erased before ``userId`` uses the phone: it belongs to another
 * account (shared phone). The sync only pulls what changed since the last sync of the previous
 * account, so the new account would miss its older issues, and the previous account's issues
 * (complainant contacts included) would stay on the phone. Unsent data is never erased: another
 * account cannot log in while it is waiting (see ``canLogInOnThisPhone``).
 *
 * ``ownerId`` unknown (last login made by an older app version): fall back on the identifier typed
 * at that login; if that is unknown too, erase only when nothing is waiting to be sent.
 */
export function mustPurgeLocalData(
  ownerId: string | number | null | undefined,
  owner: string | null | undefined,
  userId: string | number,
  username: string,
  hasUnsentData: boolean
): boolean {
  if (hasUnsentData) return false;
  if (ownerId !== null && ownerId !== undefined && ownerId !== '') return String(ownerId) !== String(userId);
  if (owner) return normalizeAccount(owner) !== normalizeAccount(username);
  return true;
}
