import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Eyebrow, Heading } from '@/components/ui';
import { api, ChatSummary } from '@/lib/api';
import { CATEGORIES, colors, fonts, space } from '@/lib/constants';
import { useLive, useLiveState } from '@/lib/live';
import { CONTENT_MAX, useLayout } from '@/lib/responsive';

function when(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** WhatsApp tarzı sohbet listesi. */
export default function Chats() {
  const insets = useSafeAreaInsets();
  const { gutter } = useLayout();
  const { connected } = useLiveState();
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setChats(await api.chats());
    } catch {
      // bağlantı yoksa liste olduğu gibi kalır
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    load();
  }, [load]));
  useLive(() => load());

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={{ paddingTop: insets.top + space.xl, paddingBottom: space.xxl }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <View style={{ width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center' }}>
        <View style={{ paddingHorizontal: gutter, gap: space.sm, marginBottom: space.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: connected ? colors.found : colors.rule }} />
            <Eyebrow>{connected ? 'Canlı' : 'Bağlanıyor'}</Eyebrow>
          </View>
          <Heading>Sohbetler</Heading>
        </View>

        {chats.length === 0 && !loading ? (
          <Text style={{ paddingHorizontal: gutter, fontFamily: fonts.body, color: colors.inkSoft }}>
            Henüz sohbet yok. Bir eşleşmeden sohbet isteği gönderebilirsin.
          </Text>
        ) : null}

        {chats.map((c) => (
          <Pressable key={c.match_id} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: String(c.match_id) } })}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: gutter, paddingVertical: space.md,
              backgroundColor: pressed ? colors.paperDeep : 'transparent' })}>
            <View>
              <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.role === 'owner' ? colors.foundSoft : colors.lostSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: fonts.display, fontSize: 22, color: c.role === 'owner' ? colors.found : colors.lost }}>
                  {(CATEGORIES[c.category] ?? '?')[0]}
                </Text>
              </View>
              {c.other_online ? (
                <View style={{ position: 'absolute', right: 1, bottom: 1, width: 13, height: 13, borderRadius: 7, backgroundColor: colors.found, borderWidth: 2, borderColor: colors.paper }} />
              ) : null}
            </View>
            <View style={{ flex: 1, borderBottomWidth: 1, borderColor: colors.rule, paddingBottom: space.md, gap: 3 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.sm }}>
                <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.bold, fontSize: 16, color: colors.ink }}>{c.title}</Text>
                <Text style={{ fontFamily: fonts.body, fontSize: 12, color: c.unread ? colors.found : colors.inkSoft }}>{when(c.last_at)}</Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.body, fontSize: 14, color: colors.inkSoft }}>
                  {c.pending_my_answer ? <Text style={{ fontFamily: fonts.bold, color: colors.lost }}>Sohbet isteği · </Text> : null}
                  <Text style={{ fontFamily: fonts.medium }}>{c.name}: </Text>{c.last_message ?? ''}
                </Text>
                {c.unread || c.pending_my_answer ? (
                  <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: c.pending_my_answer ? colors.lost : colors.found, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: colors.paper }}>{c.pending_my_answer ? '!' : c.unread}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}
