import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';

import AuthImage from '@/components/AuthImage';
import { Button, Eyebrow, Facts, Notice, s, Screen, ScoreStamp, Sealed, Tag } from '@/components/ui';
import { api, Item, Match } from '@/lib/api';
import { CATEGORIES, colors, COLORS, fonts, formatDate, STATUS_LABELS, ticketNo } from '@/lib/constants';
import { confirmAction, notify } from '@/lib/notify';

export default function ItemDetail() {
  const { id, created } = useLocalSearchParams<{ id: string; created?: string }>();
  const itemId = Number(id);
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

  if (!item) return null;
  const isLost = item.kind === 'lost';
  const accent = isLost ? colors.lost : colors.found;

  function close() {
    confirmAction('İlanı kapat', 'Bu ilan artık eşleştirmede kullanılmayacak.', 'Kapat', async () => {
      await api.closeItem(itemId);
      router.back();
    });
  }

  return (
    <Screen refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      {created ? (
        <Notice tone="success">
          Kaydedildi, eşleşmeler aranıyor.
        </Notice>
      ) : null}

      <Tag accent={accent}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Eyebrow color={accent}>{isLost ? 'Kayıp' : 'Bulunan'} · {ticketNo(item.id)}</Eyebrow>
          <Eyebrow>{STATUS_LABELS[item.status]}</Eyebrow>
        </View>
        <Text style={[s.title, { marginTop: 4 }]}>{item.title}</Text>
        {item.has_photo ? (
          <AuthImage uri={api.photoUrl(item.id)} style={{ width: '100%', height: 200, marginVertical: 8, borderWidth: 1, borderColor: colors.ink }} />
        ) : null}
        <Facts rows={[
          ['Tür', CATEGORIES[item.category]],
          ['Renk', item.color ? COLORS[item.color]?.label : null],
          ['Marka', item.brand],
          ['Yer', item.location_name],
          ['Tarih', formatDate(item.event_date)],
        ]} />
        {item.description ? <Text style={[s.body, { marginTop: 6 }]}>{item.description}</Text> : null}
      </Tag>

      {item.secret_details ? (
        <Sealed title="Gizli bilgi · yalnız sen görürsün">
          <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.paper }}>{item.secret_details}</Text>
        </Sealed>
      ) : null}

      <View style={{ borderBottomWidth: 1.5, borderColor: colors.ink, paddingBottom: 6 }}>
        <Text style={s.serif}>{isLost ? 'Olası eşleşmeler' : 'Sahiplenme talepleri'}</Text>
      </View>
      {matches.length === 0 ? (
        <Text style={s.muted}>{isLost ? 'Henüz eşleşme yok.' : 'Henüz talep yok.'}</Text>
      ) : null}
      {matches.map((m) => (
        <Pressable key={m.id} onPress={() => router.push({ pathname: '/match/[id]', params: { id: String(m.id) } })}>
          {({ pressed }) => (
            <Tag accent={isLost ? colors.found : colors.lost} style={{ opacity: pressed ? 0.75 : 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Eyebrow>{STATUS_LABELS[m.status]} · {ticketNo(m.other.id)}</Eyebrow>
                  <Text style={s.serif}>{m.other.title}</Text>
                  <Text style={s.muted}>{m.other.location_name ?? '—'} · {formatDate(m.other.event_date)}</Text>
                  {m.reasons.slice(0, 2).map((r) => (
                    <Text key={r} style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.ink }}>✓ {r}</Text>
                  ))}
                </View>
                <ScoreStamp percent={m.percent} size="sm" />
              </View>
            </Tag>
          )}
        </Pressable>
      ))}

      {item.status === 'open' ? <Button title="İlanı kapat" variant="ghost" color={colors.danger} onPress={close} /> : null}
    </Screen>
  );
}
