import { describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useApiQuery } from './useApiQuery.js';

/** A promise we can resolve or reject from the test. */
function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useApiQuery', () => {
  it('is loading first, then returns the data', async () => {
    const { result } = renderHook(() => useApiQuery(() => Promise.resolve(['a']), []));

    expect(result.current.isLoading).toBe(true);
    await waitFor(() => expect(result.current.data).toEqual(['a']));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('returns the error when the request fails', async () => {
    const error = new Error('boom');
    const { result } = renderHook(() => useApiQuery(() => Promise.reject(error), []));

    await waitFor(() => expect(result.current.error).toBe(error));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.data).toBeUndefined();
  });

  it('keeps showing the old data while refetching', async () => {
    let call = 0;
    const second = deferred();
    const queryFn = vi.fn(() => (++call === 1 ? Promise.resolve('old') : second.promise));
    const { result } = renderHook(() => useApiQuery(queryFn, []));
    await waitFor(() => expect(result.current.data).toBe('old'));

    act(() => result.current.refetch());
    expect(result.current.data).toBe('old');
    expect(result.current.isLoading).toBe(false);

    await act(async () => second.resolve('new'));
    expect(result.current.data).toBe('new');
  });

  it('cancels the old request and ignores its answer when deps change', async () => {
    const requests = {};
    const signals = {};
    const queryFn = (id) => (signal) => {
      signals[id] = signal;
      requests[id] = deferred();
      return requests[id].promise;
    };
    const { result, rerender } = renderHook(({ id }) => useApiQuery(queryFn(id), [id]), {
      initialProps: { id: 1 },
    });

    rerender({ id: 2 });
    expect(signals[1].aborted).toBe(true);
    expect(result.current.isLoading).toBe(true);

    // The slow answer for id 1 arrives after id 2 was requested: it must be ignored.
    await act(async () => requests[1].resolve('monitor 1'));
    expect(result.current.data).toBeUndefined();

    await act(async () => requests[2].resolve('monitor 2'));
    expect(result.current.data).toBe('monitor 2');
  });

  it('does not show data from other deps when the new request fails', async () => {
    const { result, rerender } = renderHook(
      ({ filter }) =>
        useApiQuery(
          () =>
            filter === 'all' ? Promise.resolve(['all items']) : Promise.reject(new Error('fail')),
          [filter],
        ),
      { initialProps: { filter: 'all' } },
    );
    await waitFor(() => expect(result.current.data).toEqual(['all items']));

    rerender({ filter: 'open' });
    await waitFor(() => expect(result.current.error?.message).toBe('fail'));
    expect(result.current.data).toBeUndefined();
  });
});
