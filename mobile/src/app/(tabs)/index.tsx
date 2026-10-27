import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';

import { HandIcon, LensIcon } from '@/components/icons';
import { Eyebrow, Notice, s, Screen, ScoreStamp, Tag } from '@/components/ui';
import { api, Item } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { CATEGORIES, colors, fonts, formatDate, STATUS_LABELS, ticketNo, todayStamp } from '@/lib/constants';

export default function Ledger() {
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

  const waiting = items.filter((i) => i.match_count > 0 && i.status === 'open').length;

  return (
    <Screen refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <View style={{ marginTop: 28, gap: 6 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Eyebrow>{todayStamp()}</Eyebrow>
          <Pressable onPress={signOut} hitSlop={10}><Eyebrow color={colors.ink}>Çıkış</Eyebrow></Pressable>
        </View>
        <Text style={s.title}>
          Merhaba <Text style={{ fontFamily: fonts.italic }}>{user?.full_name.split(' ')[0]}</Text>.
        </Text>
        {waiting ? <Text style={s.muted}>{waiting} ilanında yeni eşleşme var.</Text> : null}
      </View>

      <TornTicket />

      {error ? <Notice tone="warn">{error}</Notice> : null}

      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', borderBottomWidth: 1.5, borderColor: colors.ink, paddingBottom: 6 }}>
        <Text style={s.serif}>Defterim</Text>
        <Eyebrow>{items.length} kayıt</Eyebrow>
      </View>

      {items.length === 0 && !loading ? (
        <Text style={s.muted}>Henüz kaydın yok.</Text>
      ) : null}

      {items.map((it) => {
        const lost = it.kind === 'lost';
        const accent = lost ? colors.lost : colors.found;
        return (
          <Pressable key={it.id} onPress={() => router.push({ pathname: '/item/[id]', params: { id: String(it.id) } })}>
            {({ pressed }) => (
              <Tag accent={accent} style={{ opacity: pressed ? 0.75 : 1 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <Eyebrow color={accent}>{lost ? 'Kayıp' : 'Buluntu'} · {ticketNo(it.id)}</Eyebrow>
                  <Eyebrow>{STATUS_LABELS[it.status]}</Eyebrow>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={s.serif}>{it.title}</Text>
                    <Text style={s.muted}>
                      {CATEGORIES[it.category]} · {it.location_name ?? 'yer yok'} · {formatDate(it.event_date)}
                    </Text>
                    <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: it.match_count ? colors.ink : colors.inkSoft, marginTop: 4 }}>
                      {it.match_count
                        ? `${it.match_count} eşleşme  →`
                        : lost ? 'Bulunanlar taranıyor…' : 'Sahibi aranıyor…'}
                    </Text>
                  </View>
                  {it.best_score !== null ? <ScoreStamp percent={Math.round(it.best_score * 100)} size="sm" /> : null}
                </View>
              </Tag>
            )}
          </Pressable>
        );
      })}
    </Screen>
  );
}

/** Ortadan delikli çizgiyle ikiye ayrılmış bilet: solda Kaybettim, sağda Buldum. */
function TornTicket() {
  return (
    <View style={{ flexDirection: 'row', borderWidth: 1.5, borderColor: colors.ink, minHeight: 150 }}>
      <Half color={colors.lost} label="Kaybettim" icon={<LensIcon color={colors.paper} size={28} />}
        onPress={() => router.push('/kaybettim')} />
      <View style={{ width: 0, borderLeftWidth: 1.5, borderStyle: 'dashed', borderColor: colors.paper }} />
      <View style={[notch, { top: -9 }]} />
      <View style={[notch, { bottom: -9 }]} />
      <Half color={colors.found} label="Buldum" icon={<HandIcon color={colors.paper} size={28} />}
        onPress={() => router.push('/buldum')} />
    </View>
  );
}

const notch = {
  position: 'absolute' as const, left: '50%' as const, marginLeft: -9, width: 18, height: 18, borderRadius: 9,
  backgroundColor: colors.paper, borderWidth: 1.5, borderColor: colors.ink,
};

function Half({ color, label, icon, onPress }: { color: string; label: string; icon: React.ReactNode; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => ({ flex: 1, backgroundColor: color, padding: 16, justifyContent: 'space-between', opacity: pressed ? 0.85 : 1 })}>
      {icon}
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.display, fontSize: 24, color: colors.paper }}>{label}</Text>
    </Pressable>
  );
}
