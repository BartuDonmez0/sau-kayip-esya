import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';

import { LuggageTag } from '@/components/icons';
import { Button, Eyebrow, Field, Heading, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { colors, fonts, space } from '@/lib/constants';
import { notify } from '@/lib/notify';
import { useLayout } from '@/lib/responsive';

export default function Login() {
  const { signIn } = useAuth();
  const { compact } = useLayout();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (!email.trim() || !password) return notify('E-posta ve şifreni yaz');
    setLoading(true);
    try {
      const res = await api.login(email.trim(), password);
      await signIn(res.token, res.user);
    } catch (e: any) {
      notify('Giriş yapılamadı', e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen top center>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
          <View style={{ flex: 1, gap: space.md }}>
            <Eyebrow>Sakarya Üniversitesi · Kayıp Eşya</Eyebrow>
            <Heading size={compact ? 34 : 40}>
              Kaybolan her şey{' '}
              <Text style={{ fontFamily: fonts.italic, color: colors.lost }}>birine</Text> aittir.
            </Heading>
          </View>
          <View style={{ transform: [{ rotate: '9deg' }], marginTop: -6 }}>
            <LuggageTag width={compact ? 64 : 84} color={colors.lost} />
          </View>
        </View>

        <View style={{ gap: compact ? space.lg : space.xl }}>
          <Field label="Üniversite e-postası" value={email} onChangeText={setEmail} autoCapitalize="none"
            autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username"
            placeholder="ad.soyad@ogr.sakarya.edu.tr" returnKeyType="next" />
          <Field label="Şifre" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password"
            textContentType="password" returnKeyType="go" onSubmitEditing={submit} />
          <Button title="Giriş yap  →" onPress={submit} loading={loading} />
          <Link href="/register" style={{ fontFamily: fonts.medium, color: colors.ink, textDecorationLine: 'underline', textAlign: 'center', paddingVertical: space.sm }}>
            Hesabın yok mu? Kayıt ol
          </Link>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
