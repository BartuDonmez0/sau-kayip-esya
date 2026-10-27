import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';

import { Button, Card, Field, Notice, s, Screen, ScoreBadge } from '@/components/ui';
import AuthImage from '@/components/AuthImage';
import { api, Match } from '@/lib/api';
import { CATEGORIES, colors, COLORS, formatDate, STATUS_LABELS } from '@/lib/constants';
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

  return (
    <Screen>
      <Card>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[s.label, { color: colors.muted }]}>Eşleşme skoru · {STATUS_LABELS[m.status]}</Text>
          <ScoreBadge percent={m.percent} />
        </View>
        {m.reasons.map((r) => (
          <Text key={r} style={{ color: colors.text }}>✓ {r}</Text>
        ))}
      </Card>

      <Card>
        <Text style={[s.label, { color: colors.muted }]}>{owner ? 'Bulunan eşya' : 'Kayıp ilanı'}</Text>
        <Text style={s.title}>{o.title}</Text>
        {o.has_photo ? (
          <AuthImage uri={api.photoUrl(o.id)}
            style={{ width: '100%', height: 220, borderRadius: 10, marginVertical: 6 }} />
        ) : null}
        <Text style={s.muted}>
          {CATEGORIES[o.category]}{o.color ? ` · ${COLORS[o.color]?.label}` : ''} · {o.location_name ?? '—'} · {formatDate(o.event_date)}
        </Text>
        {o.description ? <Text style={{ color: colors.text, marginTop: 4 }}>{o.description}</Text> : null}
        {o.secret_details ? (
          <View style={{ marginTop: 8 }}>
            <Text style={s.label}>🔒 Sahibinin gizli doğrulama bilgisi</Text>
            <Text style={{ color: colors.text }}>{o.secret_details}</Text>
          </View>
        ) : null}
      </Card>

      {m.claim_message && !owner ? (
        <Card>
          <Text style={s.label}>Sahibinin kanıt mesajı</Text>
          <Text style={{ color: colors.text }}>{m.claim_message}</Text>
        </Card>
      ) : null}

      {owner && m.status === 'suggested' ? (
        <>
          <Notice>
            Güvenlik için bulunan eşyanın fotoğrafı ve bulan kişinin iletişim bilgisi, o kişi senin talebini onaylayınca açılır.
          </Notice>
          <Field label="Bu eşyanın sana ait olduğunu nasıl kanıtlarsın?" value={message} onChangeText={setMessage} multiline
            placeholder="Ör. İçinde Ziraat banka kartım ve vesikalık fotoğrafım var, iç cebinde yırtık var."
            hint="Yalnız bulan kişi görür. İlanda yazmayan bir ayrıntı yaz." />
          <Button title="Bu benim, talep gönder" color={colors.lost} loading={busy}
            onPress={() => {
              if (message.trim().length < 10) return notify('Kanıt mesajı en az 10 karakter olmalı');
              act(() => api.claim(matchId, message));
            }} />
          <Button title="Benim değil" variant="outline" color={colors.muted} disabled={busy} onPress={() => act(() => api.reject(matchId))} />
        </>
      ) : null}

      {owner && m.status === 'claimed' ? (
        <Notice>Talebin bulan kişiye iletildi. Onaylayınca iletişim bilgileri burada görünecek.</Notice>
      ) : null}

      {!owner && m.status === 'claimed' ? (
        <>
          <Notice tone="warn">
            Eşya elindeyken bu bilgileri karşılaştır. Emin değilsen onaylama: onaydan sonra iletişim bilgilerin paylaşılır.
          </Notice>
          <Button title="Onayla, sahibi bu kişi" color={colors.found} loading={busy} onPress={() => act(() => api.approve(matchId))} />
          <Button title="Reddet" variant="outline" color={colors.danger} disabled={busy} onPress={() => act(() => api.reject(matchId))} />
        </>
      ) : null}

      {m.contact ? (
        <Card style={{ borderColor: colors.found }}>
          <Text style={[s.label, { color: colors.found }]}>{owner ? 'Bulan kişi' : 'Eşyanın sahibi'}</Text>
          <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{m.contact.full_name}</Text>
          <Text style={{ color: colors.primary }} onPress={() => Linking.openURL(`mailto:${m.contact!.email}`)}>{m.contact.email}</Text>
          {m.contact.phone ? (
            <Text style={{ color: colors.primary }} onPress={() => Linking.openURL(`tel:${m.contact!.phone}`)}>{m.contact.phone}</Text>
          ) : null}
          <Text style={s.muted}>Teslimi kampüste, kalabalık bir yerde (ör. Kütüphane girişi) yapın.</Text>
        </Card>
      ) : null}

      {m.status === 'approved' ? (
        <Button title={owner ? 'Eşyamı teslim aldım' : 'Eşyayı teslim ettim'} color={colors.found} loading={busy}
          onPress={() => act(() => api.returned(matchId))} />
      ) : null}
      {m.status === 'returned' ? <Notice tone="success">Eşya sahibine ulaştı. Teşekkürler!</Notice> : null}
      {m.status === 'rejected' ? <Notice tone="warn">Bu eşleşme kapatıldı.</Notice> : null}
    </Screen>
  );
}
