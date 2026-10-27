import { Tabs } from 'expo-router';

import { ChartIcon, TagIcon, UsersIcon } from '@/components/icons';
import TabBar, { TabDef } from '@/components/TabBar';
import { useTheme } from '@/lib/theme';

const TABS: TabDef = {
  index: { title: 'Panel', Icon: ChartIcon },
  eslesmeler: { title: 'Eşleşmeler', Icon: TagIcon },
  kullanicilar: { title: 'Kullanıcılar', Icon: UsersIcon },
};

/** Yönetici paneli: yalnız izleme. İlan verme yok. */
export default function AdminLayout() {
  const { t } = useTheme();
  return (
    <Tabs tabBar={(props) => <TabBar {...props} tabs={TABS} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: t.bg } }}>
      <Tabs.Screen name="index" options={{ title: 'Panel' }} />
      <Tabs.Screen name="eslesmeler" options={{ title: 'Eşleşmeler' }} />
      <Tabs.Screen name="kullanicilar" options={{ title: 'Kullanıcılar' }} />
    </Tabs>
  );
}
