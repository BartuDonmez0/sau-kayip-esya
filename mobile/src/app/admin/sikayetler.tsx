import { router } from 'expo-router';
import { useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';

import { Button, Card, Chips, Eyebrow, Header, Notice, Screen, useStyles } from '@/components/ui';
import { AdminReport, api } from '@/lib/api';
import { fonts, space, ticketNo } from '@/lib/constants';
import { confirmAction, notify } from '@/lib/notify';
import { useTheme } from '@/lib/theme';
import { useLoad } from '@/lib/useLoad';

export const REASON_LABELS: Record<string, string> = {
  fake_claim: 'Eşya onun değil gibi', harassment: 'Kaba / rahatsız edici', spam: 'Spam / dolandırıcılık', other: 'Diğer',
};

const FILTERS = [{ key: 'open', label: 'Açık' }, { key: 'resolved', label: 'Çözülen' }, { key: 'all', label: 'Tümü' }];

/** Yönetici: şikayetleri incele, sohbeti oku, gerekirse kişiyi askıya al. */
export default function AdminReports() {
  const st = useStyles();
  const { t } = useTheme();
  const [filter, setFilter] = useState('open');
  const [busy, setBusy] = useState<number | null>(null);
  const { data, loading, error, load } = useLoad(() => api.admin.reports(), [] as AdminReport[]);
  const shown = data.filter((r) => filter === 'all' || r.status === filter);

  async function run(id: number, fn: () => Promise<unknown>) {
    setBusy(id);
    try {
      await fn();
      await load();
    } catch (e: any) {
      notify('İşlem yapılamadı', e.message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Screen header={<Header title="Şikayetler" gear />} refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Chips value={filter} onChange={setFilter} options={FILTERS} />
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {shown.length === 0 && !loading ? <Text style={st.muted}>Bu filtrede şikayet yok.</Text> : null}
      {shown.map((r) => (
        <Card key={r.id} style={{ gap: 8, borderColor: r.status === 'open' ? t.danger : t.rule }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Eyebrow color={r.status === 'open' ? t.danger : t.soft}>{r.status === 'open' ? 'Açık' : 'Çözüldü'}</Eyebrow>
            <Eyebrow>Eşleşme {ticketNo(r.match_id)}</Eyebrow>
            <Text style={{ marginLeft: 'auto', fontFamily: fonts.body, fontSize: 12, color: t.soft }}>
              {new Date(r.created_at).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
            </Text>
          </View>
          <Text style={[st.title, { fontSize: 16 }]}>{REASON_LABELS[r.reason] ?? r.reason}</Text>
          <Text style={st.body}>
            <Text style={{ fontFamily: fonts.semi }}>{r.reporter_name}</Text> → <Text style={{ fontFamily: fonts.semi, color: t.danger }}>{r.reported_name}</Text>
            {r.reported_suspended ? '  (askıda)' : ''}
          </Text>
          <Text numberOfLines={1} style={st.muted}>{r.match_title}</Text>
          {r.note ? <Text style={[st.body, { fontStyle: 'italic' }]}>“{r.note}”</Text> : null}
          {r.blocked ? <Text style={st.note}>Şikayet eden sohbeti kapattı (engelledi).</Text> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <Button title="Sohbeti oku" variant="ghost" color={t.accent} style={{ flexGrow: 1 }}
              onPress={() => router.push({ pathname: '/admin-match/[id]', params: { id: String(r.match_id) } })} />
            <Button title={r.reported_suspended ? 'Askıyı kaldır' : 'Askıya al'} variant="ghost" color={t.danger} style={{ flexGrow: 1 }}
              disabled={busy === r.id}
              onPress={() => r.reported_suspended
                ? run(r.id, () => api.admin.suspend(r.reported_id, false))
                : confirmAction('Askıya al', `${r.reported_name} giriş yapamayacak.`, 'Askıya al',
                  () => run(r.id, () => api.admin.suspend(r.reported_id, true)))} />
            {r.status === 'open' ? (
              <Button title="Çözüldü" color={t.found} style={{ flexGrow: 1 }} loading={busy === r.id}
                onPress={() => run(r.id, () => api.admin.resolveReport(r.id))} />
            ) : null}
          </View>
        </Card>
      ))}
    </Screen>
  );
}
