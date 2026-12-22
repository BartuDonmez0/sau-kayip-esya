import { router } from 'expo-router';
import { RefreshControl, Text, View } from 'react-native';

import { Card, Header, Notice, Screen, useStyles } from '@/components/ui';
import { AdminUser, api } from '@/lib/api';
import { fonts, space } from '@/lib/constants';
import { useTheme } from '@/lib/theme';
import { useLoad } from '@/lib/useLoad';

export default function AdminUsers() {
  const st = useStyles();
  const { t } = useTheme();
  const { data, loading, error, load } = useLoad(() => api.admin.users(), [] as AdminUser[]);
  return (
    <Screen header={<Header title="Kullanıcılar" gear />} refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {data.length === 0 && !loading ? <Text style={st.muted}>Kullanıcı yok.</Text> : null}
      {data.map((u) => (
        <Card key={u.id} onPress={() => router.push({ pathname: '/admin-user/[id]', params: { id: String(u.id) } })}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.semi, fontSize: 17, color: t.onAccent }}>{u.full_name.charAt(0).toLocaleUpperCase('tr')}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text numberOfLines={1} style={st.title}>{u.full_name}</Text>
            <Text numberOfLines={1} style={st.muted}>{u.email}</Text>
            {u.suspended || u.reports ? (
              <Text style={{ fontFamily: fonts.semi, fontSize: 12, color: t.danger }}>
                {[u.suspended ? 'Askıda' : null, u.reports ? `${u.reports} şikayet` : null].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
          </View>
          <View style={{ alignItems: 'flex-end', gap: 2 }}>
            <Text style={{ fontFamily: fonts.semi, fontSize: 13, color: t.lostInk }}>{u.lost} kayıp</Text>
            <Text style={{ fontFamily: fonts.semi, fontSize: 13, color: t.foundInk }}>{u.found} bulunan</Text>
          </View>
        </Card>
      ))}
    </Screen>
  );
}
