import { fetchAllPages } from './pagination';

describe('fetchAllPages', () => {
  it('follows next until the last page and keeps the order', async () => {
    const pages: Record<string, any> = {
      '/issues/issue-categories/': {
        results: [{ id: 1 }, { id: 2 }],
        next: 'http://mgp.example/api/issues/issue-categories/?page=2',
      },
      '/issues/issue-categories/?page=2': { results: [{ id: 3 }], next: null },
    };
    const doRequest = jest.fn(async ({ url }) => ({ data: pages[url] }));

    const results = await fetchAllPages('/issues/issue-categories/', doRequest);

    expect(results.map((r: any) => r.id)).toEqual([1, 2, 3]);
    expect(doRequest).toHaveBeenCalledTimes(2);
    expect(doRequest.mock.calls[1][0].url).toBe('/issues/issue-categories/?page=2');
  });

  it('works with a single page', async () => {
    const doRequest = jest.fn(async () => ({ data: { results: [{ id: 1 }], next: null } }));
    expect(await fetchAllPages('/issues/x/', doRequest)).toEqual([{ id: 1 }]);
  });

  it('stops on an unexpected payload', async () => {
    const doRequest = jest.fn(async () => ({ data: { detail: 'oops' } }));
    expect(await fetchAllPages('/issues/x/', doRequest)).toEqual([]);
  });

  it('never loops forever', async () => {
    const doRequest = jest.fn(async () => ({
      data: { results: [{ id: 1 }], next: 'https://h/issues/x/?page=2' },
    }));
    const results = await fetchAllPages('/issues/x/', doRequest, 3);
    expect(results).toHaveLength(3);
    expect(doRequest).toHaveBeenCalledTimes(3);
  });

  it('propagates request errors to the caller', async () => {
    const doRequest = jest.fn(async () => {
      throw new Error('network');
    });
    await expect(fetchAllPages('/issues/x/', doRequest)).rejects.toThrow('network');
  });
});
