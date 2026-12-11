import { useCallback, useState } from 'react';

/**
 * Keeps one value per store ID in memory so data never bleeds between stores or users.
 * Interim state for screens that are not yet backed by the API; nothing here is persisted.
 */
export function useStoreScoped<T>(storeId: string, seed: (storeId: string) => T) {
  const [byStore, setByStore] = useState<Record<string, T>>({});

  const value = byStore[storeId] ?? seed(storeId);

  const update = useCallback(
    (updater: (previous: T) => T) => {
      setByStore((all) => ({ ...all, [storeId]: updater(all[storeId] ?? seed(storeId)) }));
    },
    [storeId, seed]
  );

  const reset = useCallback(() => setByStore({}), []);

  /** Replaces a specific store's value, e.g. when a fetch for that store finishes. */
  const replaceFor = useCallback((id: string, next: T) => {
    setByStore((all) => ({ ...all, [id]: next }));
  }, []);

  return [value, update, reset, replaceFor] as const;
}
