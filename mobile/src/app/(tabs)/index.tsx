import { router, useFocusEffect } from 'expo-router';
import { ReactNode, useCallback, useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';

import { HandIcon, LensIcon } from '@/components/icons';
import ItemCard from '@/components/ItemCard';
import { Header, Notice, Screen, SectionHead, useStyles } from '@/components/ui';
import { api, Item } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fonts, space, todayStamp } from '@/lib/constants';
import { useTheme } from '@/lib/theme';

export default function Home() {
  const { user } = useAuth();
  const st = useStyles();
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

  // Ana sayfada yalnız süren eşleşmeler; tam liste "İlanlarım"da.
  const withMatches = items.filter((i) => i.match_count > 0 && i.status !== 'closed' && i.status !== 'returned').slice(0, 3);

  return (
    <Screen header={<Header eyebrow={todayStamp()} title={`Merhaba, ${user?.full_name.split(' ')[0] ?? ''}`} gear />}
      refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Ticket kind="lost" label="Kaybettim" icon={<LensIcon color="#F5F1E8" size={28} />} onPress={() => router.push('/kaybettim')} />
        <Ticket kind="found" label="Buldum" icon={<HandIcon color="#F5F1E8" size={28} />} onPress={() => router.push('/buldum')} />
      </View>

      <SectionHead title="Son eşleşmeler" action="Tümü" onAction={() => router.push('/ilanlarim')} />

      {error ? <Notice tone="warn">{error}</Notice> : null}
      {withMatches.length === 0 && !loading ? <Text style={st.muted}>Henüz eşleşme yok.</Text> : null}
      {withMatches.map((it) => <ItemCard key={it.id} item={it} />)}
    </Screen>
  );
}

/** Ana sayfadaki iki büyük kutu: Kaybettim / Buldum. */
function Ticket({ kind, label, icon, onPress }: { kind: 'lost' | 'found'; label: string; icon: ReactNode; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => ({
        flex: 1, minWidth: 0, height: 150, borderWidth: 1.5, borderColor: t.ticketBorder, borderRadius: 22, padding: 14,
        backgroundColor: kind === 'lost' ? t.lost : t.found, justifyContent: 'space-between', opacity: pressed ? 0.85 : 1,
      })}>
      {icon}
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.ticket, fontSize: 22, letterSpacing: -0.3, color: '#F5F1E8' }}>{label}</Text>
    </Pressable>
  );
}
