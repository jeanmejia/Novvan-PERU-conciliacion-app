import { useEffect, useState } from 'react';
import type { ISODate } from '../types';

type Fetcher<T> = (from: ISODate, to: ISODate, signal?: AbortSignal) => Promise<T[]>;
interface State<T> {
  data: T[];
  loading: boolean;
  error: string | null;
}

/**
 * Loads one week of data. `fetcher` must be a stable (module-level) function.
 * `refresh`: a counter owned by the caller; changing it reloads (e.g. after an upload).
 */
export function useWeekData<T>(fetcher: Fetcher<T>, from: ISODate, to: ISODate, refresh = 0) {
  const [state, setState] = useState<State<T>>({ data: [], loading: true, error: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    fetcher(from, to, ctrl.signal)
      .then((data) => setState({ data, loading: false, error: null }))
      .catch((err) => {
        if (ctrl.signal.aborted) return;
        setState({ data: [], loading: false, error: err instanceof Error ? err.message : 'Error desconocido.' });
      });
    return () => ctrl.abort();
  }, [fetcher, from, to, attempt, refresh]);

  return { ...state, retry: () => setAttempt((n) => n + 1) };
}