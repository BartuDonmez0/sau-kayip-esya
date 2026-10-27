import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api, ChatMessage, Match } from '@/lib/api';
import { CATEGORIES, colors, fonts, space } from '@/lib/constants';
import { useLive, useLiveState } from '@/lib/live';
import { confirmAction, notify } from '@/lib/notify';

const CHAT_BG = '#ECE5D8';
const MINE_BG = '#D6EFDC';

function hhmm(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** WhatsApp tarzı birebir sohbet: istek kabul/ret, canlı mesajlar, okundu bilgisi, teslim onayı. */
export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const matchId = Number(id);
  const insets = useSafeAreaInsets();
  const { setActiveChat, connected } = useLiveState();
  const [m, setM] = useState<Match | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const loadMatch = useCallback(() => api.match(matchId).then(setM).catch((e) => notify('Yüklenemedi', e.message)), [matchId]);
  const loadMessages = useCallback(() => api.messages(matchId).then(setMessages).catch(() => {}), [matchId]);

  useEffect(() => {
    loadMatch();
    loadMessages();
  }, [loadMatch, loadMessages]);

  // Bu sohbet açıkken üstte bildirim çıkmasın.
  useFocusEffect(useCallback(() => {
    setActiveChat(matchId);
    return () => setActiveChat(null);
  }, [matchId, setActiveChat]));

  useLive((e) => {
    if (e.match_id !== matchId) return;
    if (e.type === 'message') {
      setMessages((list) => (list.some((x) => x.id === e.message.id) ? list : [...list, e.message]));
      if (!e.message.mine) loadMessages(); // açık sohbette gelen mesaj hemen okundu sayılsın
    } else if (e.type === 'read') {
      setMessages((list) => list.map((x) => (e.ids.includes(x.id) ? { ...x, read: true } : x)));
    } else {
      loadMatch();
      if (e.status === 'chatting') loadMessages();
    }
  });

  async function act(fn: () => Promise<Match>) {
    setBusy(true);
    try {
      setM(await fn());
    } catch (e: any) {
      notify('İşlem yapılamadı', e.message);
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    const body = draft.trim();
    if (!body) return;
    setDraft('');
    try {
      const msg = await api.sendMessage(matchId, body);
      setMessages((list) => (list.some((x) => x.id === msg.id) ? list : [...list, msg]));
    } catch (e: any) {
      setDraft(body);
      notify('Gönderilemedi', e.message);
    }
  }

  if (!m) return <View style={{ flex: 1, backgroundColor: CHAT_BG }}><Stack.Screen options={{ headerShown: false }} /></View>;

  const owner = m.role === 'owner';
  const otherLabel = m.contact?.full_name ?? (owner ? 'Bulan kişi' : 'Eşya sahibi');
  const requestMine = m.requested_by === m.role;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: CHAT_BG }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Üst çubuk */}
      <View style={{ backgroundColor: colors.found, paddingTop: insets.top + space.sm, paddingBottom: space.md, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/sohbetler'))} hitSlop={12}>
          <Text style={{ color: colors.paper, fontSize: 26, lineHeight: 28 }}>‹</Text>
        </Pressable>
        <Avatar letter={(CATEGORIES[m.other.category] ?? '?')[0]} />
        <Pressable style={{ flex: 1 }} onPress={() => router.push({ pathname: '/match/[id]', params: { id: String(m.id) } })}>
          <Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 16, color: colors.paper }}>{otherLabel}</Text>
          <Text numberOfLines={1} style={{ fontFamily: fonts.body, fontSize: 12, color: '#D3E8DA' }}>
            {m.other_online ? 'çevrimiçi' : 'çevrimdışı'} · {m.other.title}
          </Text>
        </Pressable>
        <View style={{ backgroundColor: 'rgba(255,255,255,0.18)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: colors.paper }}>%{m.percent}</Text>
        </View>
      </View>
      {!connected ? (
        <Text style={{ textAlign: 'center', fontFamily: fonts.medium, fontSize: 12, color: colors.inkSoft, paddingVertical: 4, backgroundColor: '#F4E7C8' }}>
          Bağlanıyor…
        </Text>
      ) : null}

      {/* Mesajlar */}
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: space.md, gap: 6 }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} keyboardShouldPersistTaps="handled">
        <SystemNote>Mesajlar yalnız ikiniz arasında. Ad ve iletişim bilgisi teslim onayından sonra açılır.</SystemNote>

        {m.claim_message ? (
          <Bubble mine={requestMine} sender={requestMine ? null : otherLabel} body={m.claim_message} time={null} read={m.status !== 'requested'} label="Sohbet isteği" />
        ) : null}

        {m.status === 'requested' && requestMine ? <SystemNote>İstek gönderildi. Karşı taraf kabul edince sohbet açılır.</SystemNote> : null}
        {m.status === 'requested' && !requestMine ? (
          <ActionCard text={`${otherLabel} seninle sohbet etmek istiyor.`}>
            <SmallButton title="Reddet" onPress={() => act(() => api.reject(matchId))} disabled={busy} ghost />
            <SmallButton title="Kabul et" onPress={() => act(() => api.accept(matchId))} disabled={busy} />
          </ActionCard>
        ) : null}

        {messages.map((x) => (
          <Bubble key={x.id} mine={x.mine} sender={x.mine ? null : x.sender} body={x.body} time={hhmm(x.created_at)} read={x.read} />
        ))}

        {m.status === 'chatting' && !owner ? (
          <ActionCard text="Eşyanın bu kişiye ait olduğundan emin misin? Onaylayınca iletişim bilgileriniz ve fotoğraf karşı tarafa açılır.">
            <SmallButton title="Kapat" onPress={() => confirmAction('Eşleşmeyi kapat', 'Sohbet sona erecek.', 'Kapat', () => act(() => api.reject(matchId)))} disabled={busy} ghost />
            <SmallButton title="Teslimi onayla" onPress={() => act(() => api.approve(matchId))} disabled={busy} />
          </ActionCard>
        ) : null}
        {m.status === 'chatting' && owner ? <SystemNote>Bulan kişi eşyanın sana ait olduğunu onaylayınca iletişim bilgileri açılır.</SystemNote> : null}

        {m.contact ? (
          <ActionCard text={`Teslim onaylandı · ${m.contact.full_name}`}>
            <SmallButton title="E-posta" ghost onPress={() => Linking.openURL(`mailto:${m.contact!.email}`)} />
            {m.contact.phone ? <SmallButton title="Ara" ghost onPress={() => Linking.openURL(`tel:${m.contact!.phone}`)} /> : null}
            {m.status === 'approved' ? <SmallButton title={owner ? 'Teslim aldım' : 'Teslim ettim'} onPress={() => act(() => api.returned(matchId))} disabled={busy} /> : null}
          </ActionCard>
        ) : null}
        {m.status === 'returned' ? <SystemNote>Eşya sahibine teslim edildi. ✓</SystemNote> : null}
        {m.status === 'rejected' ? <SystemNote>Bu eşleşme kapatıldı.</SystemNote> : null}
      </ScrollView>

      {/* Yazma çubuğu */}
      {m.can_message ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, paddingHorizontal: space.sm, paddingTop: space.sm, paddingBottom: insets.bottom + space.sm }}>
          <TextInput value={draft} onChangeText={setDraft} placeholder="Mesaj" placeholderTextColor="#9A9284" multiline maxLength={1000}
            onKeyPress={(e: any) => {
              // Web'de Enter gönderir, Shift+Enter alt satır.
              if (Platform.OS === 'web' && e.nativeEvent.key === 'Enter' && !e.nativeEvent.shiftKey) {
                e.preventDefault?.();
                send();
              }
            }}
            style={{ flex: 1, minHeight: 46, maxHeight: 120, backgroundColor: colors.card, borderRadius: 23, paddingHorizontal: space.lg,
              paddingTop: 13, paddingBottom: 13, fontFamily: fonts.body, fontSize: 16, color: colors.ink }} />
          <Pressable onPress={send} disabled={!draft.trim()} style={({ pressed }) => ({
            width: 46, height: 46, borderRadius: 23, backgroundColor: colors.found, alignItems: 'center', justifyContent: 'center',
            opacity: !draft.trim() ? 0.5 : pressed ? 0.8 : 1,
          })}>
            <Text style={{ color: colors.paper, fontSize: 20, marginLeft: 3 }}>➤</Text>
          </Pressable>
        </View>
      ) : <View style={{ height: insets.bottom }} />}
    </KeyboardAvoidingView>
  );
}

function Avatar({ letter }: { letter: string }) {
  return (
    <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.display, fontSize: 18, color: colors.found }}>{letter}</Text>
    </View>
  );
}

function Bubble({ mine, sender, body, time, read, label }: {
  mine: boolean; sender: string | null; body: string; time: string | null; read: boolean; label?: string;
}) {
  return (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
      <View style={{
        maxWidth: '80%', backgroundColor: mine ? MINE_BG : colors.card, borderRadius: 12,
        borderTopRightRadius: mine ? 2 : 12, borderTopLeftRadius: mine ? 12 : 2,
        paddingHorizontal: space.md, paddingTop: 7, paddingBottom: 5,
        shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1,
      }}>
        {label ? <Text style={{ fontFamily: fonts.bold, fontSize: 10, letterSpacing: 1, color: colors.lost, textTransform: 'uppercase' }}>{label}</Text> : null}
        {sender ? <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: colors.found }}>{sender}</Text> : null}
        <Text style={{ fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: colors.ink }}>{body}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 4, marginTop: 1 }}>
          {time ? <Text style={{ fontFamily: fonts.body, fontSize: 10, color: colors.inkSoft }}>{time}</Text> : null}
          {mine ? <Text style={{ fontSize: 10, color: read ? '#2A7FD4' : colors.inkSoft, fontFamily: fonts.bold }}>{read ? '✓✓' : '✓'}</Text> : null}
        </View>
      </View>
    </View>
  );
}

function SystemNote({ children }: { children: string }) {
  return (
    <View style={{ alignSelf: 'center', backgroundColor: '#F6EFD9', borderRadius: 8, paddingHorizontal: space.md, paddingVertical: 6, maxWidth: '90%', marginVertical: 4 }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: colors.inkSoft, textAlign: 'center' }}>{children}</Text>
    </View>
  );
}

function ActionCard({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 12, padding: space.md, gap: space.md, marginVertical: 6, alignSelf: 'stretch' }}>
      <Text style={{ fontFamily: fonts.medium, fontSize: 14, lineHeight: 20, color: colors.ink }}>{text}</Text>
      <View style={{ flexDirection: 'row', gap: space.sm, justifyContent: 'flex-end', flexWrap: 'wrap' }}>{children}</View>
    </View>
  );
}

function SmallButton({ title, onPress, ghost, disabled }: { title: string; onPress: () => void; ghost?: boolean; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => ({
      minHeight: 40, paddingHorizontal: space.lg, borderRadius: 20, justifyContent: 'center',
      backgroundColor: ghost ? 'transparent' : colors.found, borderWidth: 1.5, borderColor: colors.found,
      opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
    })}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: ghost ? colors.found : colors.paper }}>{title}</Text>
    </Pressable>
  );
}
