jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///doc/',
  readAsStringAsync: jest.fn(async () => { throw new Error('none'); }),
  writeAsStringAsync: jest.fn(async () => undefined),
  deleteAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-constants', () => ({ expoConfig: { extra: { activityLog: true } } }));

import {
  activityLogAsText,
  cleanUrl,
  formatEntry,
  phoneTime,
  phoneTimeZone,
  getActivityEntries,
  isActivityLogEnabled,
  logActivity,
  MAX_ENTRIES,
  resetActivityLogForTests,
  setActivityLogEnabledForTests,
} from './activityLog';

beforeEach(() => {
  resetActivityLogForTests();
  setActivityLogEnabledForTests(null);
});

describe('activity log', () => {
  it('is on when the build says so', () => {
    expect(isActivityLogEnabled()).toBe(true);
  });

  it('keeps nothing when off (published version)', () => {
    setActivityLogEnabledForTests(false);
    logActivity('http', 'GET /issues/assignee/ 200');
    expect(getActivityEntries()).toHaveLength(0);
  });

  it('never keeps secrets nor personal data', () => {
    logActivity('data', 'x', {
      token: 'abc', Authorization: 'Token abc', password: 'p', contact_information: '97000000',
      name: 'Awa', comment: 'texte', citizen: { name: 'Awa' }, table: 'issue', status: 200,
    });
    expect(getActivityEntries()[0].d).toEqual({ table: 'issue', status: 200 });
  });

  it('keeps the latest lines only', () => {
    for (let i = 0; i < MAX_ENTRIES + 5; i += 1) logActivity('app', `line ${i}`);
    const entries = getActivityEntries();
    expect(entries).toHaveLength(MAX_ENTRIES);
    expect(entries[0].m).toBe('line 5');
  });

  it('addresses without server nor searched code', () => {
    expect(cleanUrl('https://grm.example/issues/248/update/')).toBe('/issues/248/update/');
    expect(cleanUrl('/issues/reporter/', new URLSearchParams({ code: 'A24-956', updated_date: '2026-12-28' })))
      .toBe('/issues/reporter/?code=…&updated_date=2026-12-28');
  });

  it('exported like a server log', () => {
    logActivity('http', 'GET /issues/assignee/ 200', { duration_ms: 120 });
    const line = formatEntry(getActivityEntries()[0]);
    expect(line).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{3} \[http\] GET \/issues\/assignee\/ 200 duration_ms=120$/);
    expect(activityLogAsText({ app: 'v2.1.0' }).split('\n')[0]).toBe('# app: v2.1.0');
  });

  it('at the time of the phone, not in UTC', () => {
    const iso = '2026-12-28T17:04:19.680Z';
    const date = new Date(iso);
    const expected = `${date.getHours()}`.padStart(2, '0') + ':04:19.680';
    expect(phoneTime(iso)).toContain(expected);
    expect(phoneTime('not a date')).toBe('not a date');
    // Benin: one hour ahead of UTC
    expect(phoneTimeZone({ getTimezoneOffset: () => -60 } as any)).toBe('UTC+01:00');
    expect(phoneTimeZone({ getTimezoneOffset: () => 150 } as any)).toBe('UTC-02:30');
  });
});
