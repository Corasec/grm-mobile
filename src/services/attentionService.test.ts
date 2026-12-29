import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import request from '../utils/request';
import {
  clearAttention,
  getAttentionState,
  markRemindersRead,
  markSeen,
  refreshAttention,
} from './attentionService';

const mockIssues: any[] = [];
const mockStatuses: any[] = [{ id: '2', _raw: { final_status: true } }];

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({ granted: true, canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setNotificationChannelAsync: jest.fn(async () => null),
  setNotificationHandler: jest.fn(),
  getAllScheduledNotificationsAsync: jest.fn(async () => [
    { identifier: 'emgp-due_today-2026-01-01' },
    { identifier: 'other-app' },
  ]),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: jest.fn(async () => 'id'),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => undefined),
  dismissAllNotificationsAsync: jest.fn(async () => undefined),
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));
jest.mock('../utils/request', () => ({ __esModule: true, default: jest.fn(), client: {} }));
jest.mock('../store/ducks/authentication.duck', () => ({ getSessionData: async () => ({ user_id: 7 }) }));
jest.mock('../translations/i18n', () => ({ i18n: { t: (key: string, opts?: any) => (opts ? `${key}:${opts.count}` : key) } }));
jest.mock('../repositories/local/issues/IssueLocalRepository', () => ({
  IssueLocalRepository: class {
    fromLocalToRemote(record: any) {
      return record;
    }
  },
}));
jest.mock('../utils/storageManager', () => ({
  hasUnsentLocalChanges: jest.fn(async () => false),
  databaseServiceInstance: {
    database: {
      get: (table: string) => ({
        query: () => ({ fetch: async () => (table === 'issue' ? mockIssues : mockStatuses) }),
      }),
    },
  },
}));

const mockedRequest = request as unknown as jest.Mock;
const N = Notifications as any;
/** Notifications shown at once / planned at a date, as { id, title, body } */
const callsOf = (planned: boolean) =>
  N.scheduleNotificationAsync.mock.calls
    .filter((c: any[]) => (c[0].trigger?.type === 'date') === planned)
    .map((c: any[]) => [{ id: c[0].identifier, ...c[0].content }]);
const n = {
  get displayNotification() {
    const calls = callsOf(false);
    return Object.assign(jest.fn(), { mock: { calls } }, { _count: calls.length });
  },
  get createTriggerNotification() {
    return { mock: { calls: callsOf(true) } };
  },
  get cancelTriggerNotification() {
    return N.cancelScheduledNotificationAsync;
  },
  get cancelAllNotifications() {
    return N.cancelAllScheduledNotificationsAsync;
  },
};
const shownCount = () => callsOf(false).length;
const me = { id: 7 };
const inDays = (days: number) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

beforeEach(async () => {
  await AsyncStorage.clear();
  mockIssues.length = 0;
  jest.clearAllMocks();
  mockedRequest.mockReset();
  mockedRequest.mockResolvedValue({ data: { results: [] } });
});

it('does not notify what is already on the phone at the first start, then notifies news once', async () => {
  mockIssues.push({ id: 'old', status: { id: '1' }, assignee: me });
  await refreshAttention();
  expect(shownCount()).toBe(0);
  expect(getAttentionState().attention.newlyReceived).toEqual([]);

  mockIssues.push({ id: 'new', status: { id: '1' }, assignee: me });
  await refreshAttention();
  expect(shownCount()).toBe(1);
  expect(n.displayNotification.mock.calls[0][0]).toMatchObject({ title: 'notif_received_title', body: 'notif_received_body:1' });
  expect(getAttentionState().attention.newlyReceived.map((i: any) => i.id)).toEqual(['new']);

  // Notified once only, still listed until seen
  await refreshAttention();
  expect(shownCount()).toBe(1);
  await markSeen(['r:new:']);
  expect(getAttentionState().attention.newlyReceived).toEqual([]);
});

it('programs the deadline notifications again and leaves those of other apps', async () => {
  mockIssues.push({ id: 'a', status: { id: '1' }, assignee: me, deadline: inDays(10) });
  mockIssues.push({ id: 'b', status: '2', assignee: me, deadline: inDays(10) }); // resolved
  await refreshAttention();

  expect(n.cancelTriggerNotification).toHaveBeenCalledWith('emgp-due_today-2026-01-01');
  expect(n.cancelTriggerNotification).not.toHaveBeenCalledWith('other-app');
  const planned = n.createTriggerNotification.mock.calls.map((c: any[]) => [c[0].id, c[0].body]);
  expect(planned).toContainEqual([`emgp-due_today-${inDays(10)}`, 'notif_due_today_body:1']);
  expect(planned).toHaveLength(2); // the working day before and the deadline day
  // Notifications show counts only, no content of the issue
  expect(JSON.stringify(n.createTriggerNotification.mock.calls)).not.toContain('"a"');
});

it('keeps a reminder read offline as read and tells the server at the next sync', async () => {
  const reminder = { id: 3, message: 'Relance', sent_by: 'X', created_at: '2026-12-24T08:00:00Z', read_at: null };
  await refreshAttention(); // first start
  mockedRequest.mockResolvedValue({ data: { results: [reminder] } });
  await refreshAttention();
  expect(n.displayNotification.mock.calls.map((c: any[]) => c[0].title)).toEqual(['notif_reminder_title']);
  expect(getAttentionState().unreadReminders).toBe(1);

  mockedRequest.mockRejectedValueOnce(new Error('offline')); // the POST fails
  await markRemindersRead([3]);
  expect(getAttentionState().unreadReminders).toBe(0);

  mockedRequest.mockResolvedValue({ data: { results: [reminder] } }); // server still unread
  await refreshAttention();
  expect(getAttentionState().unreadReminders).toBe(0);
  expect(mockedRequest).toHaveBeenCalledWith({ url: '/authentication/reminders/', method: 'POST', data: { ids: [3] } });
});

it('clears everything at logout', async () => {
  mockIssues.push({ id: 'x', status: { id: '1' }, assignee: me });
  await refreshAttention();
  await clearAttention();
  expect(n.cancelAllNotifications).toHaveBeenCalled();
  expect(await AsyncStorage.getItem('attention_seen_keys')).toBeNull();
});

it('asks the reminders to the server only when told it is online, and after an offline run', async () => {
  await refreshAttention(); // first start
  mockedRequest.mockClear();
  await refreshAttention(false); // after a sending only
  expect(mockedRequest).not.toHaveBeenCalled();

  const offline = refreshAttention(false);
  const online = refreshAttention(true); // complete synchronisation meanwhile
  await Promise.all([offline, online]);
  expect(mockedRequest).toHaveBeenCalledTimes(1);
  expect(mockedRequest).toHaveBeenCalledWith({ url: '/authentication/reminders/', method: 'GET' });
});
