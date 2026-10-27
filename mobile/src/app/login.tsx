import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { LuggageTag } from '@/components/icons';
import { Button, Eyebrow, Field, Heading, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fonts, space } from '@/lib/constants';
import { notify } from '@/lib/notify';
import { useLayout } from '@/lib/responsive';
import { useTheme } from '@/lib/theme';

export default function Login() {
  const { signIn } = useAuth();
  const { compact } = useLayout();
  const { t } = useTheme();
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
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: t.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen top center gap={space.xxl}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
          <View style={{ flex: 1, gap: space.md }}>
            <Eyebrow>Sakarya Üniversitesi · Kayıp Eşya</Eyebrow>
            <Heading size={compact ? 30 : 34}>Kaybolan her şey birine aittir.</Heading>
          </View>
          <View style={{ transform: [{ rotate: '9deg' }], marginTop: -6 }}>
            <LuggageTag width={compact ? 60 : 76} color={t.lost} />
          </View>
        </View>

        <View style={{ gap: compact ? space.md : space.lg }}>
          <Field label="Üniversite e-postası" value={email} onChangeText={setEmail} autoCapitalize="none"
            autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username"
            placeholder="ad.soyad@ogr.sakarya.edu.tr" returnKeyType="next" />
          <Field label="Şifre" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password"
            textContentType="password" returnKeyType="go" onSubmitEditing={submit} />
          <Button big title="Giriş yap  →" onPress={submit} loading={loading} />
          <Link href="/register" style={{ fontFamily: fonts.semi, fontSize: 14, color: t.accent, textAlign: 'center', paddingVertical: space.sm }}>
            Hesabın yok mu? Kayıt ol
          </Link>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
