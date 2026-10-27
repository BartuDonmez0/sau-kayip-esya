import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';

import AuthImage from '@/components/AuthImage';
import Chat from '@/components/Chat';
import { Button, Eyebrow, Facts, Notice, Redacted, s, Screen, ScoreStamp, Sealed, Tag } from '@/components/ui';
import { api, Match } from '@/lib/api';
import { CATEGORIES, colors, COLORS, fonts, formatDate, STATUS_LABELS, ticketNo } from '@/lib/constants';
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
        <Text style={s.title}>
          {owner ? 'Bu senin ' : 'Sahibi bu '}
          <Text style={{ fontFamily: fonts.italic, color: otherAccent }}>{owner ? 'eşyan' : 'kişi'}</Text> olabilir.
        </Text>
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
      {!owner && m.claim_message ? (
        <Sealed title="Sahibinin kanıt mesajı">
          <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.paper }}>“{m.claim_message}”</Text>
        </Sealed>
      ) : null}

      {owner && m.status === 'suggested' ? (
        <View style={{ gap: 14 }}>
          <Sealed title="Kanıtın · yalnız bulan kişi görür">
            <Text style={{ fontFamily: fonts.displaySemi, fontSize: 18, color: colors.paper }}>Bunun senin olduğunu nereden bilsin?</Text>
            <TextInput value={message} onChangeText={setMessage} multiline maxLength={1000}
              placeholder="İçinde Ziraat kartım ve vesikalığım var, iç cebinde yırtık var."
              placeholderTextColor="#8C8576"
              style={{ fontFamily: fonts.medium, fontSize: 16, color: colors.paper, minHeight: 72, textAlignVertical: 'top',
                borderBottomWidth: 1, borderColor: '#4A453C', paddingVertical: 8 }} />
          </Sealed>
          <Button title="Bu benim, talep gönder  →" color={colors.lost} loading={busy}
            onPress={() => {
              if (message.trim().length < 10) return notify('Kanıt mesajı en az 10 karakter olmalı');
              act(() => api.claim(matchId, message));
            }} />
          <Button title="Benim değil" variant="ghost" disabled={busy} onPress={() => act(() => api.reject(matchId))} />
        </View>
      ) : null}

      {owner && m.status === 'claimed' ? (
        <Notice>Talebin iletildi, onay bekleniyor.</Notice>
      ) : null}

      {!owner && m.status === 'claimed' ? (
        <View style={{ gap: 12 }}>
          <Notice tone="warn">
            Emin değilsen onaylama: iletişim bilgilerin paylaşılır.
          </Notice>
          <Button title="Onayla, sahibi bu kişi" color={colors.found} loading={busy} onPress={() => act(() => api.approve(matchId))} />
          <Button title="Reddet" variant="ghost" color={colors.danger} disabled={busy} onPress={() => act(() => api.reject(matchId))} />
        </View>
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

      {m.status !== 'suggested' && m.status !== 'rejected' ? (
        <Chat matchId={m.id} canSend={m.can_message} accent={otherAccent} />
      ) : null}

      {m.status === 'approved' ? (
        <Button title={owner ? 'Eşyamı teslim aldım' : 'Eşyayı teslim ettim'} color={colors.found} loading={busy}
          onPress={() => act(() => api.returned(matchId))} />
      ) : null}
      {m.status === 'returned' ? <Notice tone="success">Eşya sahibine teslim edildi.</Notice> : null}
      {m.status === 'rejected' ? <Notice tone="warn">Bu eşleşme kapatıldı.</Notice> : null}
    </Screen>
  );
}
