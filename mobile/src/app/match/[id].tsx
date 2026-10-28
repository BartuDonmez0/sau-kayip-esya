import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';

import AuthImage from '@/components/AuthImage';
import { FinderCodeEntry, OwnerCode } from '@/components/Handover';
import { Button, Card, Eyebrow, Facts, Field, Header, Notice, Redacted, Screen, Sealed, sealText, useStyles } from '@/components/ui';
import { api, Match } from '@/lib/api';
import { CATEGORIES, COLORS, fonts, formatDate, STATUS_LABELS, ticketNo } from '@/lib/constants';
import { useLive } from '@/lib/live';
import { confirmAction, notify } from '@/lib/notify';
import { useTheme } from '@/lib/theme';

const STEPS = ['Eşleşme', 'Sohbet', 'Çift onay', 'Teslim'];
const STEP_OF: Record<string, number> = { chatting: 1, approved: 2, returned: 3 };

function localDateTime(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatPlanTime(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? date.toLocaleString('tr-TR', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Saat bilgisi okunamadı';
}

function parseLocalDateTime(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const date = new Date(year, month - 1, day, hour, minute);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day || date.getHours() !== hour || date.getMinutes() !== minute) return null;
  return date;
}

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'yerel saat dilimi';

function DeliveryPlanCard({ match, busy, onPlan, onConfirm }: {
  match: Match; busy: boolean; onPlan: (place: string, at: string) => void; onConfirm: (at?: string) => void;
}) {
  const { t } = useTheme();
  const [place, setPlace] = useState(match.delivery_plan?.meeting_place ?? 'SAÜ Merkez Kütüphane giriş alanı');
  const [when, setWhen] = useState(() => match.delivery_plan ? localDateTime(new Date(match.delivery_plan.proposed_at)) : '');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [now, setNow] = useState(0);
  const plan = match.delivery_plan;
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const parsed = parseLocalDateTime(when);
  const validTime = parsed !== null && parsed.getTime() > now;
  const proposalIsMine = plan?.proposed_by === match.role;
  const statusText = plan?.status === 'confirmed' ? 'Plan onaylandı' : plan?.status === 'reschedule_requested' ? 'Yeni saat önerisi' : 'Saat önerisi';
  const placeText = plan?.meeting_place;
  const planDate = plan ? new Date(plan.proposed_at) : null;
  const planDateValid = !!planDate && Number.isFinite(planDate.getTime());
  const planExpired = planDateValid && now > 0 && planDate!.getTime() <= now;
  const timeText = plan ? formatPlanTime(plan.proposed_at) : '';

  function sendPlan() {
    if (!place.trim() || place.trim().length > 120) { setError('Buluşma yeri 1–120 karakter olmalı.'); return; }
    if (!parsed || parsed.getTime() <= Date.now()) { setError('Gelecek bir tarih ve saat gir. Örnek: 2026-10-29 14:30.'); return; }
    setError('');
    onPlan(place.trim(), parsed.toISOString());
    setEditing(false);
  }

  function confirm() { setError(''); onConfirm(); }
  function reschedule() {
    if (!parsed || parsed.getTime() <= Date.now()) { setError('Gelecek bir tarih ve saat gir. Örnek: 2026-10-29 14:30.'); return; }
    setError(''); onConfirm(parsed.toISOString());
  }

  return (
    <Card style={{ gap: 10 }}>
      <Eyebrow>Teslim planı</Eyebrow>
      {!plan ? (
        <>
          <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: t.soft }}>
            İkiniz de eşleşmeyi onayladınız. Buluşma yerini ve saatini birlikte planlayın.
          </Text>
          <Field label="Buluşma yeri" value={place} onChangeText={setPlace} maxLength={120} accessibilityLabel="Buluşma yeri" />
          <Text style={{ fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, color: t.soft }}>
            SAÜ Merkez Kütüphane giriş alanı yalnızca bir öneridir; güvenli olduğu doğrulanmış bir yer değildir. İstersen kamusal başka bir kampüs alanı yaz.
          </Text>
          <Field label="Tarih ve saat" value={when} onChangeText={setWhen} placeholder="YYYY-AA-GG SS:DD" accessibilityLabel="Buluşma tarihi ve saati" />
          <Text style={{ fontFamily: fonts.body, fontSize: 12, color: t.soft }}>Saat dilimi: {timeZone}</Text>
          {error ? <Text accessibilityRole="alert" style={{ fontFamily: fonts.medium, fontSize: 13, color: t.danger }}>{error}</Text> : null}
          <Button title="Planı karşı tarafa öner" color={t.found} loading={busy} onPress={sendPlan} />
        </>
      ) : (
        <>
          <Text style={{ fontFamily: fonts.semi, fontSize: 15, color: t.ink }}>{statusText}</Text>
          {!editing ? <Text style={{ fontFamily: fonts.body, fontSize: 14, color: t.ink }}>{placeText}</Text> : null}
          <Text style={{ fontFamily: fonts.body, fontSize: 13.5, color: t.soft }}>{timeText} · {timeZone}</Text>
          {plan.status === 'confirmed' && !editing ? (
            <>
              {planDateValid && !planExpired ? <Notice tone="success">İkiniz de buluşma planını onayladınız.</Notice> : null}
              <Button title="Planı değiştir" variant="ghost" color={t.found} onPress={() => setEditing(true)} />
            </>
          ) : null}
          {editing ? (
            <>
              <Field label="Buluşma yeri" value={place} onChangeText={setPlace} maxLength={120} accessibilityLabel="Buluşma yeri" />
              <Text style={{ fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, color: t.soft }}>
                SAÜ Merkez Kütüphane giriş alanı yalnızca bir öneridir; güvenli olduğu doğrulanmış bir yer değildir. İstersen kamusal başka bir kampüs alanı yaz.
              </Text>
              <Field label="Yeni tarih ve saat" value={when} onChangeText={setWhen} placeholder="YYYY-AA-GG SS:DD" accessibilityLabel="Yeni buluşma tarihi ve saati" />
              <Text style={{ fontFamily: fonts.body, fontSize: 12, color: t.soft }}>Saat dilimi: {timeZone}</Text>
              {error ? <Text accessibilityRole="alert" style={{ fontFamily: fonts.medium, fontSize: 13, color: t.danger }}>{error}</Text> : null}
              <Button title="Yeni planı karşı tarafa öner" color={t.found} loading={busy} onPress={sendPlan} />
              <Button title="Vazgeç" variant="ghost" color={t.soft} disabled={busy} onPress={() => {
                setPlace(plan.meeting_place);
                const date = new Date(plan.proposed_at);
                if (Number.isFinite(date.getTime())) setWhen(localDateTime(date));
                setEditing(false);
                setError('');
              }} />
            </>
          ) : null}
          {!editing && !planDateValid ? (
            <Notice tone="warn">Saat bilgisi okunamadı. Sohbette yeni bir saat belirleyin.</Notice>
          ) : !editing && planExpired ? (
            <>
              <Notice tone="warn">Bu önerilen saat geçti. Yeni bir plan önerebilirsiniz.</Notice>
              <Button title="Yeni plan öner" variant="ghost" color={t.found} onPress={() => setEditing(true)} />
            </>
          ) : null}
          {plan.status !== 'confirmed' && !editing && planDateValid && !planExpired && proposalIsMine ? (
            <Notice tone="info">Karşı tarafın yanıtı bekleniyor.</Notice>
          ) : null}
          {plan.status !== 'confirmed' && !editing && planDateValid && !planExpired && !proposalIsMine ? (
            <>
              <Text style={{ fontFamily: fonts.body, fontSize: 13.5, color: t.soft }}>
                {plan.status === 'reschedule_requested' ? 'Karşı taraf yeni bir saat önerdi. Uygunsa onayla veya başka saat öner.' : 'Bu saat sana uyuyor mu?'}
              </Text>
              <Button title="Planı onayla" color={t.found} loading={busy} onPress={confirm} />
              <Field label="Başka saat öner" value={when} onChangeText={setWhen} placeholder="YYYY-AA-GG SS:DD" accessibilityLabel="Önerilecek yeni tarih ve saat" />
              <Text style={{ fontFamily: fonts.body, fontSize: 12, color: t.soft }}>Saat dilimi: {timeZone}</Text>
              {error ? <Text accessibilityRole="alert" style={{ fontFamily: fonts.medium, fontSize: 13, color: t.danger }}>{error}</Text> : null}
              <Button title="Yeni saati öner" variant="ghost" color={t.found} disabled={!validTime} loading={busy} onPress={reschedule} />
            </>
          ) : null}
        </>
      )}
    </Card>
  );
}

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
      title="Olası eşleşme" />}>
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
        <DeliveryPlanCard key={`${m.delivery_plan?.meeting_place ?? ''}:${m.delivery_plan?.proposed_at ?? ''}`} match={m} busy={busy}
          onPlan={(meeting_place, proposed_at) => act(() => api.proposeDeliveryPlan(matchId, { meeting_place, proposed_at }))}
          onConfirm={(proposed_at) => act(() => api.confirmDeliveryPlan(matchId, proposed_at ? { proposed_at } : {}))} />
      ) : null}
      {m.status === 'approved' && owner && m.handover_code ? (
        <Card style={{ padding: 0, paddingBottom: 12 }}><OwnerCode code={m.handover_code} /></Card>
      ) : null}
      {m.status === 'approved' && !owner ? (
        <Card style={{ padding: 0, paddingBottom: 12 }}>
          <FinderCodeEntry busy={busy} onSubmit={(code) => act(() => api.returned(matchId, code))} />
        </Card>
      ) : null}
      {m.status === 'returned' ? <Notice tone="success">Eşya sahibine teslim edildi.</Notice> : null}
      {m.status === 'rejected' ? <Notice tone="warn">Bu eşleşme kapatıldı.</Notice> : null}
    </Screen>
  );
}
