import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Load data now and refresh it every `intervalMs` while the tab is visible.
 * `intervalMs` may be a function of the latest data (e.g. poll faster while LIVE).
 * Keeps showing the last good data if a refresh fails.
 */
export default function usePolling(loader, intervalMs, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const loaderRef = useRef(loader);
  const intervalRef = useRef(intervalMs);
  loaderRef.current = loader;
  intervalRef.current = intervalMs;

  const load = useCallback(async () => {
    try {
      const result = await loaderRef.current();
      setData(result);
      setError(null);
      return result;
    } catch (err) {
      setError(err);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let timer;
    let cancelled = false;
    setLoading(true);
    setData(null);

    const schedule = (latest) => {
      if (cancelled) return;
      const ms = typeof intervalRef.current === 'function' ? intervalRef.current(latest) : intervalRef.current;
      timer = setTimeout(async () => {
        if (document.hidden) return schedule(latest);
        schedule((await load()) ?? latest);
      }, ms);
    };

    load().then(schedule);
    const onVisible = () => !document.hidden && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { data, error, loading, reload: load };
}
