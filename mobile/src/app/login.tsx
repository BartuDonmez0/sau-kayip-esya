import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';

import { Button, Field, s, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { colors } from '@/lib/constants';
import { notify } from '@/lib/notify';

// Jüri demosu: backend SEED_DEMO ile oluşturulan hesaplar. Kapatmak için EXPO_PUBLIC_DEMO=0.
const DEMO_ENABLED = process.env.EXPO_PUBLIC_DEMO !== '0';
const DEMO_PASSWORD = 'Demo12345';
const DEMO_ACCOUNTS = [
  { label: 'Kaybeden (Ayşe)', email: 'ayse.kaya@ogr.sakarya.edu.tr' },
  { label: 'Bulan (Elif)', email: 'bulan@ogr.sakarya.edu.tr' },
];

export default function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(demoEmail?: string) {
    setLoading(true);
    try {
      const res = demoEmail ? await api.login(demoEmail, DEMO_PASSWORD) : await api.login(email.trim(), password);
      await signIn(res.token, res.user);
    } catch (e: any) {
      notify('Giriş yapılamadı', e.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ marginTop: 72, marginBottom: 16, gap: 6 }}>
          <Text style={{ fontSize: 30, fontWeight: '800', color: colors.primary }}>SAÜ Kayıp Eşya</Text>
          <Text style={s.muted}>Kampüste kaybolan eşyalar, sahibine güvenle dönsün.</Text>
        </View>
        <Field label="Üniversite e-postası" value={email} onChangeText={setEmail} autoCapitalize="none"
          keyboardType="email-address" autoComplete="email" placeholder="ad.soyad@ogr.sakarya.edu.tr" />
        <Field label="Şifre" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
        <Button title="Giriş yap" onPress={() => submit()} loading={loading} />
        <Link href="/register" style={{ color: colors.primary, textAlign: 'center', fontWeight: '600', padding: 8 }}>
          Hesabın yok mu? Kayıt ol
        </Link>
        {DEMO_ENABLED ? (
          <View style={{ gap: 10, marginTop: 8 }}>
            <Text style={[s.muted, { textAlign: 'center' }]}>Demo hesabıyla dene</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {DEMO_ACCOUNTS.map((d) => (
                <Button key={d.email} title={d.label} variant="outline" disabled={loading}
                  onPress={() => submit(d.email)} style={{ flex: 1 }} />
              ))}
            </View>
          </View>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
