import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';

import { ChartIcon, FlagIcon, TagIcon, UsersIcon } from '@/components/icons';
import TabBar, { TabDef } from '@/components/TabBar';
import { api } from '@/lib/api';
import { useTheme } from '@/lib/theme';
import { useLoad } from '@/lib/useLoad';

const TABS: TabDef = {
  index: { title: 'Panel', Icon: ChartIcon },
  eslesmeler: { title: 'Eşleşmeler', Icon: TagIcon },
  sikayetler: { title: 'Şikayetler', Icon: FlagIcon },
  kullanicilar: { title: 'Kullanıcılar', Icon: UsersIcon },
};

/** Şikayetler sekmesinde açık şikayet sayısı. */
function AdminTabBar(props: BottomTabBarProps) {
  const { data } = useLoad(() => api.admin.stats().then((s) => s.reports_open), 0, 15_000);
  return <TabBar {...props} tabs={TABS} badges={{ sikayetler: data }} />;
}

/** Yönetici paneli: izleme ve şikayet yönetimi. İlan verme yok. */
export default function AdminLayout() {
  const { t } = useTheme();
  return (
    <Tabs tabBar={(props) => <AdminTabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: t.bg } }}>
      <Tabs.Screen name="index" options={{ title: 'Panel' }} />
      <Tabs.Screen name="eslesmeler" options={{ title: 'Eşleşmeler' }} />
      <Tabs.Screen name="sikayetler" options={{ title: 'Şikayetler' }} />
      <Tabs.Screen name="kullanicilar" options={{ title: 'Kullanıcılar' }} />
    </Tabs>
  );
}
