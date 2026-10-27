import { Tabs } from 'expo-router';

import { HandIcon, LensIcon, TagIcon } from '@/components/icons';
import { colors, fonts } from '@/lib/constants';

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.ink,
      tabBarInactiveTintColor: '#9A9284',
      tabBarStyle: { backgroundColor: colors.paper, borderTopColor: colors.ink, borderTopWidth: 1.5, height: 68, paddingTop: 6, paddingBottom: 10 },
      tabBarLabelStyle: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 0.6 },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Defterim', tabBarIcon: ({ color }) => <TagIcon color={String(color)} /> }} />
      <Tabs.Screen name="kaybettim" options={{
        title: 'Kaybettim', tabBarActiveTintColor: colors.lost, tabBarIcon: ({ color }) => <LensIcon color={String(color)} />,
      }} />
      <Tabs.Screen name="buldum" options={{
        title: 'Buldum', tabBarActiveTintColor: colors.found, tabBarIcon: ({ color }) => <HandIcon color={String(color)} />,
      }} />
    </Tabs>
  );
}
