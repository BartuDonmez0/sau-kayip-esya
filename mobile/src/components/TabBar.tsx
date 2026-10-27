import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HomeIcon } from '@/components/icons';
import { fonts } from '@/lib/constants';
import { useTheme } from '@/lib/theme';

export type TabDef = Record<string, { title: string; Icon: typeof HomeIcon }>;

/** Aktif sekme yumuşak bir yüzeyle ayrılır; okunmamış rozetleri metinle de açıklanır. */
export default function TabBar({ state, emitter, navigateToTab, tabs, badges = {} }: BottomTabBarProps & {
  tabs: TabDef; badges?: Record<string, number>;
}) {
  const { t } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: 'row', backgroundColor: t.tabBg, borderTopWidth: 1, borderColor: t.rule,
      minHeight: 72 + Math.max(insets.bottom, 8), paddingTop: 8, paddingBottom: Math.max(insets.bottom, 8), paddingHorizontal: 8 }}>
      {state.routes.map((route, i) => {
        const tab = tabs[route.name];
        if (!tab) return null;
        const active = state.index === i;
        const c = active ? t.accent : t.soft;
        const badge = badges[route.name] ?? 0;
        return (
          <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: active }} accessibilityLabel={`${tab.title}${badge > 0 ? `, ${badge} okunmamış` : ''}`}
            onPress={() => {
              const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
              if (!active && !e.defaultPrevented) navigateToTab(route.key);
            }}
            style={({ pressed }) => ({ flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 16, opacity: pressed ? 0.7 : 1 })}>
            <View style={{ width: 60, height: 32, borderRadius: 16, backgroundColor: active ? t.accentSoft : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              <tab.Icon color={c} />
              {badge ? (
                <View style={{ position: 'absolute', top: -4, right: 0, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 9,
                  backgroundColor: t.lost, borderWidth: 2, borderColor: t.tabBg, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: fonts.bold, fontSize: 10.5, lineHeight: 12, color: t.onSolid }}>{badge > 99 ? '99+' : badge}</Text>
                </View>
              ) : null}
            </View>
            <Text style={{ fontFamily: active ? fonts.bold : fonts.medium, fontSize: 12, color: c }}>{tab.title}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
