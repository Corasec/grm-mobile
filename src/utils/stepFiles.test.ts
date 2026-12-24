import { filesOfStep, isAudioFile, newStepClientId, toIsoMoment } from './stepFiles';

describe('newStepClientId', () => {
  it('builds a version 4 UUID', () => {
    const id = newStepClientId((bytes) => bytes.fill(0xab));
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('gives different identifiers', () => {
    let n = 0;
    const counter = (bytes: Uint8Array) => bytes.map(() => n++ % 256);
    expect(newStepClientId(counter)).not.toEqual(newStepClientId(counter));
  });
});

describe('filesOfStep', () => {
  const files = [
    { id: 'a', step_client_id: 'step-1' },
    { id: 'b', step_id: 42 },
    { id: 'c', step_client_id: 'step-2' },
    { id: 'd', step_client_id: 'step-1', deleted_date: 123 },
    { id: 'e' },
  ];

  it('finds the files by step identifier or by server step id', () => {
    expect(filesOfStep({ id: '42', client_id: 'step-1' }, files).map((f) => f.id)).toEqual(['a', 'b']);
  });

  it('ignores steps and files without identifiers', () => {
    expect(filesOfStep({ id: 'x', client_id: null }, files)).toEqual([]);
    expect(filesOfStep({ client_id: 'step-3' }, files)).toEqual([]);
    expect(filesOfStep({ id: '42' }, undefined)).toEqual([]);
  });
});

describe('isAudioFile', () => {
  it('recognises recordings', () => {
    expect(isAudioFile({ is_audio: true })).toBe(true);
    expect(isAudioFile({ local_url: 'file:///rec/abc.m4a' })).toBe(true);
    expect(isAudioFile({ file: 'https://x/media/p.jpg?sig=1' })).toBe(false);
  });
});

describe('toIsoMoment', () => {
  it('converts epochs and ISO strings', () => {
    expect(toIsoMoment(0)).toBe('1970-01-01T00:00:00.000Z');
    expect(toIsoMoment('2026-12-24T10:00:00Z')).toBe('2026-12-24T10:00:00.000Z');
    expect(toIsoMoment('')).toBeNull();
    expect(toIsoMoment('not a date')).toBeNull();
  });
});
