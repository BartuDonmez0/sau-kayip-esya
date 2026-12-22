import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Card, useStyles } from '@/components/ui';
import { Item } from '@/lib/api';
import { CATEGORIES, fonts, formatDate, STATUS_LABELS, ticketNo } from '@/lib/constants';
import { useTheme } from '@/lib/theme';

/** Kişinin kendi ilanı: tür, başlık, konum ve gerçek durum. */
export default function ItemCard({ item }: { item: Item }) {
  const { t } = useTheme();
  const st = useStyles();
  const lost = item.kind === 'lost';
  const returned = item.status === 'returned';
  const cta = item.needs_answer ? 'Hâlâ arıyor musun? Yanıtla  →'
    : returned ? 'Teslim edildi'
    : item.status === 'closed' ? 'İlan kapatıldı'
    : item.status === 'matched' ? 'Eşleşme bulundu · ayrıntıları gör  →'
    : item.match_count ? `${item.match_count} eşleşme · ayrıntıları gör  →`
    : lost ? 'Eşleşme aranıyor' : 'Sahibi aranıyor';
  const statusColor = returned || item.status === 'matched' ? t.foundInk
    : item.status === 'closed' ? t.soft
    : lost ? t.lostInk : t.foundInk;
  const statusBg = returned || item.status === 'matched' ? t.foundSoft
    : item.status === 'closed' ? t.bg
    : lost ? t.lostSoft : t.foundSoft;
  return (
    <Card onPress={() => router.push({ pathname: '/item/[id]', params: { id: String(item.id) } })}
      style={{ gap: 9 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: lost ? t.lost : t.found }} />
          <Text style={[st.eyebrow, { letterSpacing: 0.8, color: lost ? t.lostInk : t.foundInk }]}>{lost ? 'Kayıp' : 'Bulunan'}</Text>
          <Text style={[st.eyebrow, { letterSpacing: 0.5 }]}>· {ticketNo(item.id)}</Text>
        </View>
        <View style={{ backgroundColor: statusBg, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 5 }}>
          <Text numberOfLines={1} style={{ fontFamily: fonts.semi, fontSize: 11, color: statusColor }}>{STATUS_LABELS[item.status] ?? 'Durum güncelleniyor'}</Text>
        </View>
      </View>
      <Text numberOfLines={2} style={[st.title, { fontSize: 17 }]}>{item.title}</Text>
      <Text style={st.muted}>{CATEGORIES[item.category]} · {item.location_name ?? 'Yer belirtilmedi'} · {formatDate(item.event_date)}</Text>
      <Text style={{ fontFamily: fonts.semi, fontSize: 13, marginTop: 1, color: item.match_count && !returned ? t.ink : t.soft }}>{cta}</Text>
    </Card>
  );
}
