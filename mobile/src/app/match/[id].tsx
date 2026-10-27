import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';

import AuthImage from '@/components/AuthImage';
import { Button, Card, Eyebrow, Facts, Header, Notice, Redacted, Screen, Sealed, sealText, useStyles } from '@/components/ui';
import { api, Match } from '@/lib/api';
import { CATEGORIES, COLORS, fonts, formatDate, STATUS_LABELS, ticketNo } from '@/lib/constants';
import { useLive } from '@/lib/live';
import { confirmAction, notify } from '@/lib/notify';
import { useTheme } from '@/lib/theme';

const STEPS = ['Eşleşme', 'Sohbet', 'Çift onay', 'Teslim'];
const STEP_OF: Record<string, number> = { chatting: 1, approved: 2, returned: 3 };

/** Eşleşmenin bilgi kartı (sohbetin "i" düğmesi). Skor yok: eşleştirmeyi sistem yapar. */
export default function MatchDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const matchId = Number(id);
  const { t } = useTheme();
  const st = useStyles();
  const [m, setM] = useState<Match | null>(null);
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

  if (!m) return <Screen header={<Header title="Eşleşme" back />}>{null}</Screen>;
  const o = m.other;
  const owner = m.role === 'owner';
  const revealed = m.status === 'approved' || m.status === 'returned';
  const otherInk = owner ? t.foundInk : t.lostInk;
  const link = { fontFamily: fonts.medium, fontSize: 15, color: t.accent, textDecorationLine: 'underline' as const };
  const step = STEP_OF[m.status] ?? 0;

  return (
    <Screen header={<Header back eyebrow={`Eşleşme ${ticketNo(m.id)} · ${STATUS_LABELS[m.status]}`}
      title={owner ? 'Eşyan bulunmuş olabilir' : 'Sahibi bulunmuş olabilir'} />}>
      {/* Aşamalar */}
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {STEPS.map((s, i) => (
          <View key={s} style={{ flex: 1, gap: 6 }}>
            <View style={{ height: 4, borderRadius: 2, backgroundColor: m.status === 'rejected' ? t.rule : i <= step ? t.found : t.rule }} />
            <Text style={{ fontFamily: i === step ? fonts.semi : fonts.body, fontSize: 11.5, color: i <= step ? t.ink : t.soft }}>{s}</Text>
          </View>
        ))}
      </View>

      <Card style={{ gap: 10 }}>
        <Eyebrow color={otherInk}>{owner ? 'Bulunan eşya' : 'Kayıp ilanı'} · {ticketNo(o.id)}</Eyebrow>
        <Text style={[st.title, { fontSize: 20, lineHeight: 25 }]}>{o.title}</Text>
        <Facts rows={[
          ['Tür', CATEGORIES[o.category]],
          ['Renk', o.color ? COLORS[o.color]?.label : null],
          ['Yer', o.location_name],
          ['Tarih', formatDate(o.event_date)],
        ]} />
        {owner && !revealed ? (
          <View style={{ gap: 8 }}>
            <View style={{ height: 96, borderRadius: 8, backgroundColor: t.seal, alignItems: 'center', justifyContent: 'center' }}>
              <Eyebrow color={t.onSeal}>Fotoğraf teslim onayından sonra açılır</Eyebrow>
            </View>
            <Redacted widths={[120, 60, 90, 140, 70]} />
          </View>
        ) : null}
        {o.has_photo ? <AuthImage uri={api.photoUrl(o.id)} style={{ width: '100%', height: 220, borderRadius: 8 }} /> : null}
        {o.description && (revealed || !owner) ? <Text style={st.body}>{o.description}</Text> : null}
      </Card>

      {!owner && o.secret_details ? (
        <Sealed title="Sahibinin gizli bilgisi · yalnız sen görürsün">
          <Text style={sealText(t)}>{o.secret_details}</Text>
        </Sealed>
      ) : null}

      {m.status !== 'rejected' ? (
        <Button big title={m.can_message ? 'Sohbete git  →' : 'Sohbeti gör  →'} color={t.found}
          onPress={() => router.push({ pathname: '/chat/[id]', params: { id: String(m.id) } })} />
      ) : null}

      {m.contact ? (
        <Card style={{ gap: 6 }}>
          <Eyebrow color={t.foundInk}>{owner ? 'Bulan kişi' : 'Eşyanın sahibi'}</Eyebrow>
          <Text style={[st.title, { fontSize: 20 }]}>{m.contact.full_name}</Text>
          <Text style={link} onPress={() => Linking.openURL(`mailto:${m.contact!.email}`)}>{m.contact.email}</Text>
          {m.contact.phone ? <Text style={link} onPress={() => Linking.openURL(`tel:${m.contact!.phone}`)}>{m.contact.phone}</Text> : null}
        </Card>
      ) : m.status === 'chatting' ? (
        <View style={{ gap: 6 }}>
          <Eyebrow>{owner ? 'Bulan kişinin iletişimi' : 'Sahibinin iletişimi'}</Eyebrow>
          <Redacted widths={[110, 150]} height={14} />
        </View>
      ) : null}

      {m.status === 'chatting' ? (
        <Card style={{ gap: 10 }}>
          <Eyebrow>İki taraflı onay</Eyebrow>
          <Text style={st.body}>Sen: {m.my_ok ? '✓ onayladın' : 'bekleniyor'}  ·  {owner ? 'Bulan kişi' : 'Eşya sahibi'}: {m.other_ok ? '✓ onayladı' : 'bekleniyor'}</Text>
          <Text style={st.note}>İkiniz de onaylayınca ad ve iletişim bilgileri açılır.</Text>
          {!m.my_ok ? (
            <Button title={owner ? 'Evet, bu benim eşyam' : 'Evet, sahibi bu kişi'} color={t.found} loading={busy}
              onPress={() => act(() => api.approve(matchId))} />
          ) : null}
        </Card>
      ) : null}
      {m.status === 'chatting' ? (
        <Button title={owner ? 'Bu benim değil' : 'Sahibi bu değil'} variant="ghost" color={t.danger} disabled={busy}
          onPress={() => confirmAction('Eşleşmeyi kapat', 'Sohbet kapanacak, ilanın aramaya devam eder.', 'Kapat', () => act(() => api.reject(matchId)))} />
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
