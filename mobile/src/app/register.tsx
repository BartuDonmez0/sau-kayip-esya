import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';

import { Button, Eyebrow, Field, Heading, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { colors, fonts, space } from '@/lib/constants';
import { notify } from '@/lib/notify';
import { useLayout } from '@/lib/responsive';

export default function Register() {
  const { signIn } = useAuth();
  const { compact } = useLayout();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (fullName.trim().length < 2) return notify('Adını ve soyadını yaz');
    if (password.length < 8) return notify('Şifre en az 8 karakter olmalı');
    setLoading(true);
    try {
      const res = await api.register({ full_name: fullName.trim(), email: email.trim(), password, phone: phone.trim() || undefined });
      await signIn(res.token, res.user);
    } catch (e: any) {
      notify('Kayıt olunamadı', e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen center>
        <View style={{ gap: space.sm }}>
          <Eyebrow>Yeni hesap</Eyebrow>
          <Heading size={compact ? 30 : 34}>
            Hesap <Text style={{ fontFamily: fonts.italic, color: colors.navy }}>oluştur.</Text>
          </Heading>
        </View>
        <View style={{ gap: compact ? space.lg : space.xl }}>
          <Field label="Ad soyad" value={fullName} onChangeText={setFullName} autoComplete="name" textContentType="name" />
          <Field label="Üniversite e-postası" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false}
            keyboardType="email-address" textContentType="emailAddress" placeholder="ad.soyad@ogr.sakarya.edu.tr" />
          <Field label="Telefon" value={phone} onChangeText={setPhone} keyboardType="phone-pad" textContentType="telephoneNumber" placeholder="isteğe bağlı" />
          <Field label="Şifre" value={password} onChangeText={setPassword} secureTextEntry textContentType="newPassword"
            hint="En az 8 karakter" returnKeyType="go" onSubmitEditing={submit} />
          <Button title="Kayıt ol  →" onPress={submit} loading={loading} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
