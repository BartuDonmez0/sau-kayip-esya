import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';

import { LuggageTag } from '@/components/icons';
import { Button, Eyebrow, Field, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { colors, fonts, space } from '@/lib/constants';
import { notify } from '@/lib/notify';

export default function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit() {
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
      <Screen top>
        <View style={{ marginTop: space.xxl, flexDirection: 'row', justifyContent: 'space-between' }}>
          <View style={{ flex: 1, gap: 14 }}>
            <Eyebrow>Sakarya Üniversitesi · Kayıp Eşya</Eyebrow>
            <Text style={{ fontFamily: fonts.display, fontSize: 40, lineHeight: 42, color: colors.ink }}>
              Kaybolan her şey{' '}
              <Text style={{ fontFamily: fonts.italic, color: colors.lost }}>birine</Text> aittir.
            </Text>
          </View>
          <View style={{ transform: [{ rotate: '9deg' }], marginTop: -10, marginRight: -6 }}>
            <LuggageTag width={84} color={colors.lost} />
          </View>
        </View>

        <View style={{ gap: 18 }}>
          <Field label="Üniversite e-postası" value={email} onChangeText={setEmail} autoCapitalize="none"
            keyboardType="email-address" autoComplete="email" placeholder="ad.soyad@ogr.sakarya.edu.tr" />
          <Field label="Şifre" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
          <Button title="Giriş yap  →" onPress={submit} loading={loading} />
          <Link href="/register" style={{ fontFamily: fonts.medium, color: colors.ink, textDecorationLine: 'underline', textAlign: 'center' }}>
            Hesabın yok mu? Kayıt ol
          </Link>
        </View>

      </Screen>
    </KeyboardAvoidingView>
  );
}
