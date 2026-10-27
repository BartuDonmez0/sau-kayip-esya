import { Tabs } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChatIcon, HandIcon, HomeIcon, LensIcon, TagIcon } from '@/components/icons';
import { api } from '@/lib/api';
import { colors, fonts } from '@/lib/constants';
import { useLive } from '@/lib/live';

/** Sohbetler sekmesindeki rozet: okunmamış mesaj + cevap bekleyen istek sayısı, canlı güncellenir. */
function useChatBadge() {
  const [count, setCount] = useState(0);
  const load = useCallback(() => {
    api.chats().then((cs) => setCount(cs.reduce((n, c) => n + c.unread + (c.pending_my_answer ? 1 : 0), 0))).catch(() => {});
  }, []);
  useEffect(load, [load]);
  useLive(load);
  return count;
}

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const badge = useChatBadge();
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.ink,
      tabBarInactiveTintColor: '#9A9284',
      tabBarStyle: {
        backgroundColor: colors.paper, borderTopColor: colors.ink, borderTopWidth: 1.5,
        height: 60 + Math.max(insets.bottom, 8), paddingTop: 6, paddingBottom: Math.max(insets.bottom, 8),
      },
      tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: 10, letterSpacing: 0.4 },
      tabBarBadgeStyle: { backgroundColor: colors.found, color: colors.paper, fontFamily: fonts.bold, fontSize: 10 },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Ana Sayfa', tabBarIcon: ({ color }) => <HomeIcon color={String(color)} /> }} />
      <Tabs.Screen name="kaybettim" options={{
        title: 'Kaybettim', tabBarActiveTintColor: colors.lost, tabBarIcon: ({ color }) => <LensIcon color={String(color)} />,
      }} />
      <Tabs.Screen name="buldum" options={{
        title: 'Buldum', tabBarActiveTintColor: colors.found, tabBarIcon: ({ color }) => <HandIcon color={String(color)} />,
      }} />
      <Tabs.Screen name="sohbetler" options={{
        title: 'Sohbetler', tabBarActiveTintColor: colors.found, tabBarBadge: badge || undefined,
        tabBarIcon: ({ color }) => <ChatIcon color={String(color)} />,
      }} />
      <Tabs.Screen name="ilanlarim" options={{ title: 'İlanlarım', tabBarIcon: ({ color }) => <TagIcon color={String(color)} /> }} />
    </Tabs>
  );
}
