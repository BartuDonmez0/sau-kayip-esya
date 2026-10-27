import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Fragment, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackIcon, SealIcon } from '@/components/icons';
import { caps } from '@/components/ui';
import { api, ChatMessage, Match } from '@/lib/api';
import { fonts, space } from '@/lib/constants';
import { useLive, useLiveState } from '@/lib/live';
import { confirmAction, notify } from '@/lib/notify';
import { useTheme } from '@/lib/theme';

const READ_BLUE = '#2A7FD4';

// Yazmaya başlamayı kolaylaştıran hazır cümleler; role göre.
const QUICK = {
  owner: ['Merhaba, bu eşya benim olabilir 👋', 'Nerede buldunuz?', 'Nerede buluşabiliriz?'],
  finder: ['Merhaba 👋 Eşya bende', 'İçinde ne vardı?', 'Ayırt edici bir özelliği var mı?'],
};

function hhmm(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(new Date()) - day(d)) / 86_400_000);
  if (diff === 0) return 'Bugün';
  if (diff === 1) return 'Dün';
  return d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' });
}

/** WhatsApp tarzı birebir sohbet. Eşleşmeyi sistem kurar; taraflar konuşur, bulan kişi teslimi onaylar. */
export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const matchId = Number(id);
  const insets = useSafeAreaInsets();
  const { t } = useTheme();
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

  async function send(text = draft) {
    const body = text.trim();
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

  if (!m) return <View style={{ flex: 1, backgroundColor: t.bg }}><Stack.Screen options={{ headerShown: false }} /></View>;

  const owner = m.role === 'owner';
  const otherLabel = m.contact?.full_name ?? (owner ? 'Bulan kişi' : 'Eşya sahibi');
  const accent = owner ? t.found : t.lost; // karşı tarafın rengi
  const accentSoft = owner ? t.foundSoft : t.lostSoft;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Üst çubuk: karşı taraf, çevrimiçi durumu, eşleşen ilan */}
      <View style={{ backgroundColor: t.card, borderBottomWidth: 1, borderColor: t.rule, paddingTop: insets.top + 6,
        paddingBottom: 10, paddingHorizontal: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/sohbet'))} hitSlop={8}
          accessibilityLabel="Geri" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
          <BackIcon color={t.ink} />
        </Pressable>
        <View>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: accentSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 17, color: accent }}>{otherLabel.charAt(0).toLocaleUpperCase('tr')}</Text>
          </View>
          {m.other_online ? (
            <View style={{ position: 'absolute', right: -1, bottom: -1, width: 12, height: 12, borderRadius: 6,
              backgroundColor: t.found, borderWidth: 2, borderColor: t.card }} />
          ) : null}
        </View>
        <Pressable style={{ flex: 1, minWidth: 0 }} onPress={() => router.push({ pathname: '/match/[id]', params: { id: String(m.id) } })}>
          <Text numberOfLines={1} style={{ fontFamily: fonts.semi, fontSize: 16, color: t.ink }}>{otherLabel}</Text>
          <Text numberOfLines={1} style={{ fontFamily: fonts.body, fontSize: 12.5, color: m.other_online ? t.foundInk : t.soft }}>
            {m.other_online ? 'çevrimiçi' : 'çevrimdışı'} · {m.other.title}
          </Text>
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: '/match/[id]', params: { id: String(m.id) } })} hitSlop={8}
          accessibilityLabel="Eşleşme bilgisi" style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: t.rule,
            alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: t.ink }}>i</Text>
        </Pressable>
      </View>
      {!connected ? (
        <Text style={{ textAlign: 'center', fontFamily: fonts.medium, fontSize: 12, color: t.soft, paddingVertical: 4, backgroundColor: t.card }}>
          Bağlanıyor…
        </Text>
      ) : null}

      {/* Mesajlar */}
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: space.md, gap: 6, maxWidth: 640, width: '100%', alignSelf: 'center' }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} keyboardShouldPersistTaps="handled">
        <Intro owner={owner} title={m.other.title} />

        {/* Bulan kişi doğrulama için sahibin gizli bilgisini görür; sahibin kendisi görmez. */}
        {!owner && m.other.secret_details ? (
          <View style={{ backgroundColor: t.seal, borderRadius: 14, padding: space.md, gap: 6, marginVertical: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <SealIcon color={t.onSeal} size={13} />
              <Text style={{ fontFamily: fonts.semi, fontSize: 11, letterSpacing: 1.2, color: t.onSeal }}>{caps('Sahibinin gizli bilgisi · yalnız sen görürsün')}</Text>
            </View>
            <Text style={{ fontFamily: fonts.medium, fontSize: 14.5, lineHeight: 20, color: t.onSeal }}>{m.other.secret_details}</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 12, lineHeight: 17, color: '#AEB8CC' }}>
              Elindeki eşyayla karşılaştır. Söylemeden sor: "İçinde ne vardı?"
            </Text>
          </View>
        ) : null}

        {messages.map((x, i) => {
          const prev = messages[i - 1];
          const newDay = !prev || dayLabel(prev.created_at) !== dayLabel(x.created_at);
          const grouped = !!prev && !newDay && prev.mine === x.mine;
          return (
            <Fragment key={x.id}>
              {newDay ? <DayChip label={dayLabel(x.created_at)} /> : null}
              <Bubble mine={x.mine} body={x.body} time={hhmm(x.created_at)} read={x.read} tail={!grouped} />
            </Fragment>
          );
        })}

        {m.status === 'chatting' && !owner ? (
          <ActionCard icon="🤝" title="Eşya bu kişiye mi ait?"
            text="Emin olunca teslimi onayla. Adınız ve iletişim bilgileriniz karşılıklı açılır.">
            <SmallButton title="Benim değil, kapat" ghost color={t.danger} disabled={busy}
              onPress={() => confirmAction('Sohbeti kapat', 'Bu eşleşme kapanacak, ilanın aramaya devam eder.', 'Kapat', () => act(() => api.reject(matchId)))} />
            <SmallButton title="Teslimi onayla" color={t.found} disabled={busy} onPress={() => act(() => api.approve(matchId))} />
          </ActionCard>
        ) : null}
        {m.status === 'chatting' && owner ? (
          <SystemNote>Bulan kişi eşyanın sana ait olduğunu onaylayınca iletişim bilgileri açılır.</SystemNote>
        ) : null}

        {m.contact ? (
          <ActionCard icon="✅" title={`Teslim onaylandı · ${m.contact.full_name}`}
            text={m.status === 'approved' ? 'Buluşup eşyayı teslim edin, sonra aşağıdan işaretleyin.' : 'Eşya sahibine ulaştı.'}>
            <SmallButton title="E-posta" ghost color={t.accent} onPress={() => Linking.openURL(`mailto:${m.contact!.email}`)} />
            {m.contact.phone ? <SmallButton title="Ara" ghost color={t.accent} onPress={() => Linking.openURL(`tel:${m.contact!.phone}`)} /> : null}
            {m.status === 'approved' ? (
              <SmallButton title={owner ? 'Teslim aldım' : 'Teslim ettim'} color={t.found} disabled={busy}
                onPress={() => act(() => api.returned(matchId))} />
            ) : null}
          </ActionCard>
        ) : null}
        {m.status === 'returned' ? <SystemNote>Eşya sahibine teslim edildi 🎉</SystemNote> : null}
        {m.status === 'rejected' ? <SystemNote>Bu sohbet kapatıldı.</SystemNote> : null}
      </ScrollView>

      {/* Hazır cevaplar: henüz kimse yazmadıysa */}
      {m.can_message && messages.length === 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.md, paddingBottom: 4 }} style={{ flexGrow: 0 }}>
          {QUICK[m.role].map((q) => (
            <Pressable key={q} onPress={() => send(q)} style={({ pressed }) => ({
              paddingHorizontal: 14, height: 36, borderRadius: 18, borderWidth: 1, borderColor: t.rule, backgroundColor: t.card,
              justifyContent: 'center', opacity: pressed ? 0.7 : 1,
            })}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 13.5, color: t.ink }}>{q}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      {/* Yazma çubuğu */}
      {m.can_message ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, paddingHorizontal: space.sm, paddingTop: space.sm,
          paddingBottom: insets.bottom + space.sm }}>
          <TextInput value={draft} onChangeText={setDraft} placeholder="Mesaj yaz" placeholderTextColor={t.placeholder} multiline maxLength={1000}
            onKeyPress={(e: any) => {
              // Web'de Enter gönderir, Shift+Enter alt satır.
              if (Platform.OS === 'web' && e.nativeEvent.key === 'Enter' && !e.nativeEvent.shiftKey) {
                e.preventDefault?.();
                send();
              }
            }}
            style={{ flex: 1, minHeight: 46, maxHeight: 120, backgroundColor: t.card, borderRadius: 23, borderWidth: 1, borderColor: t.rule,
              paddingHorizontal: space.lg, paddingTop: 12, paddingBottom: 12, fontFamily: fonts.body, fontSize: 16, color: t.ink }} />
          <Pressable onPress={() => send()} disabled={!draft.trim()} accessibilityLabel="Gönder" style={({ pressed }) => ({
            width: 46, height: 46, borderRadius: 23, backgroundColor: t.found, alignItems: 'center', justifyContent: 'center',
            opacity: !draft.trim() ? 0.45 : pressed ? 0.8 : 1,
          })}>
            <Text style={{ color: '#FFFFFF', fontSize: 19, marginLeft: 3 }}>➤</Text>
          </Pressable>
        </View>
      ) : <View style={{ height: insets.bottom + space.sm }} />}
    </KeyboardAvoidingView>
  );
}

/** Sohbetin başındaki açıklama kartı: neden buradasın, ne yapmalısın. */
function Intro({ owner, title }: { owner: boolean; title: string }) {
  const { t } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 6, paddingVertical: space.md, paddingHorizontal: space.lg }}>
      <Text style={{ fontSize: 28 }}>{owner ? '🔎' : '🙌'}</Text>
      <Text style={{ fontFamily: fonts.semi, fontSize: 16, color: t.ink, textAlign: 'center' }}>
        {owner ? 'Eşyan bulunmuş olabilir!' : 'Eşyanın sahibi bulunmuş olabilir!'}
      </Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 13, lineHeight: 19, color: t.soft, textAlign: 'center' }}>
        Sistem “{title}” ilanıyla sizi eşleştirdi. Kimlikleriniz gizli; {owner
          ? 'eşyanın sana ait olduğunu gösteren ayrıntıları anlat.'
          : 'eşyanın ona ait olduğundan emin olmak için soru sor.'}
      </Text>
    </View>
  );
}

function DayChip({ label }: { label: string }) {
  const { t } = useTheme();
  return (
    <View style={{ alignSelf: 'center', backgroundColor: t.card, borderWidth: 1, borderColor: t.rule, borderRadius: 10,
      paddingHorizontal: 10, paddingVertical: 3, marginVertical: 6 }}>
      <Text style={{ fontFamily: fonts.semi, fontSize: 11.5, color: t.soft }}>{label}</Text>
    </View>
  );
}

function Bubble({ mine, body, time, read, tail }: { mine: boolean; body: string; time: string; read: boolean; tail: boolean }) {
  const { t } = useTheme();
  return (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', marginTop: tail ? 4 : 0 }}>
      <View style={{
        maxWidth: '82%', backgroundColor: mine ? t.foundSoft : t.card, borderRadius: 16,
        borderWidth: mine ? 0 : 1, borderColor: t.rule,
        borderTopRightRadius: mine && tail ? 4 : 16, borderTopLeftRadius: !mine && tail ? 4 : 16,
        paddingHorizontal: 12, paddingTop: 8, paddingBottom: 5,
      }}>
        <Text style={{ fontFamily: fonts.body, fontSize: 15.5, lineHeight: 21, color: t.ink }}>{body}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 4, marginTop: 1 }}>
          <Text style={{ fontFamily: fonts.body, fontSize: 10.5, color: t.soft }}>{time}</Text>
          {mine ? <Text style={{ fontSize: 10.5, color: read ? READ_BLUE : t.soft, fontFamily: fonts.bold }}>{read ? '✓✓' : '✓'}</Text> : null}
        </View>
      </View>
    </View>
  );
}

function SystemNote({ children }: { children: string }) {
  const { t } = useTheme();
  return (
    <View style={{ alignSelf: 'center', backgroundColor: t.card, borderWidth: 1, borderColor: t.rule, borderRadius: 10,
      paddingHorizontal: space.md, paddingVertical: 6, maxWidth: '90%', marginVertical: 6 }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, color: t.soft, textAlign: 'center' }}>{children}</Text>
    </View>
  );
}

function ActionCard({ icon, title, text, children }: { icon: string; title: string; text: string; children: ReactNode }) {
  const { t } = useTheme();
  return (
    <View style={{ backgroundColor: t.card, borderWidth: 1, borderColor: t.rule, borderRadius: 16, padding: space.md, gap: space.md,
      marginVertical: 8, alignSelf: 'stretch' }}>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
        <Text style={{ fontSize: 22 }}>{icon}</Text>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: fonts.semi, fontSize: 15, color: t.ink }}>{title}</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: t.soft }}>{text}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm, justifyContent: 'flex-end', flexWrap: 'wrap' }}>{children}</View>
    </View>
  );
}

function SmallButton({ title, onPress, ghost, disabled, color }: {
  title: string; onPress: () => void; ghost?: boolean; disabled?: boolean; color: string;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => ({
      minHeight: 40, paddingHorizontal: space.lg, borderRadius: 20, justifyContent: 'center',
      backgroundColor: ghost ? 'transparent' : color, borderWidth: 1.5, borderColor: color,
      opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
    })}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: ghost ? color : '#FFFFFF' }}>{title}</Text>
    </Pressable>
  );
}
