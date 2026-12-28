import { categoriesForSubType, normalizeParentId } from './issueCategories';
import { onlyChoice } from './issueCategories';

const cats = [
  { id: 1, name: 'Demande d\'information', parent_id: 10 },
  { id: 2, name: 'Pollution', parent_id: 20 },
  { id: 3, name: 'Bruit', parent_id: '20' },
  { id: 4, name: 'Harcèlement', parent_id: 40 },
];

describe('categoriesForSubType', () => {
  it('returns nothing until a subtype is selected', () => {
    expect(categoriesForSubType(cats, null)).toEqual([]);
    expect(categoriesForSubType(cats, undefined)).toEqual([]);
    expect(categoriesForSubType(cats, '')).toEqual([]);
  });

  it('keeps only the categories of the selected subtype (number or string ids)', () => {
    expect(categoriesForSubType(cats, 20).map((c) => c.id)).toEqual([2, 3]);
    expect(categoriesForSubType(cats, '20').map((c) => c.id)).toEqual([2, 3]);
    expect(categoriesForSubType(cats, 10).map((c) => c.id)).toEqual([1]);
  });

  it('returns nothing for a subtype without categories', () => {
    expect(categoriesForSubType(cats, 99)).toEqual([]);
  });

  it('falls back to every category when local data has no subtype link yet', () => {
    const legacy = [{ id: 1, parent_id: null }, { id: 2 }];
    expect(categoriesForSubType(legacy, 20)).toEqual(legacy);
  });

  it('handles missing lists', () => {
    expect(categoriesForSubType(null, 20)).toEqual([]);
    expect(categoriesForSubType(undefined, 20)).toEqual([]);
  });
});

describe('normalizeParentId', () => {
  it('stores ids as strings', () => {
    expect(normalizeParentId(12)).toBe('12');
    expect(normalizeParentId('12')).toBe('12');
    expect(normalizeParentId({ id: 7, name: 'x' })).toBe('7');
  });

  it('keeps missing links empty', () => {
    expect(normalizeParentId(null)).toBeNull();
    expect(normalizeParentId(undefined)).toBeNull();
    expect(normalizeParentId('')).toBeNull();
    expect(normalizeParentId({})).toBeNull();
  });
});

it('gives the only choice of a list, else nothing', () => {
  expect(onlyChoice([{ id: 1 }])).toEqual({ id: 1 });
  expect(onlyChoice([{ id: 1 }, { id: 2 }])).toBeNull();
  expect(onlyChoice([])).toBeNull();
  expect(onlyChoice(undefined)).toBeNull();
});
