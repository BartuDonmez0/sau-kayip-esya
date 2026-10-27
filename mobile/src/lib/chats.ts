import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { api, ChatSummary } from './api';
import { useLive } from './live';

/** Sohbet listesi: odaktayken yüklenir, canlı kanaldan gelen her olayda yenilenir. */
export function useChats() {
  const [list, setList] = useState<ChatSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setList(await api.chats());
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    load();
  }, [load]));
  useLive(() => {
    load();
  });

  return { list, loading, error, load, unread: list.reduce((n, c) => n + c.unread, 0) };
}
