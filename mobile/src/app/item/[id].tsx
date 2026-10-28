import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';

import AuthImage from '@/components/AuthImage';
import {
  Button, Card, Eyebrow, Facts, Field, Header, Notice, Screen, Sealed, SectionHead, sealText, useStyles,
} from '@/components/ui';
import { api, Item, Match } from '@/lib/api';
import { CATEGORIES, COLORS, fonts, formatDate, STATUS_LABELS, ticketNo } from '@/lib/constants';
import { confirmAction, notify } from '@/lib/notify';
import { useTheme } from '@/lib/theme';

export default function ItemDetail() {
  const { id, created } = useLocalSearchParams<{ id: string; created?: string }>();
  const itemId = Number(id);
  const { t } = useTheme();
  const st = useStyles();
  const [item, setItem] = useState<Item | null>(null);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingSecret, setEditingSecret] = useState(false);
  const [secretDraft, setSecretDraft] = useState('');
  const [savingSecret, setSavingSecret] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [mine, ms] = await Promise.all([api.myItems(), api.itemMatches(itemId)]);
      setItem(mine.find((i) => i.id === itemId) ?? null);
      setMatches(ms);
    } catch (e: any) {
      notify('Yüklenemedi', e.message);
    } finally {
      setLoading(false);
    }
  }, [itemId]);

  // Bu ekran açıkken durum düzenli yenilenir.
  useFocusEffect(useCallback(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]));

  if (!item) return <Screen header={<Header title="İlan" back />}>{null}</Screen>;
  const isLost = item.kind === 'lost';
  const accentInk = isLost ? t.lostInk : t.foundInk;
  const progress = item.status === 'returned' || matches.some((m) => m.status === 'returned') ? 'Eşya teslim edildi'
    : matches.some((m) => m.status === 'approved') ? 'İki taraf da eşleşmeyi doğruladı'
    : matches.some((m) => m.status === 'chatting') ? 'Eşleşme sohbeti açık'
    : matches.some((m) => m.status === 'suggested' || m.status === 'requested') || item.status === 'matched' ? 'Olası eşleşme'
    : item.status === 'closed' ? 'İlan kapatıldı'
    : 'İlan kaydedildi · eşleşme aranıyor';

  async function saveSecret() {
    setSavingSecret(true);
    try {
      const updated = await api.updateItemDetails(itemId, { secret_details: secretDraft });
      setItem(updated);
      setEditingSecret(false);
      notify('Gizli bilgi güncellendi');
    } catch (e: any) {
      notify('Güncellenemedi', e.message);
    } finally {
      setSavingSecret(false);
    }
  }

  function close() {
    confirmAction('İlanı kapat', 'Bu ilan artık eşleştirmede kullanılmayacak.', 'Kapat', async () => {
      await api.closeItem(itemId);
      router.back();
    });
  }

  return (
    <Screen header={<Header back eyebrow={`${isLost ? 'Kayıp' : 'Bulunan'} · ${ticketNo(item.id)}`} eyebrowColor={accentInk} title={item.title} />}
      refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      {created ? <Notice tone="success">İlanın kaydedildi. Güncel durum aşağıda görünür.</Notice> : null}
      {item.needs_answer ? (
        <Card style={{ gap: 10, borderColor: t.lost }}>
          <Text style={[st.title, { fontSize: 17 }]}>Hâlâ arıyor musun?</Text>
          <Text style={st.muted}>İlanın süresi doldu. Uzatırsan 30 gün daha eşleştirmeye devam eder; cevap vermezsen bir hafta sonra kapanır.</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Evet, uzat" color={t.found} style={{ flex: 1 }} onPress={async () => {
              try {
                setItem(await api.extendItem(itemId));
                notify('İlan uzatıldı', '30 gün daha aramaya devam ediyor.');
              } catch (e: any) {
                notify('Uzatılamadı', e.message);
              }
            }} />
            <Button title="Bulundu / kapat" variant="ghost" color={t.danger} style={{ flex: 1 }} onPress={close} />
          </View>
        </Card>
      ) : item.status === 'open' && item.active_until ? (
        <Text style={st.note}>İlan {formatDate(item.active_until.slice(0, 10))} tarihine kadar açık.</Text>
      ) : null}

      <Card style={{ gap: 6 }}>
        <Eyebrow>ŞU AN</Eyebrow>
        <Text accessibilityRole="text" style={st.title}>{progress}</Text>
        <Text style={st.muted}>Durum, bu ekran açıkken yenilenir. Yeni ilanlar eşleşme durumunu değiştirebilir.</Text>
      </Card>

      <Card style={{ gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: isLost ? t.lost : t.found }} />
          <Eyebrow>{STATUS_LABELS[item.status]}</Eyebrow>
        </View>
        {item.has_photo ? (
          <AuthImage uri={api.photoUrl(item.id)} style={{ width: '100%', height: 200, borderRadius: 8 }} />
        ) : null}
        <Facts rows={[
          ['Tür', CATEGORIES[item.category]],
          ['Renk', item.color ? COLORS[item.color]?.label : null],
          ['Marka', item.brand],
          ['Yer', item.location_name],
          ['Tarih', formatDate(item.event_date)],
        ]} />
        {item.description ? <Text style={st.body}>{item.description}</Text> : null}
      </Card>

      {item.secret_details ? (
        <Sealed title={isLost ? 'Gizli bilgi · bulan kişiye sohbette görünür' : 'Gizli not · sahibine gösterilmez'}>
          <Text style={sealText(t)}>{item.secret_details}</Text>
        </Sealed>
      ) : null}

      {editingSecret ? (
        <Card style={{ gap: 10 }}>
          <Eyebrow>SAHİPLİK DOĞRULAMA</Eyebrow>
          <Text style={st.muted}>{isLost
            ? 'Bu bilgi herkese açık değildir. Eşleşme sohbeti açılırsa bulan kişiye gösterilir.'
            : 'Bu not herkese açık değildir ve sahibine gösterilmez. Eşleşme değerlendirmesinde kullanılır.'}</Text>
          <Field label="Gizli ayrıntı" value={secretDraft} onChangeText={setSecretDraft} multiline maxLength={1000}
            placeholder="Eşyayı doğrulamaya yardımcı olacak bir ayrıntı" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Kaydet" color={isLost ? t.lost : t.found} textColor={accentInk} onPress={saveSecret} loading={savingSecret} style={{ flex: 1 }} />
            <Button title="Vazgeç" variant="ghost" color={t.rule} textColor={t.ink} onPress={() => setEditingSecret(false)} style={{ flex: 1 }} />
          </View>
        </Card>
      ) : (
        <Button title={item.secret_details ? 'Gizli bilgiyi düzenle' : 'Gizli bir doğrulama ayrıntısı ekle'} variant="ghost"
          color={t.rule} textColor={t.ink} onPress={() => { setSecretDraft(item.secret_details); setEditingSecret(true); }} />
      )}

      <SectionHead title="Eşleşmeler" />
      {matches.length === 0 ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ fontSize: 22 }}>⏳</Text>
          <Text style={[st.muted, { flex: 1 }]}>
            {isLost ? 'Henüz eşleşme yok. Yeni ilanlarla durum burada güncellenir.'
              : 'Henüz eşleşme yok. Sahibi yeni ilan verdiğinde durum burada güncellenir.'}
          </Text>
        </Card>
      ) : null}
      {matches.map((m) => (
        <Card key={m.id} onPress={() => router.push({ pathname: '/chat/[id]', params: { id: String(m.id) } })}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
            <Eyebrow>{STATUS_LABELS[m.status]} · {ticketNo(m.other.id)}</Eyebrow>
            <Text style={st.title}>{m.other.title}</Text>
            <Text style={st.muted}>{m.other.location_name ?? '—'} · {formatDate(m.other.event_date)}</Text>
          </View>
          <Text style={{ fontFamily: fonts.semi, fontSize: 14, color: t.foundInk }}>Sohbet →</Text>
        </Card>
      ))}

      {item.status === 'open' ? <Button title="İlanı kapat" variant="ghost" color={t.danger} onPress={close} /> : null}
    </Screen>
  );
}
