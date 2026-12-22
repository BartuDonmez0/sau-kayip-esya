import { router } from 'expo-router';
import { RefreshControl, Text, View } from 'react-native';

import AdminMatchCard from '@/components/AdminMatchCard';
import { Card, Header, Notice, Screen, SectionHead, useStyles } from '@/components/ui';
import { AdminMatch, AdminStats, api } from '@/lib/api';
import { fonts, space, todayStamp } from '@/lib/constants';
import { useTheme } from '@/lib/theme';
import { useLoad } from '@/lib/useLoad';

export default function AdminHome() {
  const st = useStyles();
  const { data, loading, error, load } = useLoad(
    () => Promise.all([api.admin.stats(), api.admin.matches(), api.admin.journeyMetrics()]),
    [null, [], null] as [AdminStats | null, AdminMatch[], Awaited<ReturnType<typeof api.admin.journeyMetrics>> | null],
  );
  const [s, matches, journey] = data;
  const ms = s?.matches ?? {};
  const active = matches.filter((m) => m.message_count > 0)
    .sort((a, b) => (b.last_message_at ?? '').localeCompare(a.last_message_at ?? '')).slice(0, 5);

  return (
    <Screen header={<Header eyebrow={todayStamp()} title="Yönetim paneli" gear />}
      refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {s ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Stat label="Kullanıcı" value={s.users} />
          <Stat label="Açık kayıp" value={s.lost_open} kind="lost" />
          <Stat label="Açık bulunan" value={s.found_open} kind="found" />
          <Stat label="Sohbet açık" value={ms.chatting ?? 0} />
          <Stat label="Teslim onaylı" value={ms.approved ?? 0} />
          <Stat label="Teslim edildi" value={ms.returned ?? 0} kind="found" />
          <Stat label="Aday" value={ms.suggested ?? 0} />
          <Stat label="Kapatılan" value={ms.rejected ?? 0} />
          <Stat label="Mesaj" value={s.messages} />
          <Stat label="Açık şikayet" value={s.reports_open} kind={s.reports_open ? "lost" : undefined} />
        </View>
      ) : null}
      {s ? (
        <Text style={st.note}>
          Skoru %{s.auto_match_percent} ve üstü olan çiftleri sistem otomatik eşleştirir ve sohbeti açar.
          Kullanıcılar skor görmez; skorlar yalnız bu panelde.
        </Text>
      ) : null}

      {journey ? <>
        <SectionHead title="İlan yolculuğu · son 30 gün" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Stat label="Form açıldı" value={journey.started} />
          <Stat label="İlan verildi" value={journey.submitted} />
          <Stat label="Tamamlanmadı" value={journey.unfinished} />
          <Stat label="Ortanca süre (sn)" value={Math.round(journey.median_seconds ?? 0)} />
          <Stat label="Reddedilen eşleşme" value={journey.rejected} />
          <Stat label="Teslimle sonuçlandı" value={journey.returned} kind="found" />
        </View>
        <Text style={st.note}>Tamamlanmayanlar: en az 30 dakikadır gönderilmeyen formlar. Süre yalnız ölçümü ulaşan formları kapsar; veri yoksa 0 gösterilir. Reddedilme, tek başına yanlış eşleşme kanıtı değildir. Form içeriği bu ölçüme alınmaz.</Text>
      </> : null}

      <SectionHead title="Son sohbetler" action="Tüm eşleşmeler" onAction={() => router.push('/admin/eslesmeler')} />
      {active.length === 0 && !loading ? <Text style={st.muted}>Henüz mesajlaşma yok.</Text> : null}
      {active.map((m) => <AdminMatchCard key={m.id} m={m} />)}
    </Screen>
  );
}

function Stat({ label, value, kind }: { label: string; value: number; kind?: 'lost' | 'found' }) {
  const { t } = useTheme();
  const color = kind === 'lost' ? t.lostInk : kind === 'found' ? t.foundInk : t.ink;
  return (
    <Card style={{ flexBasis: '31%', flexGrow: 1, minWidth: 96, gap: 2, paddingVertical: 12 }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 24, color }}>{value}</Text>
      <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 12, color: t.soft }}>{label}</Text>
    </Card>
  );
}
