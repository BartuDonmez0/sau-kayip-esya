import { Href, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';

import { HandIcon, LensIcon } from '@/components/icons';
import ItemTag from '@/components/ItemTag';
import { Eyebrow, Notice, s, Screen } from '@/components/ui';
import { api, Item } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { colors, fonts, space, todayStamp } from '@/lib/constants';

export default function Home() {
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

  // Ana sayfada yalnız eşleşmesi olan ilanlar; tam liste "İlanlarım"da.
  const withMatches = items.filter((i) => i.match_count > 0 && i.status !== 'closed').slice(0, 3);

  return (
    <Screen top refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <View style={{ gap: space.sm }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Eyebrow>{todayStamp()}</Eyebrow>
          <Pressable onPress={signOut} hitSlop={12}><Eyebrow color={colors.ink}>Çıkış</Eyebrow></Pressable>
        </View>
        <Text style={s.title}>
          Merhaba <Text style={{ fontFamily: fonts.italic }}>{user?.full_name.split(' ')[0]}</Text>.
        </Text>
      </View>

      <TornTicket />

      {error ? <Notice tone="warn">{error}</Notice> : null}

      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', borderBottomWidth: 1.5, borderColor: colors.ink, paddingBottom: 6 }}>
        <Text style={s.serif}>Son eşleşmeler</Text>
        <Pressable onPress={() => router.push('/ilanlarim' as Href)} hitSlop={12}><Eyebrow color={colors.ink}>Tümü →</Eyebrow></Pressable>
      </View>

      {withMatches.length === 0 && !loading ? <Text style={s.muted}>Henüz eşleşme yok.</Text> : null}
      {withMatches.map((it) => <ItemTag key={it.id} item={it} />)}
    </Screen>
  );
}

/** Ortadan delikli çizgiyle ikiye ayrılmış bilet: solda Kaybettim, sağda Buldum. */
function TornTicket() {
  return (
    <View style={{ flexDirection: 'row', borderWidth: 1.5, borderColor: colors.ink, height: 150 }}>
      <Half color={colors.lost} label="Kaybettim" icon={<LensIcon color={colors.paper} size={28} />} onPress={() => router.push('/kaybettim')} />
      <View style={{ width: 0, borderLeftWidth: 1.5, borderStyle: 'dashed', borderColor: colors.paper }} />
      <View style={[notch, { top: -9 }]} />
      <View style={[notch, { bottom: -9 }]} />
      <Half color={colors.found} label="Buldum" icon={<HandIcon color={colors.paper} size={28} />} onPress={() => router.push('/buldum')} />
    </View>
  );
}

const notch = {
  position: 'absolute' as const, left: '50%' as const, marginLeft: -9, width: 18, height: 18, borderRadius: 9,
  backgroundColor: colors.paper, borderWidth: 1.5, borderColor: colors.ink,
};

function Half({ color, label, icon, onPress }: { color: string; label: string; icon: React.ReactNode; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flex: 1, backgroundColor: color, padding: space.lg, justifyContent: 'space-between', opacity: pressed ? 0.85 : 1 })}>
      {icon}
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.display, fontSize: 24, color: colors.paper }}>{label}</Text>
    </Pressable>
  );
}
