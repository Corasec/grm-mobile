import {
  canLogInOnThisPhone,
  mustPurgeLocalData,
  isAppVersionObsolete,
  isSessionRejected,
  notifySessionRejected,
  onSessionRejected,
} from './session';

describe('isSessionRejected', () => {
  const withToken = { url: '/issues/', headers: { Authorization: 'Token abc' } };

  it('detects a 401 on an authenticated call', () => {
    expect(isSessionRejected(401, withToken)).toBe(true);
  });

  it('ignores other statuses, calls without token and the login call', () => {
    expect(isSessionRejected(403, withToken)).toBe(false);
    expect(isSessionRejected(500, withToken)).toBe(false);
    expect(isSessionRejected(401, { url: '/issues/', headers: {} })).toBe(false);
    expect(isSessionRejected(401, { url: '/authentication/login/', headers: { Authorization: 'Token abc' } })).toBe(false);
    expect(isSessionRejected(401, undefined)).toBe(false);
  });
});

describe('session rejected listeners', () => {
  it('notifies subscribed listeners until they unsubscribe', () => {
    const listener = jest.fn();
    const unsubscribe = onSessionRejected(listener);

    notifySessionRejected();
    unsubscribe();
    notifySessionRejected();

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ obsolete: false });
  });

  it('tells when the server refuses the app version', () => {
    const listener = jest.fn();
    const unsubscribe = onSessionRejected(listener);

    notifySessionRejected({ obsolete: true });
    unsubscribe();

    expect(listener).toHaveBeenCalledWith({ obsolete: true });
  });
});

describe('isAppVersionObsolete', () => {
  it('recognises the server refusal of an outdated version', () => {
    expect(isAppVersionObsolete({ code: 'app_version_obsolete', detail: '...' })).toBe(true);
    expect(isAppVersionObsolete({ detail: 'Invalid token.' })).toBe(false);
    expect(isAppVersionObsolete(null)).toBe(false);
    expect(isAppVersionObsolete('text')).toBe(false);
  });
});

describe('canLogInOnThisPhone', () => {
  it('lets anyone log in when nothing is waiting to be sent', () => {
    expect(canLogInOnThisPhone('ccgp.a@mgp.bj', 'fc.b@mgp.bj', false)).toBe(true);
    expect(canLogInOnThisPhone(null, 'fc.b@mgp.bj', true)).toBe(true);
  });

  it('keeps unsent data for its owner', () => {
    expect(canLogInOnThisPhone('ccgp.a@mgp.bj', 'fc.b@mgp.bj', true)).toBe(false);
    expect(canLogInOnThisPhone('ccgp.a@mgp.bj', ' CCGP.A@mgp.bj ', true)).toBe(true);
  });
});

describe('mustPurgeLocalData', () => {
  it('erases the data of another account', () => {
    expect(mustPurgeLocalData(12, 'ccgp.a@mgp.bj', 34, 'fc.b@mgp.bj', false)).toBe(true);
  });

  it('keeps the data of the same account, whatever identifier was typed', () => {
    expect(mustPurgeLocalData(12, 'ccgp.a@mgp.bj', 12, 'ccgp_a', false)).toBe(false);
    expect(mustPurgeLocalData('12', null, 12, 'ccgp.a@mgp.bj', false)).toBe(false);
  });

  it('never erases unsent data', () => {
    expect(mustPurgeLocalData(12, 'ccgp.a@mgp.bj', 34, 'fc.b@mgp.bj', true)).toBe(false);
    expect(mustPurgeLocalData(null, null, 34, 'fc.b@mgp.bj', true)).toBe(false);
  });

  it('falls back on the typed identifier, then erases when the owner is unknown', () => {
    expect(mustPurgeLocalData(null, ' CCGP.A@mgp.bj', 12, 'ccgp.a@mgp.bj', false)).toBe(false);
    expect(mustPurgeLocalData(null, 'ccgp.a@mgp.bj', 34, 'fc.b@mgp.bj', false)).toBe(true);
    expect(mustPurgeLocalData(undefined, null, 34, 'fc.b@mgp.bj', false)).toBe(true);
  });
});
