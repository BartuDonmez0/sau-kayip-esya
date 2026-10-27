import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HandIcon, HomeIcon, LensIcon, TagIcon } from '@/components/icons';
import { colors, fonts } from '@/lib/constants';

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.ink,
      tabBarInactiveTintColor: '#9A9284',
      tabBarStyle: {
        backgroundColor: colors.paper, borderTopColor: colors.ink, borderTopWidth: 1.5,
        height: 60 + Math.max(insets.bottom, 8), paddingTop: 6, paddingBottom: Math.max(insets.bottom, 8),
      },
      tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.6 },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Ana Sayfa', tabBarIcon: ({ color }) => <HomeIcon color={String(color)} /> }} />
      <Tabs.Screen name="kaybettim" options={{
        title: 'Kaybettim', tabBarActiveTintColor: colors.lost, tabBarIcon: ({ color }) => <LensIcon color={String(color)} />,
      }} />
      <Tabs.Screen name="buldum" options={{
        title: 'Buldum', tabBarActiveTintColor: colors.found, tabBarIcon: ({ color }) => <HandIcon color={String(color)} />,
      }} />
      <Tabs.Screen name="ilanlarim" options={{ title: 'İlanlarım', tabBarIcon: ({ color }) => <TagIcon color={String(color)} /> }} />
    </Tabs>
  );
}
