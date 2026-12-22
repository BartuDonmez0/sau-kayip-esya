import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackIcon, HandIcon, LensIcon, SealIcon } from '@/components/icons';
import { FinderCodeEntry, OwnerCode } from '@/components/Handover';
import ReportSheet from '@/components/ReportSheet';
import { caps } from '@/components/ui';
import { api, ChatMessage, Match } from '@/lib/api';
import { CATEGORIES, fonts, space } from '@/lib/constants';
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
  const [reporting, setReporting] = useState(false);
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

  if (!m) return <View style={{ flex: 1, backgroundColor: t.chatBg }}><Stack.Screen options={{ headerShown: false }} /></View>;

  const owner = m.role === 'owner';
  const otherLabel = m.contact?.full_name ?? (owner ? 'Bulan kişi' : 'Eşya sahibi');
  const accent = owner ? t.found : t.lost; // karşı tarafın rengi
  const accentSoft = owner ? t.foundSoft : t.lostSoft;
  const openInfo = () => router.push({ pathname: '/match/[id]', params: { id: String(m.id) } });

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.chatBg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Üst çubuk: karşı taraf, çevrimiçi durumu, eşleşen ilan */}
      <View style={{ backgroundColor: t.chatHeader, paddingTop: insets.top + 6,
        paddingBottom: 10, paddingHorizontal: space.sm, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/sohbet'))} hitSlop={8}
          accessibilityRole="button" accessibilityLabel="Geri" style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center' }}>
          <BackIcon color={t.chatHeaderInk} />
        </Pressable>
        <Pressable onPress={openInfo} style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <View>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              {owner ? <HandIcon color={accent} size={22} /> : <LensIcon color={accent} size={22} />}
            </View>
            <View style={{ position: 'absolute', right: -1, bottom: -1, width: 12, height: 12, borderRadius: 6,
              backgroundColor: m.other_online ? t.found : t.rule, borderWidth: 2, borderColor: t.chatHeader }} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.semi, fontSize: 16.5, color: t.chatHeaderInk }}>{otherLabel}</Text>
            <Text numberOfLines={1} style={{ fontFamily: fonts.body, fontSize: 12.5, color: t.chatHeaderSoft }}>
              {m.other_online ? 'çevrimiçi' : 'çevrimdışı'}
            </Text>
          </View>
        </Pressable>
        <Pressable onPress={openInfo} accessibilityLabel="Eşleşme bilgisi" style={({ pressed }) => ({
          maxWidth: 118, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 32, borderRadius: 16,
          backgroundColor: t.chatHeader, borderWidth: 1, borderColor: t.chatHeaderSoft, opacity: pressed ? 0.7 : 1,
        })}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: accent }} />
          <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.semi, fontSize: 12, color: t.chatHeaderInk }}>{m.other.title}</Text>
        </Pressable>
        {(m.status === 'chatting' || m.status === 'approved') && !m.reported ? (
          <Pressable onPress={() => setReporting(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Şikayet et"
            style={{ width: 32, height: 40, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 20, lineHeight: 22, color: t.chatHeaderInk }}>⋮</Text>
          </Pressable>
        ) : null}
      </View>
      {!connected ? (
        <Text style={{ textAlign: 'center', fontFamily: fonts.medium, fontSize: 12, color: t.soft, paddingVertical: 4, backgroundColor: t.card }}>
          Bağlanıyor…
        </Text>
      ) : null}

      {/* Mesajlar */}
      <ScrollView ref={scroll} style={{ flex: 1 }} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: space.md, paddingBottom: space.lg, gap: 4, maxWidth: 640, width: '100%', alignSelf: 'center' }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        <Intro owner={owner} title={m.other.title} category={CATEGORIES[m.other.category] ?? ''} status={m.status} mine={m.my_ok} />

        {m.status === 'approved' && m.delivery_plan ? (
          <Pressable onPress={openInfo} accessibilityRole="button" accessibilityLabel="Teslim planını görüntüle ve yanıtla"
            style={{ backgroundColor: t.card, borderRadius: 14, borderWidth: 1, borderColor: t.rule, padding: 14, gap: 5, marginTop: space.sm }}>
            <Text style={{ fontFamily: fonts.semi, fontSize: 14, color: t.ink }}>Teslim planı · {m.delivery_plan.status === 'confirmed' ? 'Onaylandı' : m.delivery_plan.status === 'reschedule_requested' ? 'Yeni saat önerildi' : 'Yanıt bekliyor'}</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 13, color: t.soft }}>Planı görüntülemek veya yanıtlamak için dokun.</Text>
          </Pressable>
        ) : m.status === 'approved' ? (
          <Pressable onPress={openInfo} accessibilityRole="button" accessibilityLabel="Teslim planı oluştur"
            style={{ backgroundColor: t.card, borderRadius: 14, borderWidth: 1, borderColor: t.rule, padding: 14, gap: 5, marginTop: space.sm }}>
            <Text style={{ fontFamily: fonts.semi, fontSize: 14, color: t.ink }}>Teslim planı oluştur</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 13, color: t.soft }}>Yer ve zamanı birlikte belirleyin.</Text>
          </Pressable>
        ) : null}

        {/* Bulan kişi doğrulama için sahibin gizli bilgisini görür; sahibin kendisi görmez. */}
        {!owner && m.other.secret_details ? (
          <View style={{ backgroundColor: t.seal, borderRadius: 16, padding: 14, gap: 8, marginTop: space.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <SealIcon color={t.onSeal} size={13} />
              <Text style={{ fontFamily: fonts.semi, fontSize: 10.5, letterSpacing: 1.2, color: '#AEB8CC' }}>{caps('Sahibinin gizli bilgisi · yalnız sen')}</Text>
            </View>
            <Text style={{ fontFamily: fonts.semi, fontSize: 15.5, lineHeight: 22, color: t.onSeal }}>{m.other.secret_details}</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 12.5, lineHeight: 17, color: '#AEB8CC' }}>
              💡 Söyleme, sor: “İçinde ne vardı?” Cevap bununla uyuşuyorsa eşleşmeyi onayla.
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

        {m.contact ? (
          <View style={{ backgroundColor: t.card, borderRadius: 16, borderWidth: 1, borderColor: t.found, padding: 14, gap: 10, marginTop: space.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.foundSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontSize: 18 }}>{m.status === 'returned' ? '🎉' : '✅'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontFamily: fonts.semi, fontSize: 15, color: t.ink }}>{m.contact.full_name}</Text>
                <Text style={{ fontFamily: fonts.body, fontSize: 13, color: t.soft }}>
                  {m.status === 'returned' ? 'Eşya sahibine ulaştı.' : 'Teslim onaylandı. Buluşup eşyayı teslim edin.'}
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
              <Pill title="✉️  E-posta" color={t.accent} ghost onPress={() => Linking.openURL(`mailto:${m.contact!.email}`)} />
              {m.contact.phone ? <Pill title="📞  Ara" color={t.accent} ghost onPress={() => Linking.openURL(`tel:${m.contact!.phone}`)} /> : null}
            </View>
          </View>
        ) : null}
        {m.status === 'rejected' ? <SystemNote>Bu sohbet kapatıldı. İlanın aramaya devam ediyor.</SystemNote> : null}
        {m.reported ? <SystemNote>Şikayetin yönetime iletildi.</SystemNote> : null}
        {m.status === 'returned' && m.can_message ? (
          <Pressable onPress={() => setDraft('Teşekkür ederim, eşyayı teslim ettiğin için.')} accessibilityRole="button"
            style={{ alignSelf: 'center', marginTop: space.md, paddingHorizontal: 14, minHeight: 40, borderRadius: 20, borderWidth: 1, borderColor: t.rule, justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: t.ink }}>İstersen teşekkür mesajı yaz</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {/* Alt bölüm: durum çubuğu, hazır cevaplar, yazma kutusu */}
      <View style={{ backgroundColor: t.card, borderTopWidth: 1, borderColor: t.rule, paddingBottom: insets.bottom + space.sm }}>
        {m.status === 'chatting' ? <ConfirmDock m={m} busy={busy}
          onConfirm={() => act(() => api.approve(matchId))}
          onReject={() => confirmAction('Sohbeti kapat', 'Bu eşleşme kapanacak, ilanın aramaya devam eder.', 'Kapat', () => act(() => api.reject(matchId)))} /> : null}
        {m.status === 'approved' && owner && m.handover_code ? <OwnerCode code={m.handover_code} /> : null}
        {m.status === 'approved' && !owner ? (
          <FinderCodeEntry busy={busy} onSubmit={(code) => act(() => api.returned(matchId, code))} />
        ) : null}

        {m.can_message && messages.length === 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, maxHeight: 56 }} contentContainerStyle={{ gap: 6, paddingHorizontal: space.md, paddingVertical: space.sm }}>
            {QUICK[m.role].map((q) => (
              <Pressable key={q} onPress={() => send(q)} style={({ pressed }) => ({
                paddingHorizontal: 12, height: 32, borderRadius: 16, borderWidth: 1, borderColor: t.rule, backgroundColor: t.bg,
                justifyContent: 'center', opacity: pressed ? 0.7 : 1,
              })}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: t.ink }}>{q}</Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {m.can_message ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm, paddingHorizontal: space.sm, paddingTop: space.sm }}>
            <TextInput accessibilityLabel="Mesaj" value={draft} onChangeText={setDraft} placeholder="Mesaj yaz…" placeholderTextColor={t.placeholder}
              multiline numberOfLines={1} maxLength={1000}
              onKeyPress={(e: any) => {
                // Web'de Enter gönderir, Shift+Enter alt satır.
                if (Platform.OS === 'web' && e.nativeEvent.key === 'Enter' && !e.nativeEvent.shiftKey) {
                  e.preventDefault?.();
                  send();
                }
              }}
              style={{ flex: 1, minHeight: 48, maxHeight: 120, backgroundColor: t.bg, borderRadius: 22, borderWidth: 1, borderColor: t.rule,
                paddingHorizontal: space.lg, paddingTop: 11, paddingBottom: 11, fontFamily: fonts.body, fontSize: 15.5, color: t.ink }} />
            <Pressable onPress={() => send()} disabled={!draft.trim()} accessibilityRole="button" accessibilityState={{ disabled: !draft.trim() }} accessibilityLabel="Gönder" style={({ pressed }) => ({
              width: 48, height: 48, borderRadius: 24, backgroundColor: draft.trim() ? t.found : t.rule,
              alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1,
            })}>
              <Text style={{ color: '#FFFFFF', fontSize: 18, marginLeft: 3 }}>➤</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
      <ReportSheet visible={reporting} busy={busy} onClose={() => setReporting(false)}
        onSubmit={async (data) => {
          setBusy(true);
          try {
            setM(await api.report(matchId, data));
            setReporting(false);
            notify('Şikayetin iletildi', data.block ? 'Sohbet kapatıldı, ilanın aramaya devam ediyor.' : 'Yönetim inceleyecek.');
          } catch (e: any) {
            notify('Gönderilemedi', e.message);
          } finally {
            setBusy(false);
          }
        }} />
    </KeyboardAvoidingView>
  );
}

const STEPS = ['Konuş', 'Çift onay', 'Teslim et'];
const STEP_OF: Record<string, number> = { chatting: 0, approved: 2, returned: 3 };

/**
 * İki taraflı onay çubuğu. Her taraf "eşleşme doğru" der; ikisi de onaylayınca ad ve iletişim açılır.
 * Karşı tarafın onayı burada görünür, böylece kimin beklediği belli olur.
 */
function ConfirmDock({ m, busy, onConfirm, onReject }: { m: Match; busy: boolean; onConfirm: () => void; onReject: () => void }) {
  const { t } = useTheme();
  const owner = m.role === 'owner';
  const question = owner ? 'Bu senin eşyan mı?' : 'Eşya bu kişiye mi ait?';
  const otherName = owner ? 'Bulan kişi' : 'Eşya sahibi';
  return (
    <View style={{ paddingHorizontal: space.md, paddingTop: 10, gap: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        <Tick ok={m.my_ok} label={m.my_ok ? 'Onayladın' : 'Senin onayın bekleniyor'} />
        <Tick ok={m.other_ok} label={`${otherName} ${m.other_ok ? 'onayladı' : 'bekleniyor'}`} />
      </View>
      {m.my_ok ? (
        <Text style={{ fontFamily: fonts.body, fontSize: 13.5, color: t.soft }}>
          Onayın alındı. {otherName.toLocaleLowerCase('tr')} de onaylayınca iletişim bilgileri açılır.
        </Text>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
          <Text style={{ flex: 1, fontFamily: fonts.semi, fontSize: 13.5, color: t.ink }}>
            {m.other_ok ? `${otherName} onayladı. Sen de onaylıyor musun?` : question}
          </Text>
          <Pill title="Değil" color={t.danger} ghost disabled={busy} onPress={onReject} />
          <Pill title="Onayla" color={t.found} disabled={busy} onPress={onConfirm} />
        </View>
      )}
    </View>
  );
}

function Tick({ ok, label }: { ok: boolean; label: string }) {
  const { t } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, height: 24, borderRadius: 12,
      backgroundColor: ok ? t.foundSoft : t.bg, borderWidth: 1, borderColor: ok ? t.found : t.rule }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 11, color: ok ? t.foundInk : t.soft }}>{ok ? '✓' : '…'}</Text>
      <Text style={{ fontFamily: fonts.semi, fontSize: 11.5, color: ok ? t.foundInk : t.soft }}>{label}</Text>
    </View>
  );
}

/** Sohbetin başındaki kart: neden buradasın, sıradaki adım ne. */
function Intro({ owner, title, category, status, mine }: { owner: boolean; title: string; category: string; status: string; mine: boolean }) {
  const { t } = useTheme();
  const step = status === 'chatting' && mine ? 1 : STEP_OF[status] ?? 0;
  return (
    <View style={{ backgroundColor: t.card, borderRadius: 12, padding: 12, gap: 6, marginBottom: space.sm }}>
      <Text numberOfLines={1} style={{ fontFamily: fonts.semi, fontSize: 14, color: t.ink }}>
        {title}{category ? ` · ${category}` : ''}
      </Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, color: t.soft }}>
        {status === 'returned' ? 'Eşya sahibine ulaştı. Yardımlaştığınız için teşekkürler.'
          : status === 'approved' ? 'İkiniz de onayladınız. Teslim yerini ve saatini belirleyebilirsiniz.'
          : status === 'rejected' ? 'Bu eşleşme kapatıldı.'
          : owner ? 'Eşyan olabilir. Ayrıntıları konuşarak doğrula; iletişim bilgilerin çift onaya kadar gizli.'
          : 'Sahibi olabilir. Ayırt edici ayrıntıları sor; iletişim bilgilerin çift onaya kadar gizli.'}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {STEPS.map((label, i) => (
          <Text key={label} style={{ fontFamily: i <= step ? fonts.semi : fonts.body, fontSize: 11.5, color: i <= step ? t.foundInk : t.soft }}>
            {i < step ? '✓' : i + 1} {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

function DayChip({ label }: { label: string }) {
  const { t } = useTheme();
  return (
    <View style={{ alignSelf: 'center', backgroundColor: t.card, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3, marginVertical: 8 }}>
      <Text style={{ fontFamily: fonts.semi, fontSize: 11.5, color: t.soft }}>{label}</Text>
    </View>
  );
}

function Bubble({ mine, body, time, read, tail }: { mine: boolean; body: string; time: string; read: boolean; tail: boolean }) {
  const { t } = useTheme();
  return (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', marginTop: tail ? 6 : 0 }}>
      <View style={{
        maxWidth: '84%', backgroundColor: mine ? t.mine : t.card, borderRadius: 10,
        borderTopRightRadius: mine && tail ? 3 : 10, borderTopLeftRadius: !mine && tail ? 3 : 10,
        paddingHorizontal: 13, paddingTop: 8, paddingBottom: 6,
        shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 2, shadowOffset: { width: 0, height: 1 },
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
    <View style={{ alignSelf: 'center', backgroundColor: t.card, borderRadius: 10, paddingHorizontal: space.md, paddingVertical: 6, maxWidth: '90%', marginVertical: 8 }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, color: t.soft, textAlign: 'center' }}>{children}</Text>
    </View>
  );
}


function Pill({ title, onPress, ghost, disabled, color }: {
  title: string; onPress: () => void; ghost?: boolean; disabled?: boolean; color: string;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} style={({ pressed }) => ({
      minHeight: 44, paddingHorizontal: 14, borderRadius: 22, justifyContent: 'center',
      backgroundColor: ghost ? 'transparent' : color, borderWidth: 1.5, borderColor: color,
      opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
    })}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: ghost ? color : '#FFFFFF' }}>{title}</Text>
    </Pressable>
  );
}
