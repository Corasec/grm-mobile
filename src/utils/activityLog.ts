/**
 * Activity log of the app (test versions): what the app did, which server address it called,
 * what answered and what did not, the synchronisations, the network state given by the phone,
 * the errors. Shown in Profile > "Journal de l'appli" and exported as a file to share.
 *
 * Never logged: the session token, the content of the issues, names, contacts, passwords
 * (only method, address, status, duration and size of each request).
 *
 * On when app.json `extra.activityLog` is true (test builds); off in the published version.
 */
import Constants from 'expo-constants';
import { documentDirectory, readAsStringAsync, writeAsStringAsync, deleteAsync } from 'expo-file-system/legacy';

export type ActivityCategory = 'http' | 'sync' | 'net' | 'data' | 'action' | 'app' | 'error';

export type ActivityEntry = {
  /** ISO time on the phone */
  t: string;
  c: ActivityCategory;
  m: string;
  d?: Record<string, any>;
};

export const MAX_ENTRIES = 2000;
const SAVE_DELAY_MS = 3000;
const FILE_NAME = 'activity-log.json';

/** Keys never kept in the details, whatever their place. */
const SECRET_ANYWHERE = /token|password|authorization|secret/i;
const SECRET_KEYS = /^(name|title|phone|email|contact|contact_information|comment|description|citizen|reason|text|message_body)$/i;

let enabledOverride: boolean | null = null;
let entries: ActivityEntry[] = [];
let loaded = false;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

export function isActivityLogEnabled(): boolean {
  if (enabledOverride !== null) return enabledOverride;
  const extra: any = (Constants as any)?.expoConfig?.extra ?? (Constants as any)?.manifest?.extra ?? {};
  return extra.activityLog === true;
}

/** Tests only. */
export function setActivityLogEnabledForTests(value: boolean | null) {
  enabledOverride = value;
}

function clean(details?: Record<string, any>): Record<string, any> | undefined {
  if (!details) return undefined;
  const out: Record<string, any> = {};
  Object.keys(details).forEach((key) => {
    const value = details[key];
    if (value === undefined) return;
    if (SECRET_ANYWHERE.test(key) || SECRET_KEYS.test(key)) return;
    if (value !== null && typeof value === 'object') {
      out[key] = Array.isArray(value) ? `[${value.length}]` : '{…}';
      return;
    }
    out[key] = typeof value === 'string' && value.length > 300 ? `${value.slice(0, 300)}…` : value;
  });
  return out;
}

/** Address of a request without its server part and without values that could be personal. */
export function cleanUrl(url?: string | null, params?: any): string {
  if (!url) return '';
  let path = String(url).replace(/^https?:\/\/[^/]+/i, '');
  const query: string[] = [];
  const add = (key: string, value: any) => {
    query.push(`${key}=${key === 'code' || key === 'search' ? '…' : value}`);
  };
  if (params) {
    if (typeof params.forEach === 'function' && !(params instanceof Array)) {
      params.forEach((value: any, key: string) => add(key, value));
    } else if (typeof params === 'object') {
      Object.keys(params).forEach((key) => add(key, params[key]));
    }
  }
  if (query.length) path += (path.includes('?') ? '&' : '?') + query.join('&');
  return path;
}

function filePath() {
  return documentDirectory ? `${documentDirectory}${FILE_NAME}` : null;
}

function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(async () => {
    saveTimer = null;
    const path = filePath();
    if (!path) return;
    try {
      await writeAsStringAsync(path, JSON.stringify(entries));
    } catch (error) {
      // Never a reason to disturb the app
    }
  }, SAVE_DELAY_MS);
}

/** Reads what was logged before the app was closed (once, at start). */
export async function loadActivityLog(): Promise<void> {
  if (loaded || !isActivityLogEnabled()) return;
  loaded = true;
  const path = filePath();
  if (!path) return;
  try {
    const previous = JSON.parse(await readAsStringAsync(path));
    if (Array.isArray(previous)) entries = [...previous, ...entries].slice(-MAX_ENTRIES);
  } catch (error) {
    // No previous log
  }
}

export function logActivity(category: ActivityCategory, message: string, details?: Record<string, any>) {
  if (!isActivityLogEnabled()) return;
  entries.push({ t: new Date().toISOString(), c: category, m: message, d: clean(details) });
  if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
  scheduleSave();
  listeners.forEach((listener) => {
    try {
      listener();
    } catch (error) {
      // ignore
    }
  });
}

export function getActivityEntries(): ActivityEntry[] {
  return entries.slice();
}

export function onActivity(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function clearActivityLog(): Promise<void> {
  entries = [];
  const path = filePath();
  if (path) {
    try {
      await deleteAsync(path, { idempotent: true });
    } catch (error) {
      // ignore
    }
  }
  listeners.forEach((listener) => listener());
}

const pad = (value: number, size = 2) => String(value).padStart(size, '0');

/** Time of the phone (the entries are kept in UTC): "2026-12-28 08:42:01.123". */
export function phoneTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`
  );
}

/** Offset of the phone time to UTC, for the header of the export: "UTC+01:00". */
export function phoneTimeZone(at: Date = new Date()): string {
  const minutes = -at.getTimezoneOffset();
  const sign = minutes >= 0 ? '+' : '-';
  return `UTC${sign}${pad(Math.floor(Math.abs(minutes) / 60))}:${pad(Math.abs(minutes) % 60)}`;
}

/**
 * One line per entry, like a server log, at the time of the phone (the one on its screen):
 * "2026-12-28 08:42:01.123 [http] GET /issues/… 200 …". The dates sent to the server inside the
 * entries (since=…Z) stay in UTC.
 */
export function formatEntry(entry: ActivityEntry): string {
  const time = phoneTime(entry.t);
  const details = entry.d
    ? ' ' + Object.keys(entry.d).map((key) => `${key}=${entry.d![key]}`).join(' ')
    : '';
  return `${time} [${entry.c}] ${entry.m}${details}`;
}

export function activityLogAsText(header: Record<string, any> = {}): string {
  const lines = Object.keys(header).map((key) => `# ${key}: ${header[key]}`);
  return [...lines, ...entries.map(formatEntry)].join('\n') + '\n';
}

export function activityLogAsJson(header: Record<string, any> = {}): string {
  return JSON.stringify({ ...header, entries }, null, 1);
}

/** Tests only. */
export function resetActivityLogForTests() {
  entries = [];
  loaded = false;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  listeners.clear();
}
