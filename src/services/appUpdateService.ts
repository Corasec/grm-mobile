import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { client } from '../utils/request';
import { apkFileName, isValidRelease } from '../utils/appUpdate';
import type { MobileRelease } from '../utils/appUpdate';

const FLAG_GRANT_READ_URI_PERMISSION = 1;
const APK_MIME_TYPE = 'application/vnd.android.package-archive';

/** versionCode of the installed app (android.versionCode of app.json, embedded at build time). */
export function getInstalledVersionCode(): number | null {
  const code = Constants.expoConfig?.android?.versionCode;
  return typeof code === 'number' ? code : null;
}

/** Latest release published on the server, ``null`` when none or offline. */
export async function fetchLatestRelease(): Promise<MobileRelease | null> {
  try {
    const response = await client.get('/api/mobile/latest-version/', { timeout: 15000 });
    return response.status === 200 && isValidRelease(response.data) ? response.data : null;
  } catch {
    return null; // offline or server unreachable: try again at the next check
  }
}

/**
 * Download the APK into the cache. After a network cut (or an app restart) the download resumes
 * where it stopped: the partial file is kept and only the missing bytes are requested (HTTP Range,
 * served by nginx). Returns the local file URI once complete.
 */
export async function downloadRelease(
  release: MobileRelease,
  onProgress: (fraction: number) => void
): Promise<string> {
  const fileName = apkFileName(release);
  const fileUri = `${FileSystem.cacheDirectory}${fileName}`;
  await deleteOtherApks(fileName);

  let info = await FileSystem.getInfoAsync(fileUri);
  if (info.exists && release.size && info.size > release.size) {
    await FileSystem.deleteAsync(fileUri, { idempotent: true }); // corrupted: start again
    info = await FileSystem.getInfoAsync(fileUri);
  }
  const alreadyWritten = info.exists ? info.size : 0;
  if (release.size && alreadyWritten === release.size) {
    onProgress(1);
    return fileUri; // already downloaded completely
  }

  const total = release.size || 0;
  const task = FileSystem.createDownloadResumable(
    release.url,
    fileUri,
    {},
    ({ totalBytesWritten, totalBytesExpectedToWrite }) => {
      const expected = total || totalBytesExpectedToWrite;
      if (expected > 0) onProgress(Math.min(totalBytesWritten / expected, 1));
    },
    alreadyWritten > 0 ? String(alreadyWritten) : undefined
  );
  const result = await task.downloadAsync();
  if (!result || (result.status !== 200 && result.status !== 206)) {
    throw new Error(`APK download failed (${result?.status ?? 'no response'})`);
  }

  // A server ignoring the Range header would have appended the whole file: check the size
  const done = await FileSystem.getInfoAsync(fileUri);
  if (release.size && (!done.exists || done.size !== release.size)) {
    await FileSystem.deleteAsync(fileUri, { idempotent: true });
    throw new Error('APK download incomplete');
  }
  onProgress(1);
  return fileUri;
}

/** Free the space taken by APKs of other versions (about 100 MB each). */
async function deleteOtherApks(keep: string): Promise<void> {
  try {
    const names = await FileSystem.readDirectoryAsync(FileSystem.cacheDirectory!);
    await Promise.all(
      names
        .filter((name) => /^eMGP-.*\.apk$/.test(name) && name !== keep)
        .map((name) => FileSystem.deleteAsync(`${FileSystem.cacheDirectory}${name}`, { idempotent: true }))
    );
  } catch {
    // cache not readable: nothing to clean
  }
}

/** Open the Android installer on the downloaded APK (the user confirms the installation). */
export async function installRelease(fileUri: string): Promise<void> {
  const contentUri = await FileSystem.getContentUriAsync(fileUri);
  await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
    data: contentUri,
    flags: FLAG_GRANT_READ_URI_PERMISSION,
    type: APK_MIME_TYPE,
  });
}
