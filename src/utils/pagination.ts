/**
 * Fetches every page of a DRF paginated list endpoint.
 *
 * The server uses PageNumberPagination with 20 items per page and ignores a
 * page size sent by the client: reading only the first page silently drops
 * the rest (e.g. 4 of the 24 COSO categories). Follows `next` until the end.
 *
 * `next` is an absolute URL built by the server (its scheme/host may differ
 * behind the proxy), so only its path from `/issues` is kept and resolved
 * against the client's baseURL, as the regions list already does.
 */
export async function fetchAllPages<T>(
  firstUrl: string,
  doRequest: (options: { url: string; method: string }) => Promise<{ data?: any }>,
  maxPages = 100
): Promise<T[]> {
  let results: T[] = [];
  let url: string | null = firstUrl;
  let pages = 0;

  while (url && pages < maxPages) {
    pages += 1;
    const response = await doRequest({ url, method: 'GET' });
    const data = response?.data;
    if (!data || !Array.isArray(data.results)) break;
    results = results.concat(data.results);

    const next: unknown = data.next;
    if (typeof next !== 'string' || !next) break;
    const at = next.indexOf('/issues');
    url = at >= 0 ? next.substring(at) : next;
  }
  return results;
}
