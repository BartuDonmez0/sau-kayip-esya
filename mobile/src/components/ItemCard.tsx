import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Card, ScoreRing, useStyles } from '@/components/ui';
import { Item } from '@/lib/api';
import { CATEGORIES, fonts, formatDate, STATUS_LABELS, ticketNo } from '@/lib/constants';
import { useTheme } from '@/lib/theme';

/** Listelerde bir ilan: renkli nokta + tür, başlık, künye; eşleşme varsa yüzde halkası. */
export default function ItemCard({ item }: { item: Item }) {
  const { t } = useTheme();
  const st = useStyles();
  const lost = item.kind === 'lost';
  const returned = item.status === 'returned';
  // Backend %70 altındaki önerileri saymaz; burada gelen her eşleşme gösterilebilir.
  const percent = item.best_score !== null ? Math.round(item.best_score * 100) : null;
  const cta = returned ? 'Tamamlandı'
    : item.match_count ? `${item.match_count} eşleşme  →`
    : lost ? 'Aranıyor…' : 'Sahibi aranıyor…';
  return (
    <Card onPress={() => router.push({ pathname: '/item/[id]', params: { id: String(item.id) } })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: lost ? t.lost : t.found }} />
          <Text style={[st.eyebrow, { letterSpacing: 1, color: lost ? t.lostInk : t.foundInk }]}>{lost ? 'KAYIP' : 'BULUNAN'}</Text>
          <Text style={[st.eyebrow, { letterSpacing: 1 }]}>{ticketNo(item.id)}</Text>
          <Text numberOfLines={1} style={[st.eyebrow, { letterSpacing: 1, marginLeft: 'auto' }]}>
            {STATUS_LABELS[item.status]}
          </Text>
        </View>
        <Text style={st.title}>{item.title}</Text>
        <Text style={st.muted}>
          {CATEGORIES[item.category]} · {item.location_name ?? 'yer yok'} · {formatDate(item.event_date)}
        </Text>
        <Text style={{ fontFamily: fonts.semi, fontSize: 13, marginTop: 2, color: item.match_count && !returned ? t.ink : t.soft }}>{cta}</Text>
      </View>
      {percent !== null ? <ScoreRing percent={percent} /> : null}
    </Card>
  );
}
