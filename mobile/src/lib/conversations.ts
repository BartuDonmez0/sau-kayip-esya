import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { api, Conversation } from './api';

/** Yazışma listesi; ekran odaktayken birkaç saniyede bir yenilenir. */
export function useConversations(intervalMs = 8000) {
  const [list, setList] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setList(await api.conversations());
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    load();
    const timer = setInterval(load, intervalMs);
    return () => clearInterval(timer);
  }, [load, intervalMs]));

  return { list, loading, error, load, unread: list.reduce((n, c) => n + c.unread, 0) };
}
