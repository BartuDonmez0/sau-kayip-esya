import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

/** Ekran odaktayken veriyi yükler ve `intervalMs` aralıkla tazeler (yönetici paneli canlı kanala bağlı değil). */
export function useLoad<T>(fetcher: () => Promise<T>, initial: T, intervalMs = 10_000) {
  const [data, setData] = useState<T>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fetcher());
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useFocusEffect(useCallback(() => {
    load();
    const timer = setInterval(load, intervalMs);
    return () => clearInterval(timer);
  }, [load, intervalMs]));

  return { data, loading, error, load };
}
