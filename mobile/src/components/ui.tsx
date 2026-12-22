import { router } from 'expo-router';
import { Children, ReactNode, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackIcon, GearIcon, SealIcon } from '@/components/icons';
import { fonts, space, TOUCH } from '@/lib/constants';
import { CONTENT_MAX, useLayout } from '@/lib/responsive';
import { Palette, scoreColor, useTheme } from '@/lib/theme';

/** Türkçe büyük harf (i → İ, ı → I). CSS textTransform ve toUpperCase bunu yanlış yapar. */
export const caps = (s: string) => s.replace(/i/g, 'İ').replace(/ı/g, 'I').toUpperCase();

/** Temaya göre metin stilleri. Etiket metinleri caps() ile büyütülür. */
export function useStyles() {
  const { t } = useTheme();
  return useMemo(() => StyleSheet.create({
    eyebrow: { fontFamily: fonts.semi, fontSize: 11, letterSpacing: 1.4, color: t.soft },
    title: { fontFamily: fonts.semi, fontSize: 18, lineHeight: 22, letterSpacing: -0.3, color: t.ink },
    body: { fontFamily: fonts.body, fontSize: 15, lineHeight: 21, color: t.ink },
    medium: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: t.ink },
    muted: { fontFamily: fonts.body, fontSize: 13, lineHeight: 18, color: t.soft },
    note: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 18, color: t.soft },
    link: { fontFamily: fonts.semi, fontSize: 13, color: t.accent },
  }), [t]);
}

/**
 * Tüm ekranların kabı. `header` sabit kalır, altındaki içerik kayar.
 * Başlığı olmayan ekranlar (`top`) çentik kadar aşağıdan başlar; `center` kısa içeriği dikeyde ortalar.
 * Geniş ekranda (tablet, tarayıcı) içerik CONTENT_MAX ile sınırlanıp ortalanır.
 */
export function Screen({ children, refresh, header, top, center, gap = space.md }: {
  children: ReactNode; refresh?: React.ReactElement<any>; header?: ReactNode; top?: boolean; center?: boolean; gap?: number;
}) {
  const insets = useSafeAreaInsets();
  const { gutter } = useLayout();
  const { t } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: t.bg }}>
      {header ? (
        <View style={{ paddingTop: insets.top, paddingHorizontal: gutter }}>
          <View style={{ width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center' }}>{header}</View>
        </View>
      ) : null}
      <ScrollView style={{ flex: 1 }}
        contentContainerStyle={[
          { paddingTop: header ? 0 : (top ? insets.top : 0) + space.xl, paddingHorizontal: gutter, paddingBottom: space.xxl },
          center && { flexGrow: 1, justifyContent: 'center' },
        ]}
        keyboardShouldPersistTaps="handled" refreshControl={refresh}>
        <View style={{ width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center', gap }}>{children}</View>
      </ScrollView>
    </View>
  );
}

/** Ekran başlığı: üstte küçük etiket, büyük başlık; solda geri oku, sağda ayarlar. */
export function Header({ title, eyebrow, eyebrowColor, back, gear }: {
  title: string; eyebrow?: string; eyebrowColor?: string; back?: boolean; gear?: boolean;
}) {
  const { t } = useTheme();
  const st = useStyles();
  const { fs } = useLayout();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md, paddingTop: 14, paddingBottom: 20 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 }}>
        {back ? (
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} hitSlop={8} accessibilityRole="button" accessibilityLabel="Geri"
            style={{ width: TOUCH, height: TOUCH, marginLeft: -12, alignItems: 'center', justifyContent: 'center' }}>
            <BackIcon color={t.ink} />
          </Pressable>
        ) : null}
        <View style={{ gap: 6, flex: 1, minWidth: 0 }}>
          {eyebrow ? <Text style={[st.eyebrow, eyebrowColor ? { color: eyebrowColor } : null]}>{caps(eyebrow)}</Text> : null}
          <Text numberOfLines={1} adjustsFontSizeToFit accessibilityRole="header"
            style={{ fontFamily: fonts.semi, fontSize: fs(26), lineHeight: Math.round(fs(26) * 1.1), letterSpacing: -0.3, color: t.ink }}>
            {title}
          </Text>
        </View>
      </View>
      {gear ? (
        <Pressable onPress={() => router.push('/ayarlar')} accessibilityRole="button" accessibilityLabel="Ayarlar"
          style={({ pressed }) => ({ width: TOUCH, height: TOUCH, borderRadius: 16, borderWidth: 1, borderColor: t.rule,
            alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
          <GearIcon color={t.ink} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Ekrana göre ölçeklenen başlık. */
export function Heading({ children, size = 26 }: { children: ReactNode; size?: number }) {
  const { fs } = useLayout();
  const { t } = useTheme();
  const f = fs(size);
  return <Text style={{ fontFamily: fonts.semi, fontSize: f, lineHeight: Math.round(f * 1.12), letterSpacing: -0.3, color: t.ink }}>{children}</Text>;
}

/** Küçük harf aralıklı etiket: "BAŞLIK", "KAYIP · #0012" */
export function Eyebrow({ children, color }: { children: ReactNode; color?: string }) {
  const st = useStyles();
  const parts = Children.toArray(children);
  const plain = parts.every((p) => typeof p === 'string' || typeof p === 'number');
  return <Text style={[st.eyebrow, color ? { color } : null]}>{plain ? caps(parts.join('')) : children}</Text>;
}

/** "Son eşleşmeler ...... Tümü" */
export function SectionHead({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  const { t } = useTheme();
  const st = useStyles();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 10 }}>
      <Text style={{ fontFamily: fonts.semi, fontSize: 19, letterSpacing: -0.3, flexShrink: 1, color: t.ink }}>{title}</Text>
      {action ? <Pressable onPress={onAction} accessibilityRole="button" accessibilityLabel={action} style={{ minHeight: TOUCH, justifyContent: 'center', paddingHorizontal: 4 }}><Text style={st.link}>{action}</Text></Pressable> : null}
    </View>
  );
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'solid' | 'ghost';
  color?: string;
  textColor?: string;
  loading?: boolean;
  disabled?: boolean;
  big?: boolean;
  style?: ViewStyle;
};

/** Yuvarlak köşeli düz buton. `ghost`: renkli çerçeve, şeffaf zemin. */
export function Button({ title, onPress, variant = 'solid', color, textColor, loading, disabled, big, style }: ButtonProps) {
  const { t } = useTheme();
  const solid = variant === 'solid';
  const c = color ?? t.accent;
  const fg = textColor ?? (solid ? (c === t.accent ? t.onAccent : t.onSolid) : c);
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} accessibilityRole="button" accessibilityState={{ disabled: !!disabled || !!loading, busy: !!loading }} accessibilityLabel={title}
      style={({ pressed }) => [
        {
          minHeight: big ? TOUCH + 8 : TOUCH, borderRadius: 16, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, paddingVertical: 12,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
        solid ? { backgroundColor: c } : { borderWidth: 1, borderColor: c, backgroundColor: t.card },
        style,
      ]}>
      {loading ? <ActivityIndicator color={fg} /> : (
        <Text style={{ fontFamily: big ? fonts.bold : fonts.semi, fontSize: big ? 16 : 15, lineHeight: 21, textAlign: 'center', color: fg }}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  const { t } = useTheme();
  const st = useStyles();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontFamily: fonts.semi, fontSize: 13, color: t.ink }}>{label}</Text>
      <TextInput placeholderTextColor={t.placeholder} {...props} accessibilityLabel={props.accessibilityLabel ?? label}
        onFocus={(event) => { setFocused(true); props.onFocus?.(event); }}
        onBlur={(event) => { setFocused(false); props.onBlur?.(event); }}
        style={[{
          borderWidth: 1, borderColor: focused ? t.accent : t.rule, borderRadius: 14, backgroundColor: t.card, color: t.ink,
          fontFamily: fonts.medium, fontSize: 16, paddingHorizontal: 14, paddingVertical: 12, minHeight: TOUCH + 4,
        }, props.multiline && { minHeight: 76, paddingVertical: 12, textAlignVertical: 'top' }, props.style]} />
      {hint ? <Text style={st.note}>{hint}</Text> : null}
    </View>
  );
}

export function Chips({ options, value, onChange, color, activeText }: {
  options: { key: string; label: string; swatch?: string }[];
  value: string | null;
  onChange: (key: string) => void;
  color?: string;
  activeText?: string;
}) {
  const { t } = useTheme();
  const c = color ?? t.accent;
  const on = activeText ?? (c === t.accent ? t.onAccent : t.onSolid);
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable key={o.key} onPress={() => onChange(o.key)} accessibilityRole="radio" accessibilityState={{ checked: active }} accessibilityLabel={o.label}
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, minHeight: TOUCH, borderRadius: 14,
              borderWidth: 1, borderColor: active ? c : t.rule, backgroundColor: active ? c : t.card,
            }}>
            {o.swatch ? <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 1, borderColor: t.rule, backgroundColor: o.swatch }} /> : null}
            <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: active ? on : t.ink }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Numaralı form bölümü: ince çizgi, "01  Fotoğraf". */
export function Step({ n, title, children }: { n: string; title: string; children: ReactNode }) {
  const { t } = useTheme();
  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 6 }}>
        <View style={{ width: 32, height: 32, borderRadius: 11, backgroundColor: t.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontFamily: fonts.bold, fontSize: 12, color: t.accent }}>{n}</Text></View>
        <Text style={{ fontFamily: fonts.semi, fontSize: 19, color: t.ink }}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

/** Düz kart: beyaz yüzey, 1 px çerçeve, gölgesiz. */
export function Card({ children, style, onPress }: { children: ReactNode; style?: ViewStyle; onPress?: () => void }) {
  const { t } = useTheme();
  const base: ViewStyle = { backgroundColor: t.card, borderWidth: 1, borderColor: t.rule, borderRadius: 18, padding: 16, gap: space.xs };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [base, style, pressed && { opacity: 0.85 }]}>{children}</Pressable>;
}

/** Eşleşme yüzdesi: ince halka. */
export function ScoreRing({ percent, size = 52 }: { percent: number; size?: number }) {
  const { t } = useTheme();
  const color = scoreColor(t, percent);
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={t.rule} strokeWidth={4} />
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={4} strokeLinecap="round"
          strokeDasharray={`${((percent / 100) * c).toFixed(1)} ${c.toFixed(1)}`} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={{ fontFamily: fonts.bold, fontSize: size >= 80 ? 22 : 14, color }}>%{percent}</Text>
        {size >= 80 ? <Text style={{ fontFamily: fonts.semi, fontSize: 9, letterSpacing: 1.2, color: t.soft }}>EŞLEŞME</Text> : null}
      </View>
    </View>
  );
}

/** Sansür bandı: gizli bilginin varlığını gösterir, içeriğini değil. */
export function Redacted({ widths = [70, 40, 90], height = 10, color }: { widths?: number[]; height?: number; color?: string }) {
  const { t } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
      {widths.map((w, i) => <View key={i} style={{ width: w, height, backgroundColor: color ?? t.ink }} />)}
    </View>
  );
}

/** Gizli bölüm: koyu lacivert kutu, kilit simgesi. */
export function Sealed({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTheme();
  return (
    <View style={{ backgroundColor: t.seal, borderRadius: 12, padding: 14, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <SealIcon color={t.onSeal} size={14} />
        <Text style={{ fontFamily: fonts.semi, fontSize: 11, letterSpacing: 1.2, color: t.onSeal }}>{caps(title)}</Text>
      </View>
      {children}
    </View>
  );
}

/** Gizli kutunun içindeki metin ve giriş alanı stili. */
export const sealText = (t: Palette) => ({ fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: t.onSeal });
export const sealInput = (t: Palette) => ({
  ...sealText(t), minHeight: 64, textAlignVertical: 'top' as const, borderBottomWidth: 1, borderColor: t.sealRule, paddingVertical: 6,
});

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'success' | 'warn' }) {
  const { t } = useTheme();
  const bar = { info: t.accent, success: t.found, warn: t.lost }[tone];
  return (
    <View style={{ borderLeftWidth: 3, borderLeftColor: bar, backgroundColor: t.card, borderRadius: 12, padding: space.md,
      borderWidth: 1, borderColor: t.rule }}>
      <Text style={{ fontFamily: fonts.body, color: t.ink, lineHeight: 20, fontSize: 14 }}>{children}</Text>
    </View>
  );
}

/** Fotoğraf analiz edilirken üzerinde gezen tarama çizgisi. */
export function ScanLine({ height, color }: { height: number; color: string }) {
  const [y] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(y, { toValue: height - 3, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(y, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [height, y]);
  return (
    <Animated.View pointerEvents="none" style={{
      position: 'absolute', left: 0, right: 0, height: 3, backgroundColor: color,
      transform: [{ translateY: y }], shadowColor: color, shadowOpacity: 0.9, shadowRadius: 10,
    }} />
  );
}

/** Künye: TÜR / RENK / YER ... */
export function Facts({ rows }: { rows: [string, string | null | undefined][] }) {
  const { t } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      {rows.filter(([, v]) => v).map(([k, v]) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={{ width: 70, fontFamily: fonts.semi, fontSize: 11, letterSpacing: 1, color: t.soft }}>{caps(k)}</Text>
          <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 14, color: t.ink }}>{v}</Text>
        </View>
      ))}
    </View>
  );
}

/** Açma/kapama anahtarı (yalnız görünüm; dokunma satırda). */
export function Toggle({ on }: { on: boolean }) {
  const { t } = useTheme();
  return (
    <View style={{ width: 46, height: 28, borderRadius: 14, backgroundColor: on ? t.accent : t.trackOff }}>
      <View style={{ position: 'absolute', top: 3, left: on ? 21 : 3, width: 22, height: 22, borderRadius: 11,
        backgroundColor: on ? t.onAccent : '#FFFFFF' }} />
    </View>
  );
}

/** Ayarlar gibi gruplanmış satırlar. */
export function Rows({ children }: { children: ReactNode }) {
  const { t } = useTheme();
  return <View style={{ backgroundColor: t.card, borderWidth: 1, borderColor: t.rule, borderRadius: 12, overflow: 'hidden' }}>{children}</View>;
}

export function Row({ label, right, onPress, last, color }: {
  label: string; right?: ReactNode; onPress?: () => void; last?: boolean; color?: string;
}) {
  const { t } = useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress}
      style={({ pressed }) => ({
        minHeight: 52, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
        borderBottomWidth: last ? 0 : 1, borderColor: t.rule, backgroundColor: pressed ? t.bg : 'transparent',
      })}>
      <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: color ?? t.ink }}>{label}</Text>
      {right}
    </Pressable>
  );
}
