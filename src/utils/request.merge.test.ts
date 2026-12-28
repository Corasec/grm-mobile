// The same reading asked again while it is on its way: one request to the server.
jest.mock('../../config', () => ({ __esModule: true, default: { API_AUTH_BASE_URL: 'http://server' } }));
jest.mock('./appVersion', () => ({ appVersion: 'test' }));
jest.mock('./session', () => ({ isAppVersionObsolete: () => false, isSessionRejected: () => false, notifySessionRejected: () => undefined }));
jest.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
jest.mock('expo-constants', () => ({ expoConfig: { extra: { activityLog: false } } }));

import request, { client, readingKey } from './request';

describe('identical readings on their way are merged', () => {
  it('two identical readings at the same time: one request, the same answer for both', async () => {
    let calls = 0;
    let release: () => void = () => undefined;
    client.defaults.adapter = async (options: any) => {
      calls += 1;
      await new Promise<void>((resolve) => (release = resolve));
      return { data: { results: [calls] }, status: 200, statusText: 'OK', headers: {}, config: options };
    };
    const ask = () => request({ url: '/issues/assignee/', method: 'GET', params: new URLSearchParams({ page: '1' }) });
    const first = ask();
    const second = ask();
    await new Promise((r) => setTimeout(r, 0));
    release();
    expect(await first).toEqual(await second);
    expect(calls).toBe(1);

    // Once answered, a new reading goes to the server again
    const third = ask();
    await new Promise((r) => setTimeout(r, 0));
    release();
    await third;
    expect(calls).toBe(2);
  });

  it('changes are never merged, readings with other parameters neither', () => {
    expect(readingKey({ url: '/issues/1/update/', method: 'PATCH' })).toBeNull();
    expect(readingKey({ url: '/issues/1/add-comment', method: 'POST' })).toBeNull();
    expect(readingKey({ url: '/a', method: 'GET', params: new URLSearchParams({ page: '1' }) })).not.toBe(
      readingKey({ url: '/a', method: 'GET', params: new URLSearchParams({ page: '2' }) })
    );
  });
});
