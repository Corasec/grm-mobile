jest.mock('../../config', () => ({ __esModule: true, default: { API_AUTH_BASE_URL: 'http://server' } }));
jest.mock('./appVersion', () => ({ appVersion: 'test' }));
jest.mock('./session', () => ({ isAppVersionObsolete: () => false, isSessionRejected: () => false, notifySessionRejected: () => undefined }));

import { client, REQUEST_TIMEOUT_MS } from './request';

it('a request without answer ends (no request waits for good)', () => {
  expect(client.defaults.timeout).toBe(REQUEST_TIMEOUT_MS);
  expect(REQUEST_TIMEOUT_MS).toBeGreaterThan(0);
});
