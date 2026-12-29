// Each request is logged with its answer, or why there was none.
jest.mock('../../config', () => ({ __esModule: true, default: { API_AUTH_BASE_URL: 'http://server' } }));
jest.mock('./appVersion', () => ({ appVersion: 'test' }));
jest.mock('./session', () => ({ isAppVersionObsolete: () => false, isSessionRejected: () => false, notifySessionRejected: () => undefined }));
jest.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
jest.mock('expo-constants', () => ({ expoConfig: { extra: { activityLog: true } } }));

import request, { client } from './request';
import { getActivityEntries, resetActivityLogForTests } from './activityLog';

function answer(fn: (options: any) => any) {
  client.defaults.adapter = async (options: any) => fn(options);
}

beforeEach(() => resetActivityLogForTests());

describe('requests in the activity log', () => {
  it('answer: method, address, status, duration, size', async () => {
    answer((options) => ({ data: { results: [1] }, status: 200, statusText: 'OK', headers: {}, config: options }));
    await request({ url: '/issues/assignee/', method: 'GET', params: new URLSearchParams({ page: '1' }) });
    const entry = getActivityEntries()[0];
    expect(entry.m).toBe('GET /issues/assignee/?page=1 200');
    expect(entry.d).toEqual(expect.objectContaining({ size: expect.any(Number), duration_ms: expect.any(Number) }));
  });

  it('refusal: status and field names, never their values', async () => {
    answer((options) => {
      const error: any = new Error('Request failed');
      error.config = options;
      error.response = { status: 400, data: { errors: { status: ['Étape non permise'] } } };
      throw error;
    });
    await expect(request({ url: '/issues/248/update/', method: 'PATCH', data: '{}' })).rejects.toBeTruthy();
    const entry = getActivityEntries()[0];
    expect(entry.m).toBe('PATCH /issues/248/update/ 400');
    expect(entry.d?.fields).toBe('status');
  });

  it('no answer: timeout or network', async () => {
    answer((options) => {
      const error: any = new Error('timeout of 30000ms exceeded');
      error.config = options;
      error.code = 'ECONNABORTED';
      error.request = {};
      throw error;
    });
    await expect(request({ url: '/issues/reporter/', method: 'GET' })).rejects.toBeTruthy();
    answer((options) => {
      const error: any = new Error('Network Error');
      error.config = options;
      error.request = {};
      throw error;
    });
    await expect(request({ url: '/issues/reporter/', method: 'GET' })).rejects.toBeTruthy();
    expect(getActivityEntries().map((entry) => entry.m)).toEqual([
      'GET /issues/reporter/ TIMEOUT',
      'GET /issues/reporter/ NO ANSWER',
    ]);
  });

  it('asks the server every time, never the HTTP cache of the phone', async () => {
    let sent: any = null;
    answer((options) => {
      sent = options;
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config: options };
    });
    await request({ url: '/issues/assignee/', method: 'GET' });
    const headers = typeof sent.headers?.toJSON === 'function' ? sent.headers.toJSON() : sent.headers;
    expect(headers['Cache-Control']).toBe('no-cache');
    expect(headers['Pragma']).toBe('no-cache');
  });

  it('sends the Android version and the phone model', async () => {
    const { Platform } = require('react-native');
    Platform.OS = 'android';
    Object.defineProperty(Platform, 'Version', { configurable: true, get: () => 35 });
    Object.defineProperty(Platform, 'constants', { configurable: true, get: () => ({ Brand: 'samsung', Model: 'SM-A055F' }) });
    let sent: any = null;
    answer((options) => {
      sent = options.headers;
      return { data: {}, status: 200, statusText: 'OK', headers: {}, config: options };
    });
    await request({ url: '/issues/sync/', method: 'GET' });
    expect(sent['Device-Os']).toBe('android 35');
    expect(sent['Device-Model']).toBe('samsung SM-A055F');
  });
});
