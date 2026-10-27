import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Eyebrow, s, ScoreStamp, Tag } from '@/components/ui';
import { Item } from '@/lib/api';
import { CATEGORIES, colors, fonts, formatDate, STATUS_LABELS, ticketNo } from '@/lib/constants';

/** Listelerde bir ilan: etiket, eşleşme varsa damga. */
export default function ItemTag({ item }: { item: Item }) {
  const lost = item.kind === 'lost';
  const accent = lost ? colors.lost : colors.found;
  return (
    <Pressable onPress={() => router.push({ pathname: '/item/[id]', params: { id: String(item.id) } })}>
      {({ pressed }) => (
        <Tag accent={accent} style={{ opacity: pressed ? 0.75 : 1 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Eyebrow color={accent}>{lost ? 'Kayıp' : 'Bulunan'} · {ticketNo(item.id)}</Eyebrow>
            <Eyebrow>{STATUS_LABELS[item.status]}</Eyebrow>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={s.serif}>{item.title}</Text>
              <Text style={s.muted}>
                {CATEGORIES[item.category]} · {item.location_name ?? 'yer yok'} · {formatDate(item.event_date)}
              </Text>
              <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: item.match_count ? colors.ink : colors.inkSoft, marginTop: 4 }}>
                {item.match_count ? `${item.match_count} eşleşme  →` : lost ? 'Aranıyor…' : 'Sahibi aranıyor…'}
              </Text>
            </View>
            {item.best_score !== null ? <ScoreStamp percent={Math.round(item.best_score * 100)} size="sm" /> : null}
          </View>
        </Tag>
      )}
    </Pressable>
  );
}
