/**
 * Self-update of the Android app: the server publishes the latest APK
 * (GET /api/mobile/latest-version/, see the web app ``releases``); the app compares its own
 * versionCode (android.versionCode in app.json) and offers the update.
 */

export type MobileRelease = {
  version_code: number;
  version_name: string;
  min_version_code: number;
  notes?: string;
  url: string;
  size?: number;
  sha256?: string;
};

/** Checks happen at startup, then every 6 hours while the app is open. */
export const UPDATE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

export function isValidRelease(release: any): release is MobileRelease {
  return (
    !!release &&
    Number.isInteger(release.version_code) &&
    typeof release.version_name === 'string' &&
    typeof release.url === 'string' &&
    release.url.length > 0
  );
}

export function isUpdateAvailable(currentVersionCode: number | null | undefined, release: any): boolean {
  if (!currentVersionCode || !isValidRelease(release)) return false;
  return release.version_code > currentVersionCode;
}

/** The update cannot be postponed when the installed version is older than the last mandatory one. */
export function isUpdateMandatory(currentVersionCode: number | null | undefined, release: any): boolean {
  if (!isUpdateAvailable(currentVersionCode, release)) return false;
  return currentVersionCode! < (release.min_version_code || 0);
}

/** "40,2 Mo" (French users), empty when unknown. */
export function formatSize(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} Mo`;
}

/** Local file name of a release, e.g. eMGP-2.0.1.apk (safe characters only). */
export function apkFileName(release: MobileRelease): string {
  return `eMGP-${release.version_name.replace(/[^0-9A-Za-z._-]/g, '_')}.apk`;
}
