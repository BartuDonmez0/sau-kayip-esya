import { router } from 'expo-router';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatMessage, wsUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fonts, space } from '@/lib/constants';
import { useTheme } from '@/lib/theme';

/** Sunucudan gelen canlı olaylar (backend/app/realtime.py). */
export type LiveEvent =
  | { type: 'match'; event: string; match_id: number; status: string; title: string; by_me: boolean }
  | { type: 'message'; match_id: number; message: ChatMessage }
  | { type: 'read'; match_id: number; ids: number[] };

type Listener = (e: LiveEvent) => void;

type LiveState = {
  connected: boolean;
  subscribe: (fn: Listener) => () => void;
  /** Açık olan sohbet; o sohbetin mesajları için üstte bildirim gösterilmez. */
  setActiveChat: (matchId: number | null) => void;
};

const LiveContext = createContext<LiveState | null>(null);

const EVENT_TEXT: Record<string, string> = {
  'match.created': 'Eşleşme bulundu, sohbet açıldı',
  'match.confirmed': 'Karşı taraf eşleşmeyi onayladı',
  'chat.rejected': 'Sohbet kapatıldı',
  'match.approved': 'İki taraf da onayladı, iletişim açıldı',
  'match.returned': 'Eşya teslim edildi',
};

/**
 * Oturum açıkken tek bir WebSocket tutar, kopunca artan aralıkla yeniden bağlanır.
 * Ekranlar `useLive(fn)` ile abone olur; karşı taraftan gelen olaylar üstte kısa bildirim olarak görünür.
 */
export function LiveProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [toast, setToast] = useState<{ title: string; body: string; matchId: number } | null>(null);
  const listeners = useRef(new Set<Listener>());
  const activeChat = useRef<number | null>(null);
  const [toastY] = useState(() => new Animated.Value(-120));

  const showToast = useCallback((t: { title: string; body: string; matchId: number }) => {
    setToast(t);
    Animated.sequence([
      Animated.spring(toastY, { toValue: 0, useNativeDriver: true }),
      Animated.delay(3500),
      Animated.timing(toastY, { toValue: -120, duration: 200, useNativeDriver: true }),
    ]).start(() => setToast(null));
  }, [toastY]);

  useEffect(() => {
    if (!user || user.is_admin) return;
    let ws: WebSocket | null = null;
    let closed = false;
    let retry = 0;
    let ping: ReturnType<typeof setInterval> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const open = () => {
      ws = new WebSocket(wsUrl());
      ws.onopen = () => {
        retry = 0;
        setConnected(true);
        ping = setInterval(() => ws?.readyState === 1 && ws.send('ping'), 25_000);
      };
      ws.onmessage = (msg) => {
        let e: LiveEvent;
        try {
          e = JSON.parse(String(msg.data));
        } catch {
          return;
        }
        listeners.current.forEach((fn) => fn(e));
        if (e.type === 'message' && !e.message.mine && activeChat.current !== e.match_id) {
          showToast({ title: e.message.sender, body: e.message.body, matchId: e.match_id });
        } else if (e.type === 'match' && !e.by_me && EVENT_TEXT[e.event] && activeChat.current !== e.match_id) {
          showToast({ title: EVENT_TEXT[e.event], body: e.title, matchId: e.match_id });
        }
      };
      ws.onclose = () => {
        setConnected(false);
        clearInterval(ping);
        if (!closed) timer = setTimeout(open, Math.min(1000 * 2 ** retry++, 15_000));
      };
    };
    open();
    return () => {
      closed = true;
      clearInterval(ping);
      clearTimeout(timer);
      ws?.close();
    };
  }, [user, showToast]);

  const subscribe = useCallback((fn: Listener) => {
    listeners.current.add(fn);
    return () => {
      listeners.current.delete(fn);
    };
  }, []);

  const setActiveChat = useCallback((id: number | null) => {
    activeChat.current = id;
  }, []);

  return (
    <LiveContext.Provider value={{ connected, subscribe, setActiveChat }}>
      {children}
      {toast ? <Toast y={toastY} {...toast} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: String(toast.matchId) } })} /> : null}
    </LiveContext.Provider>
  );
}

function Toast({ y, title, body, onPress }: { y: Animated.Value; title: string; body: string; onPress: () => void }) {
  const insets = useSafeAreaInsets();
  const { t } = useTheme();
  return (
    <Animated.View style={{
      position: 'absolute', left: space.md, right: space.md, top: insets.top + space.sm, transform: [{ translateY: y }],
    }}>
      <Pressable onPress={onPress} style={{
        backgroundColor: t.card, padding: space.md, flexDirection: 'row', gap: space.md, alignItems: 'center',
        borderRadius: 14, borderWidth: 1, borderColor: t.rule,
        shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 6,
      }}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: t.foundSoft, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.found }} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.bold, color: t.ink, fontSize: 14 }}>{title}</Text>
          <Text numberOfLines={1} style={{ fontFamily: fonts.body, color: t.soft, fontSize: 13 }}>{body}</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function useLiveState() {
  const ctx = useContext(LiveContext);
  if (!ctx) throw new Error('useLiveState LiveProvider içinde kullanılmalı');
  return ctx;
}

/** Canlı olaylara abone ol; bileşen kapanınca abonelik düşer. */
export function useLive(fn: Listener) {
  const { subscribe } = useLiveState();
  const ref = useRef(fn);
  useEffect(() => { ref.current = fn; }, [fn]);
  useEffect(() => subscribe((e) => ref.current(e)), [subscribe]);
}
