import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, Text, View } from 'react-native';

import ItemTag from '@/components/ItemTag';
import { Chips, Eyebrow, Notice, s, Screen } from '@/components/ui';
import { api, Item } from '@/lib/api';
import { colors, space } from '@/lib/constants';

const FILTERS = [
  { key: 'all', label: 'Tümü' },
  { key: 'lost', label: 'Kayıp' },
  { key: 'found', label: 'Bulunan' },
];

export default function MyItems() {
  const [items, setItems] = useState<Item[]>([]);
  const [filter, setFilter] = useState('all');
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

  const shown = filter === 'all' ? items : items.filter((i) => i.kind === filter);

  return (
    <Screen top refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <View style={{ gap: space.sm }}>
        <Eyebrow>{items.length} ilan</Eyebrow>
        <Text style={s.title}>İlanlarım</Text>
      </View>
      <Chips value={filter} onChange={setFilter} options={FILTERS} color={colors.ink} />
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {shown.length === 0 && !loading ? <Text style={s.muted}>Burada ilan yok.</Text> : null}
      {shown.map((it) => <ItemTag key={it.id} item={it} />)}
    </Screen>
  );
}
