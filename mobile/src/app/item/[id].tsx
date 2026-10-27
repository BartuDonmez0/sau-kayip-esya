import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';

import AuthImage from '@/components/AuthImage';
import {
  Button, Card, Eyebrow, Facts, Header, Notice, Screen, Sealed, SectionHead, sealText, useStyles,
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

  // Eşleştirme arka planda çalışır; ekran açıkken birkaç saniyede bir yenile.
  useFocusEffect(useCallback(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]));

  if (!item) return <Screen header={<Header title="İlan" back />}>{null}</Screen>;
  const isLost = item.kind === 'lost';
  const accentInk = isLost ? t.lostInk : t.foundInk;

  function close() {
    confirmAction('İlanı kapat', 'Bu ilan artık eşleştirmede kullanılmayacak.', 'Kapat', async () => {
      await api.closeItem(itemId);
      router.back();
    });
  }

  return (
    <Screen header={<Header back eyebrow={`${isLost ? 'Kayıp' : 'Bulunan'} · ${ticketNo(item.id)}`} eyebrowColor={accentInk} title={item.title} />}
      refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      {created ? <Notice tone="success">Kaydedildi. Sistem arkada eşleşme arıyor; bulunca sohbet kendiliğinden açılır.</Notice> : null}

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
        <Sealed title="Gizli bilgi · yalnız sen görürsün">
          <Text style={sealText(t)}>{item.secret_details}</Text>
        </Sealed>
      ) : null}

      <SectionHead title="Eşleşmeler" />
      {matches.length === 0 ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Text style={{ fontSize: 22 }}>⏳</Text>
          <Text style={[st.muted, { flex: 1 }]}>
            {isLost ? 'Henüz eşleşme yok. Yeni bulunan eşyalar geldikçe sistem kendisi kontrol ediyor.'
              : 'Henüz eşleşme yok. Sahibi ilan verince sistem kendisi eşleştirir.'}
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
