/**
 * "To handle" list and phone notifications, computed on the phone (see utils/attention):
 * - after each synchronisation and when the app starts, the issues of the local database are
 *   read again, the "deadline approaching" notifications are programmed in advance (shown at 8:00
 *   even if the app is closed and offline) and the news (issues received, reported issues closed,
 *   reminders) are notified once;
 * - the reminders sent from "Committee follow-up" are fetched from the server when online and
 *   kept for offline display.
 * Notifications only give counts, never the content of an issue or of a reminder.
 * No third-party service: local notifications only (no Firebase, expo-notifications without push).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { TABLE_NAMES } from '../migrations/tableName';
import { IssueLocalRepository } from '../repositories/local/issues/IssueLocalRepository';
import { getSessionData } from '../store/ducks/authentication.duck';
import { i18n } from '../translations/i18n';
import {
  Attention,
  closedKey,
  computeAttention,
  currentKeys,
  planDeadlineNotifications,
  planUnsentNotification,
  PlannedNotification,
  receivedKey,
} from '../utils/attention';
import request from '../utils/request';
import { databaseServiceInstance, hasUnsentLocalChanges } from '../utils/storageManager';

export type Reminder = { id: number; message: string; sent_by: string; created_at: string; read_at: string | null };

export type AttentionState = {
  attention: Attention<any>;
  reminders: Reminder[];
  unreadReminders: number;
  hasUnsentData: boolean;
};

export const ATTENTION_STORAGE_KEYS = {
  seen: 'attention_seen_keys',
  notified: 'attention_notified_keys',
  reminders: 'mobile_reminders',
  unsentSince: 'unsent_data_since',
};
const CHANNEL_ID = 'emgp-reminders';
const PLANNED_PREFIX = 'emgp-';
const MAX_KEYS = 1000;

const EMPTY: AttentionState = {
  attention: { dueToday: [], dueNextWorkingDay: [], newlyReceived: [], reportedClosed: [] },
  reminders: [],
  unreadReminders: 0,
  hasUnsentData: false,
};

let state: AttentionState = EMPTY;
const listeners = new Set<(s: AttentionState) => void>();
let running: Promise<void> | null = null;
let runningOnline = false;

export function getAttentionState(): AttentionState {
  return state;
}

export function subscribeAttention(listener: (s: AttentionState) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function publish(next: AttentionState) {
  state = next;
  listeners.forEach((l) => l(next));
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const writeJson = (key: string, value: unknown) => AsyncStorage.setItem(key, JSON.stringify(value));
const keep = (keys: string[]) => Array.from(new Set(keys)).slice(-MAX_KEYS);

async function localIssues(): Promise<any[]> {
  const database = databaseServiceInstance.database;
  if (!database) return [];
  const repository = new IssueLocalRepository();
  const records = await database.get(TABLE_NAMES.issue).query().fetch();
  return records.map((record: any) => repository.fromLocalToRemote(record));
}

async function localStatuses(): Promise<any[]> {
  const database = databaseServiceInstance.database;
  if (!database) return [];
  const records = await database.get(TABLE_NAMES.issueStatus).query().fetch();
  return records.map((record: any) => ({ ...record._raw, id: record.id }));
}

/** Reminders from the server when online, else the ones kept from the last time. */
async function loadReminders(online: boolean): Promise<Reminder[]> {
  const stored = await readJson<Reminder[]>(ATTENTION_STORAGE_KEYS.reminders, []);
  if (online) {
    try {
      const response = await request({ url: '/authentication/reminders/', method: 'GET' });
      const readHere = new Map(stored.filter((r) => r.read_at).map((r) => [r.id, r.read_at]));
      // Read on the phone while offline: keep it read and tell the server again
      const reminders = ((response?.data?.results ?? []) as Reminder[]).map((r) =>
        !r.read_at && readHere.has(r.id) ? { ...r, read_at: readHere.get(r.id)! } : r
      );
      const pending = reminders.filter((r) => readHere.has(r.id)).map((r) => r.id);
      const serverUnread = new Set(((response?.data?.results ?? []) as Reminder[]).filter((r) => !r.read_at).map((r) => r.id));
      const resend = pending.filter((id) => serverUnread.has(id));
      if (resend.length) {
        request({ url: '/authentication/reminders/', method: 'POST', data: { ids: resend } }).catch(() => undefined);
      }
      await writeJson(ATTENTION_STORAGE_KEYS.reminders, reminders);
      return reminders;
    } catch {
      // Offline or old server: keep the stored ones
    }
  }
  return stored;
}

async function ensureChannel(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  const settings = current.granted || !current.canAskAgain ? current : await Notifications.requestPermissionsAsync();
  if (!settings.granted) return false;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: i18n.t('notification_channel_name'),
    importance: Notifications.AndroidImportance.HIGH,
    lightColor: '#24c38b',
  });
  return true;
}

/** Shown also when the app is open (as before): the "To handle" count changes on screen too. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

function plannedText(planned: PlannedNotification): { title: string; body: string } {
  if (planned.kind === 'unsent') {
    return { title: i18n.t('notif_unsent_title'), body: i18n.t('notif_unsent_body') };
  }
  const key = planned.kind === 'due_today' ? 'notif_due_today' : 'notif_due_tomorrow';
  return { title: i18n.t(`${key}_title`), body: i18n.t(`${key}_body`, { count: planned.count }) };
}

async function programNotifications(planned: PlannedNotification[]) {
  const existing = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    existing
      .map((request) => request.identifier)
      .filter((id) => id.startsWith(PLANNED_PREFIX))
      .map((id) => Notifications.cancelScheduledNotificationAsync(id))
  );
  for (const item of planned) {
    await Notifications.scheduleNotificationAsync({
      identifier: item.id,
      content: { ...plannedText(item), data: { screen: 'Attention' }, color: '#24c38b' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.at, channelId: CHANNEL_ID },
    });
  }
}

async function notifyNow(id: string, title: string, body: string) {
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title, body, data: { screen: 'Attention' }, color: '#24c38b' },
    // Shown at once, on the eMGP channel
    trigger: { channelId: CHANNEL_ID },
  });
}

async function doRefresh(online: boolean) {
  const session = await getSessionData();
  const userId = session?.user_id;
  if (userId == null || !databaseServiceInstance.database) return;

  const [issues, statuses, reminders, hasUnsentData] = await Promise.all([
    localIssues(),
    localStatuses(),
    loadReminders(online),
    hasUnsentLocalChanges().catch(() => false),
  ]);

  let seenKeys = await readJson<string[] | null>(ATTENTION_STORAGE_KEYS.seen, null);
  let notified = await readJson<string[]>(ATTENTION_STORAGE_KEYS.notified, []);
  if (seenKeys === null) {
    // First start (or after a purge): what is already on the phone is not "new"
    seenKeys = currentKeys(computeAttention({ issues, userId, statuses }));
    notified = [...seenKeys, ...reminders.map((r) => `m:${r.id}`)];
    await writeJson(ATTENTION_STORAGE_KEYS.seen, seenKeys);
    await writeJson(ATTENTION_STORAGE_KEYS.notified, notified);
  }

  const attention = computeAttention({ issues, userId, statuses, seenKeys });
  const unread = reminders.filter((r) => !r.read_at);
  publish({ attention, reminders, unreadReminders: unread.length, hasUnsentData });

  // Unsent data: remember since when, to remind two days later
  let unsentSince = await readJson<number | null>(ATTENTION_STORAGE_KEYS.unsentSince, null);
  if (hasUnsentData && !unsentSince) {
    unsentSince = Date.now();
    await writeJson(ATTENTION_STORAGE_KEYS.unsentSince, unsentSince);
  } else if (!hasUnsentData && unsentSince) {
    unsentSince = null;
    await AsyncStorage.removeItem(ATTENTION_STORAGE_KEYS.unsentSince);
  }

  try {
    if (!(await ensureChannel())) return;
    const planned = planDeadlineNotifications({ issues, userId, statuses });
    const unsent = unsentSince ? planUnsentNotification(unsentSince) : null;
    await programNotifications(unsent ? [...planned, unsent] : planned);

    const notifiedSet = new Set(notified);
    const received = attention.newlyReceived.filter((i) => !notifiedSet.has(receivedKey(i)));
    const closed = attention.reportedClosed.filter((i) => !notifiedSet.has(closedKey(i)));
    const newReminders = unread.filter((r) => !notifiedSet.has(`m:${r.id}`));
    if (received.length) {
      await notifyNow('emgp-now-received', i18n.t('notif_received_title'), i18n.t('notif_received_body', { count: received.length }));
    }
    if (closed.length) {
      await notifyNow('emgp-now-closed', i18n.t('notif_closed_title'), i18n.t('notif_closed_body', { count: closed.length }));
    }
    if (newReminders.length) {
      await notifyNow('emgp-now-reminder', i18n.t('notif_reminder_title'), i18n.t('notif_reminder_body', { count: newReminders.length }));
    }
    const done = [...received.map(receivedKey), ...closed.map(closedKey), ...newReminders.map((r) => `m:${r.id}`)];
    if (done.length) await writeJson(ATTENTION_STORAGE_KEYS.notified, keep([...notified, ...done]));
  } catch (error) {
    console.log('Notifications not available', error);
  }
}

/**
 * Recompute the "to handle" list and the notifications (one run at a time). online: the reminders
 * are asked to the server too (else the ones kept on the phone).
 */
export function refreshAttention(online = true): Promise<void> {
  if (running) {
    // An online run asked while an offline one runs: done right after it
    if (online && !runningOnline) return running.then(() => refreshAttention(true));
    return running;
  }
  runningOnline = online;
  running = doRefresh(online)
    .catch((error) => console.log('refreshAttention', error))
    .finally(() => {
      running = null;
    });
  return running;
}

/** The account looked at these items: they leave the "new" lists. */
export async function markSeen(keys: string[]) {
  const seen = await readJson<string[]>(ATTENTION_STORAGE_KEYS.seen, []);
  await writeJson(ATTENTION_STORAGE_KEYS.seen, keep([...seen, ...keys]));
  await refreshAttention(false);
}

/** Mark reminders read, on the phone at once and on the server when online. */
export async function markRemindersRead(ids: number[]) {
  if (!ids.length) return;
  const now = new Date().toISOString();
  const reminders = (await readJson<Reminder[]>(ATTENTION_STORAGE_KEYS.reminders, [])).map((r) =>
    ids.includes(r.id) && !r.read_at ? { ...r, read_at: now } : r
  );
  await writeJson(ATTENTION_STORAGE_KEYS.reminders, reminders);
  request({ url: '/authentication/reminders/', method: 'POST', data: { ids } }).catch(() => undefined);
  await refreshAttention(false);
}

/** Logout or change of account: nothing of the previous account stays planned or listed. */
export async function clearAttention() {
  await AsyncStorage.multiRemove(Object.values(ATTENTION_STORAGE_KEYS));
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    await Notifications.dismissAllNotificationsAsync();
  } catch {
    // Notifications not available
  }
  publish(EMPTY);
}
