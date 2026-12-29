/**
 * Categories ("De quoi s'agit-il ?") belong to an issue subtype on the server
 * (IssueCategory.parent → IssueSubType, sent as `parent_id`). The report form
 * must only offer the categories of the selected subtype: the category decides
 * the committee in charge, the deadline and the confidentiality.
 */

type CategoryLike = { parent_id?: string | number | null };

const hasParent = (c: CategoryLike) =>
  c?.parent_id !== null && c?.parent_id !== undefined && String(c.parent_id) !== '';

/**
 * Categories of the given subtype.
 *
 * - No subtype selected → no category (the user picks the subtype first).
 * - Fallback: if NO category carries a `parent_id` (local data stored by an
 *   older app version, not re-synced yet), every category is returned so the
 *   user is never blocked offline. The next sync fills `parent_id`.
 */
export function categoriesForSubType<T extends CategoryLike>(
  categories: T[] | null | undefined,
  subTypeId: string | number | null | undefined
): T[] {
  const list = Array.isArray(categories) ? categories : [];
  if (subTypeId === null || subTypeId === undefined || String(subTypeId) === '') return [];
  if (!list.some(hasParent)) return list;
  return list.filter((c) => hasParent(c) && String(c.parent_id) === String(subTypeId));
}

/** Server ids are numbers; WatermelonDB string columns drop non-string values. */
export function normalizeParentId(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'object') {
    const id = (value as { id?: unknown }).id;
    return id === null || id === undefined ? null : String(id);
  }
  return String(value);
}

/**
 * The only choice of a list, else null: a subtype, category or subcomponent alone under its parent
 * is chosen by itself (e.g. "Request for information"), and so on down while there is one choice.
 */
export function onlyChoice<T>(items: T[] | null | undefined): T | null {
  return items && items.length === 1 ? items[0] : null;
}
