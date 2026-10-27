import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';

import AuthImage from '@/components/AuthImage';
import Chat from '@/components/Chat';
import {
  Button, Card, Eyebrow, Facts, Header, Notice, Redacted, ScoreRing, Screen, Sealed, sealInput, sealText, useStyles,
} from '@/components/ui';
import { api, Match } from '@/lib/api';
import { CATEGORIES, COLORS, fonts, formatDate, STATUS_LABELS, ticketNo } from '@/lib/constants';
import { notify } from '@/lib/notify';
import { useTheme } from '@/lib/theme';

export default function MatchDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const matchId = Number(id);
  const { t } = useTheme();
  const st = useStyles();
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

  if (!m) return <Screen header={<Header title="Eşleşme" back />}>{null}</Screen>;
  const o = m.other;
  const owner = m.role === 'owner';
  const revealed = m.status === 'approved' || m.status === 'returned';
  const otherInk = owner ? t.foundInk : t.lostInk;
  const link = { fontFamily: fonts.medium, fontSize: 15, color: t.accent, textDecorationLine: 'underline' as const };

  return (
    <Screen header={<Header back eyebrow={`Eşleşme ${ticketNo(m.id)} · ${STATUS_LABELS[m.status]}`}
      title={owner ? 'Bu senin eşyan olabilir' : 'Sahibi bu kişi olabilir'} />}>
      {/* Karşı tarafın ilanı ve skor */}
      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 14 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Eyebrow color={otherInk}>{owner ? 'Bulunan eşya' : 'Kayıp ilanı'} · {ticketNo(o.id)}</Eyebrow>
            <Text style={[st.title, { fontSize: 20, lineHeight: 25 }]}>{o.title}</Text>
          </View>
          <ScoreRing percent={m.percent} size={84} />
        </View>
        <Facts rows={[
          ['Tür', CATEGORIES[o.category]],
          ['Renk', o.color ? COLORS[o.color]?.label : null],
          ['Yer', o.location_name],
          ['Tarih', formatDate(o.event_date)],
        ]} />
        {owner && !revealed ? (
          <View style={{ gap: 8 }}>
            <View style={{ height: 110, borderRadius: 8, backgroundColor: t.seal, alignItems: 'center', justifyContent: 'center' }}>
              <Eyebrow color={t.onSeal}>Fotoğraf onaydan sonra açılır</Eyebrow>
            </View>
            <Redacted widths={[120, 60, 90, 140, 70]} />
          </View>
        ) : null}
        {o.has_photo ? <AuthImage uri={api.photoUrl(o.id)} style={{ width: '100%', height: 220, borderRadius: 8 }} /> : null}
        {o.description && (revealed || !owner) ? <Text style={st.body}>{o.description}</Text> : null}
      </Card>

      <View style={{ gap: 6 }}>
        <Eyebrow>Neden eşleşti</Eyebrow>
        {m.reasons.map((r) => (
          <View key={r} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Text style={{ fontFamily: fonts.bold, color: t.foundInk }}>✓</Text>
            <Text style={[st.body, { flex: 1 }]}>{r}</Text>
          </View>
        ))}
      </View>

      {!owner && o.secret_details ? (
        <Sealed title="Sahibinin gizli bilgisi">
          <Text style={sealText(t)}>{o.secret_details}</Text>
        </Sealed>
      ) : null}
      {!owner && m.claim_message ? (
        <Sealed title="Sahibinin kanıt mesajı">
          <Text style={sealText(t)}>“{m.claim_message}”</Text>
        </Sealed>
      ) : null}

      {owner && m.status === 'suggested' ? (
        <View style={{ gap: 12 }}>
          <Sealed title="Kanıtın · yalnız bulan kişi görür">
            <Text style={{ fontFamily: fonts.semi, fontSize: 17, color: t.onSeal }}>Bunun senin olduğunu nereden bilsin?</Text>
            <TextInput value={message} onChangeText={setMessage} multiline maxLength={1000}
              placeholder="İçinde Ziraat kartım ve vesikalığım var, iç cebinde yırtık var."
              placeholderTextColor="#7D89A3" style={sealInput(t)} />
          </Sealed>
          <Button big title="Bu benim, talep gönder  →" color={t.lost} loading={busy}
            onPress={() => {
              if (message.trim().length < 10) return notify('Kanıt mesajı en az 10 karakter olmalı');
              act(() => api.claim(matchId, message));
            }} />
          <Button title="Benim değil" variant="ghost" color={t.rule} textColor={t.ink} disabled={busy} onPress={() => act(() => api.reject(matchId))} />
        </View>
      ) : null}

      {owner && m.status === 'claimed' ? <Notice>Talebin iletildi, onay bekleniyor.</Notice> : null}

      {!owner && m.status === 'claimed' ? (
        <View style={{ gap: 12 }}>
          <Notice tone="warn">Emin değilsen onaylama: iletişim bilgilerin paylaşılır.</Notice>
          <Button big title="Onayla, sahibi bu kişi" color={t.found} loading={busy} onPress={() => act(() => api.approve(matchId))} />
          <Button title="Reddet" variant="ghost" color={t.danger} disabled={busy} onPress={() => act(() => api.reject(matchId))} />
        </View>
      ) : null}

      {m.contact ? (
        <Card style={{ gap: 6 }}>
          <Eyebrow color={t.foundInk}>{owner ? 'Bulan kişi' : 'Eşyanın sahibi'}</Eyebrow>
          <Text style={[st.title, { fontSize: 20 }]}>{m.contact.full_name}</Text>
          <Text style={link} onPress={() => Linking.openURL(`mailto:${m.contact!.email}`)}>{m.contact.email}</Text>
          {m.contact.phone ? (
            <Text style={link} onPress={() => Linking.openURL(`tel:${m.contact!.phone}`)}>{m.contact.phone}</Text>
          ) : null}
        </Card>
      ) : owner && m.status !== 'returned' ? (
        <View style={{ gap: 6 }}>
          <Eyebrow>Bulan kişinin iletişimi</Eyebrow>
          <Redacted widths={[110, 150]} height={14} />
        </View>
      ) : null}

      {m.status !== 'suggested' && m.status !== 'rejected' ? (
        <Chat matchId={m.id} canSend={m.can_message} accent={owner ? t.found : t.lost} />
      ) : null}

      {m.status === 'approved' ? (
        <Button big title={owner ? 'Eşyamı teslim aldım' : 'Eşyayı teslim ettim'} color={t.found} loading={busy}
          onPress={() => act(() => api.returned(matchId))} />
      ) : null}
      {m.status === 'returned' ? <Notice tone="success">Eşya sahibine teslim edildi.</Notice> : null}
      {m.status === 'rejected' ? <Notice tone="warn">Bu eşleşme kapatıldı.</Notice> : null}
    </Screen>
  );
}
