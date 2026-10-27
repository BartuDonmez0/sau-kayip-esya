import { router, useFocusEffect } from 'expo-router';
import { ReactNode, useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, Text, View } from 'react-native';

import { HandIcon, LensIcon } from '@/components/icons';
import ItemCard from '@/components/ItemCard';
import { Card, Header, Notice, Screen, SectionHead, useStyles } from '@/components/ui';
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

  // Ana sayfada son ilanların gerçek durumu; tam liste "İlanlarım"da.
  const recentItems = items.slice(0, 3);

  return (
    <Screen header={<Header eyebrow={todayStamp()} title={`Merhaba, ${user?.full_name.split(' ')[0] ?? ''}`} gear />}
      refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <View style={{ gap: space.xs, paddingBottom: 2 }}>
        <Text style={[st.title, { fontSize: 22 }]}>Bir eşyayı mı arıyorsun?</Text>
        <Text style={st.muted}>Bildir, eşleşme olursa birlikte bulalım.</Text>
      </View>

      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Ticket kind="lost" label="Kaybettim" subtitle="Kayıp ilanı oluştur" icon={<LensIcon color="#F5F1E8" size={24} />} onPress={() => router.push('/kaybettim')} />
        <Ticket kind="found" label="Buldum" subtitle="Buluntu ilanı oluştur" icon={<HandIcon color="#F5F1E8" size={24} />} onPress={() => router.push('/buldum')} />
      </View>

      <SectionHead title="Genel durum" />
      {items.length > 0 ? (
        <Card style={{ flexDirection: 'row', justifyContent: 'space-around', paddingVertical: 16 }}>
          <Summary value={items.length} label="Toplam ilan" />
          <Summary value={items.filter((item) => item.status === 'matched' || item.match_count > 0).length} label="Eşleşme var" />
          <Summary value={items.filter((item) => item.status === 'returned').length} label="Teslim edildi" />
        </Card>
      ) : null}

      <SectionHead title="İlan durumları" action="Tümü" onAction={() => router.push('/ilanlarim')} />

      {error ? <Notice tone="warn">{error}</Notice> : null}
      {loading && items.length === 0 ? <ActivityIndicator accessibilityLabel="İlanlar yükleniyor" color={st.link.color} /> : null}
      {recentItems.length === 0 && !loading && !error ? <Text style={st.muted}>Henüz ilan yok. Kaybettiğin ya da bulduğun eşyayı bildirerek başlayabilirsin.</Text> : null}
      {recentItems.map((it) => <ItemCard key={it.id} item={it} />)}
    </Screen>
  );
}

/** Ana sayfadaki iki büyük kutu: Kaybettim / Buldum. */
function Ticket({ kind, label, subtitle, icon, onPress }: { kind: 'lost' | 'found'; label: string; subtitle: string; icon: ReactNode; onPress: () => void }) {
  const { t } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => ({
        flex: 1, minWidth: 0, minHeight: 142, borderWidth: 1, borderColor: kind === 'lost' ? t.lostInk : t.foundInk, borderRadius: 18, padding: 14,
        backgroundColor: kind === 'lost' ? t.lost : t.found, justifyContent: 'space-between', opacity: pressed ? 0.85 : 1,
      })}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        {icon}
        <Text accessibilityElementsHidden style={{ fontSize: 22, color: '#F5F1E8' }}>→</Text>
      </View>
      <View style={{ gap: 2 }}>
        <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontFamily: fonts.semi, fontSize: 19, letterSpacing: -0.2, color: '#F5F1E8' }}>{label}</Text>
        <Text numberOfLines={2} style={{ fontFamily: fonts.body, fontSize: 12, lineHeight: 16, color: '#F5F1E8', opacity: 0.9 }}>{subtitle}</Text>
      </View>
    </Pressable>
  );
}

function Summary({ value, label }: { value: number; label: string }) {
  const { t } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 2, flex: 1 }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 21, color: t.ink }}>{value}</Text>
      <Text style={{ fontFamily: fonts.body, fontSize: 11, color: t.soft, textAlign: 'center' }}>{label}</Text>
    </View>
  );
}
