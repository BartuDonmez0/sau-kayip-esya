import { useLocalSearchParams } from 'expo-router';
import { RefreshControl, Text, View } from 'react-native';

import AdminItemCard from '@/components/AdminItemCard';
import { Card, Eyebrow, Header, Notice, ScoreRing, Screen, SectionHead, useStyles } from '@/components/ui';
import { AdminMatch, AdminMessage, api } from '@/lib/api';
import { fonts, space, STATUS_LABELS, ticketNo } from '@/lib/constants';
import { scoreColor, useTheme } from '@/lib/theme';
import { useLoad } from '@/lib/useLoad';

const PARTS: [string, string][] = [
  ['identifiers', 'Kişisel bilgi (isim, tarih, no)'],
  ['secret', 'Gizli ayrıntılar'],
  ['semantic', 'Açıklama benzerliği'],
  ['category', 'Kategori'],
  ['color', 'Renk'],
  ['location', 'Konum'],
  ['date', 'Tarih'],
];

/** Yönetici: eşleşmenin skoru, bileşenleri, iki ilan ve sohbetin tamamı (salt okunur). */
export default function AdminMatchDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const matchId = Number(id);
  const st = useStyles();
  const { t } = useTheme();
  const { data, loading, error, load } = useLoad(
    () => Promise.all([api.admin.match(matchId), api.admin.messages(matchId)]),
    [null, []] as [AdminMatch | null, AdminMessage[]],
  );
  const [m, messages] = data;
  if (!m) return <Screen header={<Header title="Eşleşme" back />}>{error ? <Notice tone="warn">{error}</Notice> : null}</Screen>;

  return (
    <Screen header={<Header back eyebrow={`Eşleşme ${ticketNo(m.id)} · ${STATUS_LABELS[m.status] ?? m.status}`} title="Eşleşme ayrıntısı" />}
      refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Card style={{ flexDirection: 'row', gap: space.lg, alignItems: 'center' }}>
        <ScoreRing percent={m.percent} size={84} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={st.title}>{m.auto ? 'Otomatik eşleşti' : 'Eşik altında, aday'}</Text>
          <Text style={st.muted}>{m.reasons.join(' · ') || 'Gerekçe yok'}</Text>
          {m.status === 'chatting' ? (
            <Text style={{ fontFamily: fonts.semi, fontSize: 12.5, color: t.ink }}>
              Onay: sahip {m.owner_ok ? '✓' : '…'} · bulan {m.finder_ok ? '✓' : '…'}
            </Text>
          ) : null}
        </View>
      </Card>

      <Card style={{ gap: 10 }}>
        <Eyebrow>Skor bileşenleri</Eyebrow>
        {PARTS.map(([key, label]) => {
          const v = m.parts[key];
          const pct = v == null ? null : Math.round(v * 100);
          return (
            <View key={key} style={{ gap: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 13.5, color: t.ink }}>{label}</Text>
                <Text style={{ fontFamily: fonts.semi, fontSize: 13, color: pct == null ? t.soft : scoreColor(t, pct) }}>
                  {pct == null ? 'bilgi yok' : `%${pct}`}
                </Text>
              </View>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: t.rule }}>
                {pct != null ? <View style={{ width: `${pct}%`, height: 6, borderRadius: 3, backgroundColor: scoreColor(t, pct) }} /> : null}
              </View>
            </View>
          );
        })}
      </Card>

      {m.visual_meta ? <Card style={{ gap: 8 }}>
        <Eyebrow>Görsel karşılaştırma · deneysel</Eyebrow>
        <Text style={st.muted}>{m.parts.visual == null ? 'İki fotoğraf karşılaştırılamadı.' : `Benzerlik: %${Math.round(m.parts.visual * 100)}`}</Text>
        <Text style={st.note}>{m.visual_meta.method.startsWith('fastembed:') ? 'Yerel CLIP görsel modeli' : 'Yerel renk ve kenar karşılaştırması'}. Bu değer toplam skora ve otomatik eşleşmeye katılmaz. Gerçek fotoğraflarla kalibrasyon bekliyor.</Text>
      </Card> : null}

      <AdminItemCard item={m.lost} />
      <AdminItemCard item={m.found} />

      <SectionHead title={`Sohbet (${messages.length})`} />
      {messages.length === 0 ? <Text style={st.muted}>Mesaj yok.</Text> : null}
      {messages.map((x) => {
        const owner = x.sender_role === 'owner';
        return (
          <View key={x.id} style={{ alignItems: owner ? 'flex-start' : 'flex-end' }}>
            <View style={{ maxWidth: '85%', backgroundColor: owner ? t.lostSoft : t.foundSoft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, gap: 2 }}>
              <Text style={{ fontFamily: fonts.semi, fontSize: 12, color: owner ? t.lostInk : t.foundInk }}>
                {x.sender_name} · {owner ? 'sahip' : 'bulan'}
              </Text>
              <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: t.ink }}>{x.body}</Text>
              <Text style={{ fontFamily: fonts.body, fontSize: 10.5, color: t.soft, textAlign: 'right' }}>
                {new Date(x.created_at).toLocaleString('tr-TR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                {x.read ? ' · okundu' : ''}
              </Text>
            </View>
          </View>
        );
      })}
    </Screen>
  );
}
