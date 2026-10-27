import { Tabs } from 'expo-router';
import { Text } from 'react-native';

import { colors } from '@/lib/constants';

const icon = (glyph: string) => () => <Text style={{ fontSize: 20 }}>{glyph}</Text>;

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.primary, headerTintColor: colors.text }}>
      <Tabs.Screen name="index" options={{ title: 'İlanlarım', tabBarIcon: icon('📋') }} />
      <Tabs.Screen name="kaybettim" options={{ title: 'Kaybettim', tabBarIcon: icon('🔍'), tabBarActiveTintColor: colors.lost }} />
      <Tabs.Screen name="buldum" options={{ title: 'Buldum', tabBarIcon: icon('🤲'), tabBarActiveTintColor: colors.found }} />
    </Tabs>
  );
}
