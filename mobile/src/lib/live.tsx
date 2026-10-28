import * as Notifications from 'expo-notifications';
import { Href, router } from 'expo-router';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatMessage, wsUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fonts, space } from '@/lib/constants';
import { registerPush, showWebNotification } from '@/lib/push';
import { useTheme } from '@/lib/theme';

/** Sunucudan gelen canlı olaylar (backend/app/realtime.py). */
export type LiveEvent =
  | { type: 'match'; event: string; match_id: number; status: string; title: string; by_me: boolean }
  | { type: 'message'; match_id: number; message: ChatMessage }
  | { type: 'read'; match_id: number; ids: number[] }
  | { type: 'item'; event: 'item.reminder' | 'item.expired'; item_id: number; title: string; match_id?: undefined };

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
  'delivery.proposed': 'Teslim planı önerildi',
  'delivery.confirmed': 'Teslim planı onaylandı',
  'delivery.reschedule_requested': 'Yeni teslim saati önerildi',
  'item.reminder': 'Hâlâ arıyor musun?',
  'item.expired': 'İlan süresi doldu, kapatıldı',
};

type Toast = { title: string; body: string; href: Href };
const chatHref = (id: number): Href => ({ pathname: '/chat/[id]', params: { id: String(id) } });
const itemHref = (id: number): Href => ({ pathname: '/item/[id]', params: { id: String(id) } });

/**
 * Oturum açıkken tek bir WebSocket tutar, kopunca artan aralıkla yeniden bağlanır.
 * Ekranlar `useLive(fn)` ile abone olur; karşı taraftan gelen olaylar üstte kısa bildirim olarak görünür.
 */
export function LiveProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const listeners = useRef(new Set<Listener>());
  const activeChat = useRef<number | null>(null);
  const [toastY] = useState(() => new Animated.Value(-120));

  const showToast = useCallback((t: Toast) => {
    // Sekme arka plandaysa tarayıcı bildirimi de çıkar (izin verildiyse).
    showWebNotification(t.title, t.body, () => router.push(t.href));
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
          showToast({ title: e.message.sender, body: e.message.body, href: chatHref(e.match_id) });
        } else if (e.type === 'match' && !e.by_me && EVENT_TEXT[e.event] && activeChat.current !== e.match_id) {
          showToast({ title: EVENT_TEXT[e.event], body: e.title, href: chatHref(e.match_id) });
        } else if (e.type === 'item') {
          showToast({ title: EVENT_TEXT[e.event], body: e.title, href: itemHref(e.item_id) });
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

  // Derlenmiş uygulama: push token'ını kaydet; bildirime dokununca ilgili ekrana git.
  useEffect(() => {
    if (!user || user.is_admin || Platform.OS === 'web') return;
    registerPush();
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const data = r.notification.request.content.data as { match_id?: number; item_id?: number };
      if (data.match_id) router.push(chatHref(data.match_id));
      else if (data.item_id) router.push(itemHref(data.item_id));
    });
    return () => sub.remove();
  }, [user]);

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
      {toast ? <ToastView y={toastY} title={toast.title} body={toast.body} onPress={() => router.push(toast.href)} /> : null}
    </LiveContext.Provider>
  );
}

function ToastView({ y, title, body, onPress }: { y: Animated.Value; title: string; body: string; onPress: () => void }) {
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
