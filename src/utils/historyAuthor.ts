/**
 * Author shown for a history entry. Entries without author are made by the server itself
 * (automatic assignment, escalation, reminders): they are shown as the eMGP system.
 */
import { i18n } from '../translations/i18n';

export function historyAuthor(entry: any): string {
  const name = entry?.user?.name || entry?.name;
  if (!name || name === 'Unknown') return i18n.t('history_system_author');
  return name;
}
