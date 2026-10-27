import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';

import AuthImage from '@/components/AuthImage';
import { Button, Eyebrow, Facts, Heading, Notice, Redacted, s, ScoreStamp, Screen, Sealed, Tag, Timeline } from '@/components/ui';
import { api, Match } from '@/lib/api';
import { CATEGORIES, colors, COLORS, fonts, formatDate, STATUS_LABELS, ticketNo } from '@/lib/constants';
import { useLive } from '@/lib/live';
import { notify } from '@/lib/notify';

export default function MatchDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const matchId = Number(id);
  const [m, setM] = useState<Match | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => api.match(matchId).then(setM).catch((e) => notify('Yüklenemedi', e.message)), [matchId]);
  useEffect(() => {
    load();
  }, [load]);
  useLive((e) => {
    if (e.match_id === matchId && e.type === 'match') load();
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

  if (!m) return null;
  const o = m.other;
  const owner = m.role === 'owner';
  const revealed = m.status === 'approved' || m.status === 'returned';
  const otherAccent = owner ? colors.found : colors.lost;

  return (
    <Screen>
      <View style={{ gap: 6 }}>
        <Eyebrow>Eşleşme {ticketNo(m.id)} · {STATUS_LABELS[m.status]}</Eyebrow>
        <Heading>
          {owner ? 'Bu senin ' : 'Sahibi bu '}
          <Text style={{ fontFamily: fonts.italic, color: otherAccent }}>{owner ? 'eşyan' : 'kişi'}</Text> olabilir.
        </Heading>
      </View>

      {/* Karşı tarafın etiketi, ip ve damga */}
      <View>
        <Tag accent={otherAccent}>
          <Eyebrow color={otherAccent}>{owner ? 'Bulunan eşya' : 'Kayıp ilanı'} · {ticketNo(o.id)}</Eyebrow>
          <Text style={[s.serif, { fontSize: 22, lineHeight: 26, marginVertical: 4, paddingRight: 70 }]}>{o.title}</Text>
          <Facts rows={[
            ['Tür', CATEGORIES[o.category]],
            ['Renk', o.color ? COLORS[o.color]?.label : null],
            ['Yer', o.location_name],
            ['Tarih', formatDate(o.event_date)],
          ]} />
          {owner && !revealed ? (
            <View style={{ marginTop: 10, gap: 8 }}>
              <View style={{ height: 120, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
                <Eyebrow color={colors.paper}>Fotoğraf onaydan sonra açılır</Eyebrow>
              </View>
              <Redacted widths={[120, 60, 90, 140, 70]} height={10} />
            </View>
          ) : null}
          {o.has_photo ? (
            <AuthImage uri={api.photoUrl(o.id)} style={{ width: '100%', height: 220, marginTop: 10, borderWidth: 1, borderColor: colors.ink }} />
          ) : null}
          {o.description && (revealed || !owner) ? <Text style={[s.body, { marginTop: 8 }]}>{o.description}</Text> : null}
        </Tag>
        <View style={{ position: 'absolute', top: -14, right: -6 }}>
          <ScoreStamp percent={m.percent} />
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <Eyebrow>Neden eşleşti</Eyebrow>
        {m.reasons.map((r) => (
          <View key={r} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Text style={{ fontFamily: fonts.bold, color: colors.found }}>✓</Text>
            <Text style={[s.body, { flex: 1 }]}>{r}</Text>
          </View>
        ))}
      </View>

      {!owner && o.secret_details ? (
        <Sealed title="Sahibinin gizli bilgisi">
          <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.paper }}>{o.secret_details}</Text>
        </Sealed>
      ) : null}
      <Timeline status={m.status} />

      {m.status === 'suggested' ? (
        <View style={{ gap: 14 }}>
          <Sealed title={owner ? 'Sohbet isteği · bulan kişiye gider' : 'Sohbet isteği · eşya sahibine gider'}>
            <Text style={{ fontFamily: fonts.displaySemi, fontSize: 18, color: colors.paper }}>
              {owner ? 'Bunun senin olduğunu gösteren bir ayrıntı yaz.' : 'Kısa bir mesajla sohbet başlat.'}
            </Text>
            <TextInput value={message} onChangeText={setMessage} multiline maxLength={1000}
              placeholder={owner ? 'İçinde Ziraat kartım ve vesikalığım var, iç cebi yırtık.' : 'Merhaba, kütüphanede bir cüzdan buldum, seninki olabilir mi?'}
              placeholderTextColor="#8C8576"
              style={{ fontFamily: fonts.medium, fontSize: 16, color: colors.paper, minHeight: 72, textAlignVertical: 'top',
                borderBottomWidth: 1, borderColor: '#4A453C', paddingVertical: 8 }} />
          </Sealed>
          <Button title="Sohbet isteği gönder  →" color={colors.found} loading={busy}
            onPress={() => {
              if (message.trim().length < 5) return notify('Biraz daha yaz');
              act(() => api.requestChat(matchId, message)).then(() => router.push({ pathname: '/chat/[id]', params: { id: String(matchId) } }));
            }} />
          <Button title={owner ? 'Benim değil' : 'Bu kişi değil'} variant="ghost" disabled={busy} onPress={() => act(() => api.reject(matchId))} />
        </View>
      ) : null}

      {['requested', 'chatting', 'approved', 'returned'].includes(m.status) ? (
        <Button title={m.status === 'requested' && m.requested_by !== m.role ? 'Sohbet isteğini gör  →' : 'Sohbeti aç  →'}
          color={colors.found} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: String(matchId) } })} />
      ) : null}

      {m.contact ? (
        <Tag accent={colors.found}>
          <Eyebrow color={colors.found}>{owner ? 'Bulan kişi' : 'Eşyanın sahibi'}</Eyebrow>
          <Text style={[s.serif, { fontSize: 22 }]}>{m.contact.full_name}</Text>
          <Text style={{ fontFamily: fonts.medium, color: colors.navy, textDecorationLine: 'underline' }}
            onPress={() => Linking.openURL(`mailto:${m.contact!.email}`)}>{m.contact.email}</Text>
          {m.contact.phone ? (
            <Text style={{ fontFamily: fonts.medium, color: colors.navy, textDecorationLine: 'underline' }}
              onPress={() => Linking.openURL(`tel:${m.contact!.phone}`)}>{m.contact.phone}</Text>
          ) : null}
        </Tag>
      ) : owner && m.status !== 'returned' ? (
        <View style={{ gap: 6 }}>
          <Eyebrow>Bulan kişinin iletişimi</Eyebrow>
          <Redacted widths={[110, 150]} height={14} />
        </View>
      ) : null}

      {m.status === 'returned' ? <Notice tone="success">Eşya sahibine teslim edildi.</Notice> : null}
      {m.status === 'rejected' ? <Notice tone="warn">Bu eşleşme kapatıldı.</Notice> : null}
    </Screen>
  );
}
