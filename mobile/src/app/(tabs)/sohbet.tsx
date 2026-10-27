import { router } from 'expo-router';
import { RefreshControl, Text, View } from 'react-native';

import { HandIcon, LensIcon } from '@/components/icons';
import { caps, Card, Header, Notice, Screen, useStyles } from '@/components/ui';
import { Conversation } from '@/lib/api';
import { fonts, space } from '@/lib/constants';
import { useConversations } from '@/lib/conversations';
import { useTheme } from '@/lib/theme';

const STATUS: Record<string, string> = { claimed: 'Sahiplenme talebi', approved: 'Onaylandı', returned: 'Teslim edildi' };
const SHORT_MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

function when(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  if (diff === 0) return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  if (diff === 1) return 'Dün';
  return `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`;
}

export default function Chats() {
  const st = useStyles();
  const { list, loading, error, load } = useConversations();
  return (
    <Screen header={<Header title="Sohbet" gear />} refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {list.length === 0 && !loading ? (
        <Text style={st.muted}>Henüz yazışma yok. Sahiplenme talebi gönderildiğinde eşleşmenin sohbeti burada açılır.</Text>
      ) : null}
      {list.map((c) => <ChatRow key={c.match_id} c={c} />)}
      <Text style={[st.note, { paddingVertical: 6 }]}>Onaya kadar karşı tarafı yalnız rolüyle görürsünüz.</Text>
    </Screen>
  );
}

function ChatRow({ c }: { c: Conversation }) {
  const { t } = useTheme();
  const st = useStyles();
  const lost = c.kind === 'lost';
  const accent = lost ? t.lost : t.found;
  const statusInk = c.status === 'claimed' ? t.accent : c.status === 'returned' ? t.foundInk : t.soft;
  const preview = c.last_body ? `${c.last_mine ? 'Sen: ' : ''}${c.last_body}` : 'Henüz mesaj yok.';
  return (
    <Card onPress={() => router.push({ pathname: '/match/[id]', params: { id: String(c.match_id) } })}
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: lost ? t.lostSoft : t.foundSoft, alignItems: 'center', justifyContent: 'center' }}>
        {lost ? <LensIcon color={accent} size={22} /> : <HandIcon color={accent} size={22} />}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.sm }}>
          <Text numberOfLines={1} style={[st.title, { fontSize: 16.5, flexShrink: 1 }]}>{c.title}</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: t.soft }}>{when(c.last_at)}</Text>
        </View>
        <Text numberOfLines={1} style={[st.eyebrow, { letterSpacing: 0.8, color: statusInk }]}>
          {caps(`${c.role === 'owner' ? 'Bulan kişi' : 'Eşya sahibi'} · ${STATUS[c.status] ?? c.status}`)}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Text numberOfLines={2} style={[st.muted, { flex: 1, fontSize: 13.5, lineHeight: 19 }]}>{preview}</Text>
          {c.unread > 0 ? (
            <View style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: t.yellow, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: '#15130F' }}>{c.unread}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Card>
  );
}
