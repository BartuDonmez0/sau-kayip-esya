import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Image, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { Button, Card, Notice, s, ScoreBadge } from '@/components/ui';
import { api, authHeaders, Item, Match } from '@/lib/api';
import { CATEGORIES, colors, COLORS, formatDate, STATUS_LABELS } from '@/lib/constants';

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
      Alert.alert('Yüklenemedi', e.message);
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
    Alert.alert('İlanı kapat', 'Bu ilan artık eşleştirmede kullanılmayacak.', [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Kapat', style: 'destructive', onPress: async () => { await api.closeItem(itemId); router.back(); } },
    ]);
  }

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={s.screen}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      {created ? (
        <Notice tone="success">
          İlanın kaydedildi. Sistem şu an {isLost ? 'bulunan' : 'kayıp'} ilanlarla karşılaştırıyor; uygun eşleşme çıkarsa burada skoruyla görünecek.
        </Notice>
      ) : null}

      <Card>
        <Text style={{ color: accent, fontWeight: '700', fontSize: 12 }}>
          {isLost ? 'KAYIP' : 'BULUNAN'} · {STATUS_LABELS[item.status]}
        </Text>
        <Text style={s.title}>{item.title}</Text>
        {item.has_photo ? (
          <Image source={{ uri: api.photoUrl(item.id), headers: authHeaders() }}
            style={{ width: '100%', height: 200, borderRadius: 10, marginVertical: 6 }} />
        ) : null}
        <Text style={s.muted}>
          {CATEGORIES[item.category]}{item.color ? ` · ${COLORS[item.color]?.label}` : ''}{item.brand ? ` · ${item.brand}` : ''}
        </Text>
        <Text style={s.muted}>{item.location_name ?? 'Konum yok'} · {formatDate(item.event_date)}</Text>
        {item.description ? <Text style={{ color: colors.text, marginTop: 4 }}>{item.description}</Text> : null}
        {item.secret_details ? (
          <View style={{ marginTop: 8 }}>
            <Text style={s.label}>🔒 Gizli bilgi (yalnız sen görürsün)</Text>
            <Text style={s.muted}>{item.secret_details}</Text>
          </View>
        ) : null}
      </Card>

      <Text style={[s.label, { fontSize: 17 }]}>{isLost ? 'Olası eşleşmeler' : 'Sahiplenme talepleri'}</Text>
      {matches.length === 0 ? (
        <Text style={s.muted}>
          {isLost
            ? 'Henüz eşleşme yok. Yeni bulunan eşyalar eklendikçe otomatik kontrol edilir.'
            : 'Henüz talep yok. Sistem eşyayı kayıp ilanlarıyla eşleştirdiğinde sahibi talep gönderebilir.'}
        </Text>
      ) : null}
      {matches.map((m) => (
        <Pressable key={m.id} onPress={() => router.push({ pathname: '/match/[id]', params: { id: String(m.id) } })}>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text, flex: 1 }}>{m.other.title}</Text>
              <ScoreBadge percent={m.percent} />
            </View>
            <Text style={s.muted}>{m.other.location_name ?? '—'} · {formatDate(m.other.event_date)} · {STATUS_LABELS[m.status]}</Text>
            {m.reasons.slice(0, 3).map((r) => (
              <Text key={r} style={{ color: colors.text, fontSize: 13 }}>✓ {r}</Text>
            ))}
          </Card>
        </Pressable>
      ))}

      {item.status === 'open' ? <Button title="İlanı kapat" variant="outline" color={colors.danger} onPress={close} /> : null}
    </ScrollView>
  );
}
