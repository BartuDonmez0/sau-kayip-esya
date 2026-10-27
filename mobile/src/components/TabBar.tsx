import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HomeIcon } from '@/components/icons';
import { fonts } from '@/lib/constants';
import { useTheme } from '@/lib/theme';

export type TabDef = Record<string, { title: string; Icon: typeof HomeIcon }>;

/** Alt sekmeler: aktif sekmenin üstünde sarı çizgi, isteğe bağlı sayı rozeti. */
export default function TabBar({ state, emitter, navigateToTab, tabs, badges = {} }: BottomTabBarProps & {
  tabs: TabDef; badges?: Record<string, number>;
}) {
  const { t } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: t.tabBg, borderTopWidth: 1, borderColor: t.rule,
      height: 66 + Math.max(insets.bottom, 8), paddingBottom: Math.max(insets.bottom, 8), paddingHorizontal: 6 }}>
      {state.routes.map((route, i) => {
        const tab = tabs[route.name];
        if (!tab) return null;
        const active = state.index === i;
        const c = active ? t.accent : t.soft;
        const badge = badges[route.name] ?? 0;
        return (
          <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: active }}
            onPress={() => {
              const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!active && !e.defaultPrevented) navigateToTab(route.key);
            }}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <View style={{ position: 'absolute', top: -1, left: '30%', right: '30%', height: 2, backgroundColor: active ? t.yellow : 'transparent' }} />
            <View style={{ width: 40, height: 26, alignItems: 'center', justifyContent: 'center' }}>
              <tab.Icon color={c} />
              {badge ? (
                <View style={{ position: 'absolute', top: -5, right: -2, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9,
                  backgroundColor: t.yellow, borderWidth: 2, borderColor: t.tabBg, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: fonts.bold, fontSize: 10.5, lineHeight: 12, color: '#15130F' }}>{badge}</Text>
                </View>
              ) : null}
            </View>
            <Text style={{ fontFamily: fonts.semi, fontSize: 11, color: c }}>{tab.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
