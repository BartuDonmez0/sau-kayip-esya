import { useLocalSearchParams } from 'expo-router';
import { RefreshControl, Text } from 'react-native';

import AdminItemCard from '@/components/AdminItemCard';
import { Header, Notice, Screen, useStyles } from '@/components/ui';
import { AdminItem, AdminUser, api } from '@/lib/api';
import { useLoad } from '@/lib/useLoad';

/** Yönetici: bir kullanıcının bilgileri ve tüm ilanları. */
export default function AdminUserDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = Number(id);
  const st = useStyles();
  const { data, loading, error, load } = useLoad(
    () => Promise.all([api.admin.users(), api.admin.userItems(userId)]),
    [[], []] as [AdminUser[], AdminItem[]],
  );
  const [users, items] = data;
  const u = users.find((x) => x.id === userId);
  return (
    <Screen header={<Header back eyebrow={u?.email ?? ''} title={u?.full_name ?? 'Kullanıcı'} />}
      refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {u?.phone ? <Text style={st.muted}>Telefon: {u.phone}</Text> : null}
      {items.length === 0 && !loading ? <Text style={st.muted}>İlan yok.</Text> : null}
      {items.map((i) => <AdminItemCard key={i.id} item={i} showOwner={false} />)}
    </Screen>
  );
}
