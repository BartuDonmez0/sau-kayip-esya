import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl, Text } from 'react-native';

import ItemCard from '@/components/ItemCard';
import { Chips, Header, Notice, Screen, useStyles } from '@/components/ui';
import { api, Item } from '@/lib/api';
import { SHOW_PERCENT } from '@/lib/constants';

const FILTERS = [
  { key: 'all', label: 'Tümü' },
  { key: 'lost', label: 'Kayıp' },
  { key: 'found', label: 'Bulunan' },
];

export default function MyItems() {
  const st = useStyles();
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
    <Screen header={<Header title="İlanlarım" gear />} refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Chips value={filter} onChange={setFilter} options={FILTERS} />
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {shown.length === 0 && !loading ? <Text style={st.muted}>Burada ilan yok.</Text> : null}
      {shown.map((it) => <ItemCard key={it.id} item={it} />)}
      <Text style={st.note}>
        Yalnız %{SHOW_PERCENT} ve üzeri eşleşmeler gösterilir. Altındakiler ilanda “Aranıyor…” olarak kalır.
      </Text>
    </Screen>
  );
}
