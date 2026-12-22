import { useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { fonts, space } from '@/lib/constants';
import { useTheme } from '@/lib/theme';

/**
 * Teslim kodu (çift onaydan sonra).
 * Sahip kodu görür ve buluşmada bulan kişiye söyler; bulan kişi kodu girince teslim kesinleşir.
 * Böylece "teslim edildi" ancak iki taraf yüz yüze buluşunca işaretlenebilir.
 */
export function OwnerCode({ code }: { code: string }) {
  const { t } = useTheme();
  return (
    <View style={{ paddingHorizontal: space.md, paddingTop: 10, gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: fonts.semi, fontSize: 13.5, color: t.ink }}>Teslim kodun</Text>
          <Text style={{ fontFamily: fonts.body, fontSize: 12.5, lineHeight: 17, color: t.soft }}>
            Eşyayı elinde gördükten sonra bulan kişiye söyle. Kodu girince teslim tamamlanır.
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 4 }} accessibilityLabel={`Teslim kodu ${code.split('').join(' ')}`}>
          {code.split('').map((d, i) => (
            <View key={i} style={{ width: 30, height: 40, borderRadius: 8, backgroundColor: t.foundSoft, borderWidth: 1, borderColor: t.found,
              alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.bold, fontSize: 20, color: t.foundInk }}>{d}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

export function FinderCodeEntry({ busy, onSubmit }: { busy: boolean; onSubmit: (code: string) => void }) {
  const { t } = useTheme();
  const [code, setCode] = useState('');
  const ready = /^\d{4}$/.test(code);
  return (
    <View style={{ paddingHorizontal: space.md, paddingTop: 10, gap: 6 }}>
      <Text style={{ fontFamily: fonts.semi, fontSize: 13.5, color: t.ink }}>Eşyayı teslim ettin mi?</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <TextInput value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad"
          maxLength={4} placeholder="Sahibin söylediği kod" placeholderTextColor={t.placeholder} accessibilityLabel="Teslim kodu"
          onSubmitEditing={() => ready && onSubmit(code)}
          style={{ flex: 1, height: 40, borderRadius: 20, borderWidth: 1, borderColor: t.rule, backgroundColor: t.bg, paddingHorizontal: 14,
            fontFamily: code ? fonts.bold : fonts.body, fontSize: code ? 18 : 14, letterSpacing: code ? 6 : 0, color: t.ink }} />
        <Pressable onPress={() => onSubmit(code)} disabled={!ready || busy} accessibilityRole="button" style={({ pressed }) => ({
          height: 40, paddingHorizontal: 16, borderRadius: 20, justifyContent: 'center', backgroundColor: ready ? t.found : t.rule,
          opacity: busy ? 0.5 : pressed ? 0.8 : 1,
        })}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: '#FFFFFF' }}>Teslimi tamamla</Text>
        </Pressable>
      </View>
    </View>
  );
}
