jest.mock('../translations/i18n', () => ({ i18n: { t: (key: string) => key } }));

import { historyAuthor } from './historyAuthor';

describe('historyAuthor', () => {
  it('names the person who made the step', () => {
    expect(historyAuthor({ user: { name: 'CCGP Village 1' } })).toBe('CCGP Village 1');
    expect(historyAuthor({ name: 'CLGP Commune' })).toBe('CLGP Commune');
  });

  it('shows the eMGP system for entries made by the server', () => {
    expect(historyAuthor({ user: null, name: 'Unknown' })).toBe('history_system_author');
    expect(historyAuthor({})).toBe('history_system_author');
  });
});
