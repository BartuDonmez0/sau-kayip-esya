import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Chips, Toggle } from '@/components/ui';
import { ReportReason } from '@/lib/api';
import { fonts, space } from '@/lib/constants';
import { useTheme } from '@/lib/theme';

const REASONS: { key: ReportReason; label: string }[] = [
  { key: 'fake_claim', label: 'Eşya onun değil gibi' },
  { key: 'harassment', label: 'Kaba / rahatsız edici' },
  { key: 'spam', label: 'Spam / dolandırıcılık' },
  { key: 'other', label: 'Başka bir şey' },
];

/**
 * Sohbetteki karşı tarafı yönetime bildirme; istenirse sohbet de kapanır (engelle).
 * Modal yerine ekranın üstüne binen katman: web'de telefon çerçevesinin içinde kalsın diye.
 * Ekranın en son çocuğu olarak yerleştirilmeli.
 */
export default function ReportSheet({ visible, busy, onClose, onSubmit }: {
  visible: boolean; busy: boolean; onClose: () => void;
  onSubmit: (data: { reason: ReportReason; note: string; block: boolean }) => void;
}) {
  const { t } = useTheme();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [block, setBlock] = useState(true);
  if (!visible) return null;
  return (
    <View style={[StyleSheet.absoluteFill, { zIndex: 20 }]}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} accessibilityLabel="Kapat" />
      <View style={{ backgroundColor: t.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: space.lg, gap: space.md,
        paddingBottom: space.xxl, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
        <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.rule }} />
        <Text style={{ fontFamily: fonts.semi, fontSize: 18, color: t.ink }}>Şikayet et</Text>
        <Text style={{ fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19, color: t.soft }}>
          Bildirimin yönetime gider; karşı taraf kimin şikayet ettiğini görmez.
        </Text>
        <Chips value={reason} onChange={(k) => setReason(k as ReportReason)} color={t.danger} options={REASONS} />
        <TextInput value={note} onChangeText={setNote} multiline maxLength={500} placeholder="İstersen kısaca anlat (isteğe bağlı)"
          placeholderTextColor={t.placeholder}
          style={{ minHeight: 70, borderWidth: 1, borderColor: t.rule, borderRadius: 12, padding: 12, backgroundColor: t.bg,
            fontFamily: fonts.body, fontSize: 14.5, color: t.ink, textAlignVertical: 'top' }} />
        <Pressable onPress={() => setBlock(!block)} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }} accessibilityRole="switch"
          accessibilityState={{ checked: block }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: t.ink }}>Sohbeti de kapat (engelle)</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 12.5, color: t.soft }}>İlanın aramaya devam eder.</Text>
          </View>
          <Toggle on={block} />
        </Pressable>
        <Button big title="Şikayeti gönder" color={t.danger} loading={busy} disabled={!reason}
          onPress={() => reason && onSubmit({ reason, note: note.trim(), block })} />
      </View>
    </View>
  );
}
