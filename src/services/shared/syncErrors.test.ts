import { isRefusedByServer, isServerId, refusalMessage, refusedField } from './syncErrors';

describe('syncErrors', () => {
  it('tells server ids from ids made on the phone', () => {
    expect(isServerId('412')).toBe(true);
    expect(isServerId(412)).toBe(true);
    expect(isServerId('k3j4h5g6f7d8s9a0')).toBe(false);
    expect(isServerId('')).toBe(false);
    expect(isServerId(null)).toBe(false);
  });

  it('only a refusal by the server is final', () => {
    expect(isRefusedByServer({ response: { status: 400 } })).toBe(true);
    expect(isRefusedByServer({ response: { status: 403 } })).toBe(true);
    expect(isRefusedByServer({ response: { status: 401 } })).toBe(false);
    expect(isRefusedByServer({ response: { status: 500 } })).toBe(false);
    expect(isRefusedByServer({ message: 'Network Error' })).toBe(false);
  });

  it('gives the explanation of the server', () => {
    expect(
      refusalMessage({ response: { status: 400, data: { message: 'Validation failed', errors: { administrative_region: ['This location cannot be used'] } } } })
    ).toBe('This location cannot be used');
    expect(refusalMessage({ response: { status: 403, data: { detail: 'Closed issue' } } })).toBe('Closed issue');
    expect(refusalMessage({ response: { status: 400, data: { tracking_code: ['Already exists'] } } })).toBe('Already exists');
    expect(refusalMessage({ response: { status: 404 } })).toBe('HTTP 404');
  });

  it('names the field the server complains about', () => {
    expect(refusedField({ response: { status: 400, data: { message: 'Validation failed', errors: { intake_date: ['Ce champ ne peut être nul.'] } } } })).toBe('intake_date');
    expect(refusedField({ response: { status: 403, data: { detail: 'Closed issue' } } })).toBeNull();
    expect(refusedField({ message: 'Network Error' })).toBeNull();
  });
});
