import { Tabs } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';

import { ChatIcon, HomeIcon, TagIcon } from '@/components/icons';
import TabBar, { TabDef } from '@/components/TabBar';
import { useChats } from '@/lib/chats';
import { useTheme } from '@/lib/theme';

const TABS: TabDef = {
  index: { title: 'Anasayfa', Icon: HomeIcon },
  ilanlarim: { title: 'İlanlarım', Icon: TagIcon },
  sohbet: { title: 'Sohbet', Icon: ChatIcon },
};

/** Sohbet sekmesinde okunmamış mesaj sayısı (Ayarlar'dan kapatılabilir). */
function UserTabBar(props: BottomTabBarProps) {
  const { notify } = useTheme();
  const { unread } = useChats();
  return <TabBar {...props} tabs={TABS} badges={{ sohbet: notify ? unread : 0 }} />;
}

export default function TabsLayout() {
  const { t } = useTheme();
  return (
    <Tabs tabBar={(props) => <UserTabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: t.bg } }}>
      <Tabs.Screen name="index" options={{ title: 'Anasayfa' }} />
      <Tabs.Screen name="ilanlarim" options={{ title: 'İlanlarım' }} />
      <Tabs.Screen name="sohbet" options={{ title: 'Sohbet' }} />
    </Tabs>
  );
}
