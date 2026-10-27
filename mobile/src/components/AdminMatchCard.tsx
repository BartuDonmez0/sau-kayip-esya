import { router } from 'expo-router';
import { Text, View } from 'react-native';

import { Card, Eyebrow, ScoreRing, useStyles } from '@/components/ui';
import { AdminMatch } from '@/lib/api';
import { fonts, STATUS_LABELS, ticketNo } from '@/lib/constants';
import { useTheme } from '@/lib/theme';

/** Yönetici listesinde bir eşleşme: iki ilan, iki kullanıcı, skor halkası. */
export default function AdminMatchCard({ m }: { m: AdminMatch }) {
  const { t } = useTheme();
  const st = useStyles();
  const statusInk = m.status === 'suggested' ? t.soft : m.status === 'rejected' ? t.danger : m.status === 'returned' ? t.foundInk : t.accent;
  return (
    <Card onPress={() => router.push({ pathname: '/admin-match/[id]', params: { id: String(m.id) } })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <Eyebrow color={statusInk}>{STATUS_LABELS[m.status] ?? m.status}</Eyebrow>
          <Eyebrow>{ticketNo(m.id)}</Eyebrow>
          {m.message_count ? <Text style={{ marginLeft: 'auto', fontFamily: fonts.semi, fontSize: 12, color: t.soft }}>💬 {m.message_count}</Text> : null}
        </View>
        <Side color={t.lost} title={m.lost.title} who={m.lost.owner_name} />
        <Side color={t.found} title={m.found.title} who={m.found.owner_name} />
        {m.reasons[0] ? <Text numberOfLines={1} style={st.note}>✓ {m.reasons[0]}</Text> : null}
      </View>
      <ScoreRing percent={m.percent} />
    </Card>
  );
}

function Side({ color, title, who }: { color: string; title: string; who: string }) {
  const { t } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.semi, fontSize: 15, color: t.ink }}>
        {title} <Text style={{ fontFamily: fonts.body, color: t.soft }}>· {who}</Text>
      </Text>
    </View>
  );
}
