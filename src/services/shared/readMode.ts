/**
 * Where the screens read the issues, their steps and their files:
 * - the phone, once it received them completely by the synchronisation in one request (server
 *   with /issues/sync/): the synchronisation keeps them up to date, the screens ask nothing;
 * - the server otherwise (older server, nothing received yet), the phone when it does not answer.
 */
let readThePhone = false;

export function screensReadThePhone(): boolean {
  return readThePhone;
}

export function setScreensReadThePhone(value: boolean): void {
  readThePhone = value;
}
