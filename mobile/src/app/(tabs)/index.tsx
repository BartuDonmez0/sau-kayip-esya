import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';

import { Button, Card, Notice, s, ScoreBadge } from '@/components/ui';
import { api, Item } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CATEGORIES, colors, formatDate, STATUS_LABELS } from '@/lib/constants';

export default function MyItems() {
  const { user, signOut } = useAuth();
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await api.myItems());
      setError(null);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    load();
  }, [load]));

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={s.screen}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Text style={s.title}>Merhaba, {user?.full_name.split(' ')[0]}</Text>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <BigAction emoji="🔍" title="Kaybettim" subtitle="Kayıp ilanı ver" color={colors.lost} bg={colors.lostSoft}
          onPress={() => router.push('/kaybettim')} />
        <BigAction emoji="🤲" title="Buldum" subtitle="Bulduğunu bildir" color={colors.found} bg={colors.foundSoft}
          onPress={() => router.push('/buldum')} />
      </View>

      {error ? <Notice tone="warn">{error}</Notice> : null}

      <Text style={[s.label, { fontSize: 17 }]}>İlanlarım</Text>
      {items.length === 0 && !loading ? (
        <Text style={s.muted}>Henüz ilanın yok. Eşleşmeler burada skorla görünecek.</Text>
      ) : null}
      {items.map((it) => (
        <Pressable key={it.id} onPress={() => router.push({ pathname: '/item/[id]', params: { id: String(it.id) } })}>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: it.kind === 'lost' ? colors.lost : colors.found, fontWeight: '700', fontSize: 12 }}>
                {it.kind === 'lost' ? 'KAYIP' : 'BULUNAN'} · {STATUS_LABELS[it.status]}
              </Text>
              {it.best_score !== null ? <ScoreBadge percent={Math.round(it.best_score * 100)} /> : null}
            </View>
            <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{it.title}</Text>
            <Text style={s.muted}>
              {CATEGORIES[it.category]} · {it.location_name ?? 'Konum yok'} · {formatDate(it.event_date)}
            </Text>
            <Text style={{ color: it.match_count ? colors.primary : colors.muted, fontWeight: '600' }}>
              {it.match_count
                ? `${it.match_count} olası eşleşme`
                : it.kind === 'lost' ? 'Eşleşme aranıyor…' : 'Sahiplenme talebi bekleniyor'}
            </Text>
          </Card>
        </Pressable>
      ))}

      <Button title="Çıkış yap" variant="outline" color={colors.muted} onPress={signOut} />
    </ScrollView>
  );
}

function BigAction({ emoji, title, subtitle, color, bg, onPress }: {
  emoji: string; title: string; subtitle: string; color: string; bg: string; onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{
      flex: 1, backgroundColor: bg, borderRadius: 16, padding: 16, gap: 4, borderWidth: 1.5, borderColor: color,
      opacity: pressed ? 0.7 : 1,
    }]}>
      <Text style={{ fontSize: 30 }}>{emoji}</Text>
      <Text style={{ fontSize: 18, fontWeight: '800', color }}>{title}</Text>
      <Text style={{ color: colors.muted, fontSize: 13 }}>{subtitle}</Text>
    </Pressable>
  );
}
