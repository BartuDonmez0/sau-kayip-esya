import { ReactNode, useEffect, useRef } from 'react';
import {
  ActivityIndicator, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle,
} from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SealIcon } from '@/components/icons';
import { colors, fonts, space, TOUCH } from '@/lib/constants';
import { CONTENT_MAX, useLayout } from '@/lib/responsive';

/**
 * Tüm ekranların kabı.
 * - `top`: üstte başlık çubuğu olmayan ekranlar (sekmeler, giriş) çentik/durum çubuğu kadar aşağıdan başlar.
 * - `center`: içerik kısaysa dikeyde ortalanır (giriş, kayıt).
 * Kenar boşluğu ekran genişliğine göre; geniş ekranda (tablet, tarayıcı) içerik CONTENT_MAX ile sınırlanıp ortalanır.
 */
export function Screen({ children, refresh, top, center }: {
  children: ReactNode; refresh?: React.ReactElement<any>; top?: boolean; center?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { gutter } = useLayout();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={[
        s.screen,
        { paddingTop: (top ? insets.top : 0) + space.xl, paddingHorizontal: gutter, paddingBottom: insets.bottom + space.xxl * 2 },
        center && { flexGrow: 1, justifyContent: 'center' },
      ]}
      keyboardShouldPersistTaps="handled" refreshControl={refresh}>
      <View style={{ width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center', gap: space.xl }}>{children}</View>
    </ScrollView>
  );
}

/** Ekrana göre ölçeklenen serif başlık. */
export function Heading({ children, size = 28 }: { children: ReactNode; size?: number }) {
  const { fs } = useLayout();
  const f = fs(size);
  return <Text style={{ fontFamily: fonts.display, fontSize: f, lineHeight: Math.round(f * 1.08), color: colors.ink }}>{children}</Text>;
}

/** Küçük harf aralıklı etiket: "01 — FOTOĞRAF" */
export function Eyebrow({ children, color = colors.inkSoft }: { children: ReactNode; color?: string }) {
  return <Text style={[s.eyebrow, { color }]}>{children}</Text>;
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'solid' | 'ghost';
  color?: string;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
};

/** Sert gölgeli düz buton; basınca gölgeye oturur. */
export function Button({ title, onPress, variant = 'solid', color = colors.ink, loading, disabled, style }: ButtonProps) {
  const solid = variant === 'solid';
  return (
    <View style={[{ opacity: disabled ? 0.45 : 1 }, style]}>
      {solid ? <View style={[s.buttonShadow, { backgroundColor: colors.ink }]} /> : null}
      <Pressable onPress={onPress} disabled={disabled || loading}
        style={({ pressed }) => [
          s.button,
          solid ? { backgroundColor: color, borderColor: colors.ink } : { borderColor: color, backgroundColor: 'transparent' },
          solid && pressed && { transform: [{ translateX: 3 }, { translateY: 3 }] },
          !solid && pressed && { backgroundColor: colors.paperDeep },
        ]}>
        {loading ? <ActivityIndicator color={solid ? colors.paper : color} /> : (
          <Text style={[s.buttonText, { color: solid ? colors.paper : color }]}>{title}</Text>
        )}
      </Pressable>
    </View>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: 4 }}>
      <Eyebrow>{label}</Eyebrow>
      <TextInput placeholderTextColor="#A39C8E"
        style={[s.input, props.multiline && { minHeight: 72, textAlignVertical: 'top' }]} {...props} />
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Chips({ options, value, onChange, color = colors.ink }: {
  options: { key: string; label: string; swatch?: string }[];
  value: string | null;
  onChange: (key: string) => void;
  color?: string;
}) {
  return (
    <View style={s.chips}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable key={o.key} onPress={() => onChange(o.key)}
            style={[s.chip, active && { backgroundColor: color, borderColor: color }]}>
            {o.swatch ? <View style={[s.swatch, { backgroundColor: o.swatch }]} /> : null}
            <Text style={[s.chipText, active && { color: colors.paper }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Numaralı form bölümü. */
export function Step({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, borderTopWidth: 1, borderColor: colors.ink, paddingTop: 10 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: colors.ink }}>{n}</Text>
        <Text style={{ fontFamily: fonts.displaySemi, fontSize: 20, color: colors.ink }}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

/**
 * Bagaj etiketi: solda delik, sağ kenarda delikli kesik çizgi. İlanlar ve eşleşmeler bununla gösterilir.
 */
export function Tag({ children, accent = colors.ink, style }: { children: ReactNode; accent?: string; style?: ViewStyle }) {
  return (
    <View style={[s.tag, style]}>
      <View style={[s.tagStripe, { backgroundColor: accent }]}>
        <View style={s.tagHole} />
      </View>
      <View style={s.tagBody}>{children}</View>
    </View>
  );
}

/** Eğik mürekkep damgası: eşleşme yüzdesi. */
export function ScoreStamp({ percent, size = 'lg' }: { percent: number; size?: 'sm' | 'lg' }) {
  const color = percent >= 90 ? colors.found : percent >= 70 ? '#9A6A12' : colors.inkSoft;
  const d = size === 'lg' ? 104 : 58;
  return (
    <View style={[s.stamp, { width: d, height: d, borderRadius: d / 2, borderColor: color }]}>
      <View style={[s.stampInner, { borderRadius: d / 2, borderColor: color }]}>
        <Text style={{ fontFamily: fonts.display, color, fontSize: size === 'lg' ? 30 : 17, lineHeight: size === 'lg' ? 34 : 20 }}>
          %{percent}
        </Text>
        {size === 'lg' ? <Text style={[s.eyebrow, { color, fontSize: 9, letterSpacing: 2 }]}>EŞLEŞME</Text> : null}
      </View>
    </View>
  );
}

/** Sansür bandı: gizli bilginin varlığını gösterir, içeriğini değil. */
export function Redacted({ widths = [70, 40, 90], height = 12 }: { widths?: number[]; height?: number }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {widths.map((w, i) => <View key={i} style={{ width: w, height, backgroundColor: colors.ink }} />)}
    </View>
  );
}

/** Mühürlü zarf: koyu zeminli gizli bölüm. */
export function Sealed({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={s.sealed}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <SealIcon color={colors.paper} size={14} />
        <Text style={[s.eyebrow, { color: colors.paper }]}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'success' | 'warn' }) {
  const bar = { info: colors.navy, success: colors.found, warn: colors.lost }[tone];
  return (
    <View style={[s.notice, { borderLeftColor: bar }]}>
      <Text style={{ fontFamily: fonts.body, color: colors.ink, lineHeight: 20, fontSize: 14 }}>{children}</Text>
    </View>
  );
}

/** Fotoğraf analiz edilirken üzerinde gezen tarama çizgisi. */
export function ScanLine({ height, color }: { height: number; color: string }) {
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(y, { toValue: height - 4, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(y, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [height, y]);
  return (
    <Animated.View pointerEvents="none" style={{
      position: 'absolute', left: 0, right: 0, height: 4, backgroundColor: color, opacity: 0.85,
      transform: [{ translateY: y }], shadowColor: color, shadowOpacity: 0.9, shadowRadius: 10,
    }} />
  );
}

const STEPS: [string, string[]][] = [
  ['Eşleşme', ['suggested', 'requested', 'chatting', 'approved', 'returned']],
  ['İstek', ['requested', 'chatting', 'approved', 'returned']],
  ['Sohbet', ['chatting', 'approved', 'returned']],
  ['Onay', ['approved', 'returned']],
  ['Teslim', ['returned']],
];

/** Eşleşmenin hangi aşamada olduğunu gösteren adım çizgisi. */
export function Timeline({ status }: { status: string }) {
  if (status === 'rejected') return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      {STEPS.map(([label, done], i) => {
        const on = done.includes(status);
        const next = i < STEPS.length - 1 && STEPS[i + 1][1].includes(status);
        return (
          <View key={label} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%' }}>
              <View style={{ flex: 1, height: 2, backgroundColor: i === 0 ? 'transparent' : on ? colors.found : colors.rule }} />
              <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: on ? colors.found : colors.rule, backgroundColor: on ? colors.found : colors.paper }} />
              <View style={{ flex: 1, height: 2, backgroundColor: i === STEPS.length - 1 ? 'transparent' : next ? colors.found : colors.rule }} />
            </View>
            <Text style={{ fontFamily: on ? fonts.bold : fonts.body, fontSize: 11, color: on ? colors.ink : colors.inkSoft }}>{label}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** Noktalı satırlı künye: TÜR / RENK / YER ... */
export function Facts({ rows }: { rows: [string, string | null | undefined][] }) {
  return (
    <View style={{ gap: 4 }}>
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <View key={k} style={{ flexDirection: 'row', borderBottomWidth: 1, borderColor: colors.rule, borderStyle: 'dotted', paddingBottom: 3 }}>
          <Text style={{ width: 70, fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.2, color: colors.inkSoft, textTransform: 'uppercase', paddingTop: 2 }}>{k}</Text>
          <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 14, color: colors.ink }}>{v}</Text>
        </View>
      ))}
    </View>
  );
}

export const s = StyleSheet.create({
  screen: {},
  eyebrow: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase' },
  button: { minHeight: TOUCH + 4, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonShadow: { position: 'absolute', top: 3, left: 3, right: -3, bottom: -3 },
  buttonText: { fontFamily: fonts.bold, fontSize: 15, letterSpacing: 0.4 },
  hint: { fontFamily: fonts.body, fontSize: 12, color: colors.inkSoft, lineHeight: 17 },
  input: {
    borderBottomWidth: 1.5, borderColor: colors.ink, minHeight: TOUCH, paddingVertical: space.sm, fontSize: 17,
    fontFamily: fonts.medium, color: colors.ink,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.md, minHeight: 40,
    borderWidth: 1, borderColor: colors.ink,
  },
  chipText: { fontFamily: fonts.medium, fontSize: 14, color: colors.ink },
  swatch: { width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: colors.ink },
  tag: { flexDirection: 'row', backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.ink },
  tagStripe: { width: 30, alignItems: 'center', paddingTop: 14 },
  tagHole: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.paper, borderWidth: 1.5, borderColor: colors.ink },
  tagBody: { flex: 1, padding: space.lg, gap: space.xs },
  stamp: { borderWidth: 2.5, padding: 3, transform: [{ rotate: '-12deg' }], backgroundColor: 'rgba(251,249,244,0.85)' },
  stampInner: { flex: 1, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  sealed: { backgroundColor: colors.ink, padding: space.lg, gap: space.md },
  notice: { borderLeftWidth: 4, backgroundColor: colors.paperDeep, padding: space.md },
  title: { fontFamily: fonts.display, fontSize: 28, color: colors.ink, lineHeight: 32 },
  serif: { fontFamily: fonts.displaySemi, fontSize: 19, color: colors.ink, lineHeight: 24 },
  body: { fontFamily: fonts.body, fontSize: 15, color: colors.ink, lineHeight: 21 },
  muted: { fontFamily: fonts.body, color: colors.inkSoft, fontSize: 14, lineHeight: 19 },
  // eski ad: başka ekranlar kullanıyorsa
  label: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.6, textTransform: 'uppercase', color: colors.inkSoft },
});
