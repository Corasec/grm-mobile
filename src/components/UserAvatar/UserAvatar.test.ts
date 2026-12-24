import { colorOf, initialsOf } from './UserAvatar';

it('takes the initials of the user name', () => {
  expect(initialsOf('ccgp.ouake@mgp.bj')).toBe('CO');
  expect(initialsOf('awa')).toBe('AW');
  expect(initialsOf('')).toBe('?');
  expect(initialsOf(undefined)).toBe('?');
});

it('always gives the same colour to a name', () => {
  expect(colorOf('awa')).toBe(colorOf('awa'));
  expect(colorOf(undefined)).toMatch(/^#/);
});
