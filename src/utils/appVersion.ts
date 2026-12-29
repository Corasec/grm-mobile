import Constants from 'expo-constants';
import { version } from "../../package.json"
import appSchema from "../migrations/appSchema";

type Version = `v${string} - ${number}`
// Sent to the server ("App-Version" header, mandatory update check): keep this format
export const appVersion: Version = `v${version} - ${appSchema.version}`;

/**
 * Shown on the profile, for support: version, build number (versionCode, raised by every APK even
 * when the version stays the same) and version of the phone's database.
 */
export function displayVersion(build: number | undefined = Constants.expoConfig?.android?.versionCode): string {
  const buildText = build ? ` (${build})` : '';
  return `v${version}${buildText} · base ${appSchema.version}`;
}
