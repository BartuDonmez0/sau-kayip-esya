import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, Text } from 'react-native';

import AdminItemCard from '@/components/AdminItemCard';
import { Button, Header, Notice, Screen, useStyles } from '@/components/ui';
import { confirmAction, notify } from '@/lib/notify';
import { useTheme } from '@/lib/theme';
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
  const { t } = useTheme();
  const [busy, setBusy] = useState(false);

  async function setSuspended(v: boolean) {
    setBusy(true);
    try {
      await api.admin.suspend(userId, v);
      await load();
    } catch (e: any) {
      notify('İşlem yapılamadı', e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Screen header={<Header back eyebrow={u?.email ?? ''} title={u?.full_name ?? 'Kullanıcı'} />}
      refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {u?.phone ? <Text style={st.muted}>Telefon: {u.phone}</Text> : null}
      {u?.suspended ? <Notice tone="warn">Bu hesap askıda: giriş yapamaz.</Notice> : null}
      {u && u.reports ? <Text style={st.muted}>Hakkında {u.reports} açık şikayet var.</Text> : null}
      {u ? (
        <Button title={u.suspended ? 'Askıyı kaldır' : 'Hesabı askıya al'} variant="ghost" color={t.danger} loading={busy}
          onPress={() => u.suspended ? setSuspended(false)
            : confirmAction('Askıya al', `${u.full_name} giriş yapamayacak.`, 'Askıya al', () => setSuspended(true))} />
      ) : null}
      {items.length === 0 && !loading ? <Text style={st.muted}>İlan yok.</Text> : null}
      {items.map((i) => <AdminItemCard key={i.id} item={i} showOwner={false} />)}
    </Screen>
  );
}
