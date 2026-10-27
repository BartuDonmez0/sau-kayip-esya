import { ReactNode } from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle,
} from 'react-native';

import { colors } from '@/lib/constants';

export function Screen({ children }: { children: ReactNode }) {
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={s.screen} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

type ButtonProps = {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'danger';
  color?: string;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
};

export function Button({ title, onPress, variant = 'primary', color = colors.primary, loading, disabled, style }: ButtonProps) {
  const filled = variant !== 'outline';
  const bg = variant === 'danger' ? colors.danger : color;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        s.button,
        filled ? { backgroundColor: bg } : { borderWidth: 1.5, borderColor: color },
        (pressed || disabled) && { opacity: 0.6 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={filled ? '#fff' : color} />
      ) : (
        <Text style={[s.buttonText, { color: filled ? '#fff' : color }]}>{title}</Text>
      )}
    </Pressable>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput placeholderTextColor={colors.muted} style={[s.input, props.multiline && { minHeight: 84, textAlignVertical: 'top' }]} {...props} />
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Chips({ options, value, onChange, color = colors.primary }: {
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
            <Text style={[s.chipText, active && { color: '#fff' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>{title}</Text>
      {children}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[s.card, style]}>{children}</View>;
}

export function ScoreBadge({ percent }: { percent: number }) {
  const color = percent >= 90 ? colors.found : percent >= 70 ? '#B45309' : colors.muted;
  return (
    <View style={[s.badge, { borderColor: color }]}>
      <Text style={[s.badgeText, { color }]}>%{percent}</Text>
    </View>
  );
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'success' | 'warn' }) {
  const map = {
    info: [colors.primarySoft, colors.primary],
    success: [colors.foundSoft, colors.found],
    warn: [colors.lostSoft, colors.lost],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[s.notice, { backgroundColor: bg }]}>
      <Text style={{ color: fg, lineHeight: 20 }}>{children}</Text>
    </View>
  );
}

export const s = StyleSheet.create({
  screen: { padding: 16, gap: 16, paddingBottom: 48 },
  button: { height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { fontSize: 16, fontWeight: '600' },
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  hint: { fontSize: 12, color: colors.muted },
  input: {
    borderWidth: 1, borderColor: colors.border, borderRadius: 10, backgroundColor: colors.card,
    paddingHorizontal: 12, paddingVertical: 12, fontSize: 16, color: colors.text,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8,
    borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card,
  },
  chipText: { fontSize: 14, color: colors.text },
  swatch: { width: 14, height: 14, borderRadius: 7, borderWidth: 1, borderColor: colors.border },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.border, gap: 6 },
  badge: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  badgeText: { fontWeight: '700', fontSize: 14 },
  notice: { borderRadius: 10, padding: 12 },
  title: { fontSize: 22, fontWeight: '700', color: colors.text },
  muted: { color: colors.muted, fontSize: 14 },
});
