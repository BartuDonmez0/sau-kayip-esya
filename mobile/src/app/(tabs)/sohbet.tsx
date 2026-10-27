import { router } from 'expo-router';
import { ActivityIndicator, RefreshControl, Text, View } from 'react-native';

import { caps, Card, Header, Notice, Screen, useStyles } from '@/components/ui';
import { ChatSummary } from '@/lib/api';
import { useChats } from '@/lib/chats';
import { fonts, space } from '@/lib/constants';
import { useLiveState } from '@/lib/live';
import { useTheme } from '@/lib/theme';

const STATUS: Record<string, string> = { chatting: 'Sohbet açık', approved: 'Teslim onaylandı', returned: 'Teslim edildi' };
const SHORT_MONTHS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];

function when(iso: string | null) {
  if (!iso) return '';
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
  const { t } = useTheme();
  const { connected } = useLiveState();
  const { list, loading, error, load } = useChats();
  return (
    <Screen header={<Header title="Sohbet" gear />} refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: connected ? t.found : t.rule }} />
        <Text style={st.note}>{connected ? 'Canlı bağlı' : 'Bağlanıyor…'}</Text>
      </View>
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {loading && list.length === 0 ? <ActivityIndicator accessibilityLabel="Sohbetler yükleniyor" color={t.accent} /> : null}
      {list.length === 0 && !loading && !error ? (
        <Card style={{ alignItems: 'center', paddingVertical: 28, gap: 8 }}>
          <Text style={{ fontSize: 30 }}>💬</Text>
          <Text style={[st.title, { textAlign: 'center' }]}>Henüz sohbet yok</Text>
          <Text style={[st.muted, { textAlign: 'center' }]}>
            İlanın başka bir ilanla eşleşince sistem sohbeti kendiliğinden açar ve sana haber verir.
          </Text>
        </Card>
      ) : null}
      {list.map((c) => <ChatRow key={c.match_id} c={c} />)}
      {list.length ? <Text style={[st.note, { paddingVertical: 6 }]}>Teslim onaylanana kadar karşı tarafı yalnız rolüyle görürsün.</Text> : null}
    </Screen>
  );
}

function ChatRow({ c }: { c: ChatSummary }) {
  const { t } = useTheme();
  const st = useStyles();
  // Ben sahipsem karşı taraf bulan kişi (yeşil), ben bulansam eşya sahibi (turuncu).
  const otherFound = c.role === 'owner';
  const accent = otherFound ? t.found : t.lost;
  const statusInk = c.status === 'chatting' ? t.accent : c.status === 'returned' ? t.foundInk : t.soft;
  const preview = c.last_message ?? 'Eşleşme bulundu. Merhaba de 👋';
  return (
    <Card onPress={() => router.push({ pathname: '/chat/[id]', params: { id: String(c.match_id) } })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
      <View>
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: otherFound ? t.foundSoft : t.lostSoft,
          alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 18, color: accent }}>{c.name.charAt(0).toLocaleUpperCase('tr')}</Text>
        </View>
        {c.other_online ? (
          <View style={{ position: 'absolute', right: 0, bottom: 0, width: 13, height: 13, borderRadius: 7,
            backgroundColor: t.found, borderWidth: 2, borderColor: t.card }} />
        ) : null}
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: space.sm }}>
          <Text numberOfLines={1} style={[st.title, { fontSize: 16.5, flexShrink: 1 }]}>{c.name}</Text>
          <Text style={{ fontFamily: c.unread ? fonts.semi : fonts.body, fontSize: 12, color: c.unread ? t.found : t.soft }}>
            {when(c.last_at)}
          </Text>
        </View>
        <Text numberOfLines={1} style={[st.eyebrow, { letterSpacing: 0.8, color: statusInk }]}>
          {caps(`${c.title} · ${STATUS[c.status] ?? c.status}`)}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Text numberOfLines={1} style={[st.muted, { flex: 1, fontSize: 13.5, lineHeight: 19,
            color: c.unread ? t.ink : t.soft, fontFamily: c.unread ? fonts.medium : fonts.body }]}>{preview}</Text>
          {c.unread > 0 ? (
            <View style={{ minWidth: 22, height: 22, paddingHorizontal: 6, borderRadius: 11, backgroundColor: t.found,
              alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: '#FFFFFF' }}>{c.unread}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </Card>
  );
}
