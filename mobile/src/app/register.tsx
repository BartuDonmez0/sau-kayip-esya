import { useState } from 'react';
import { Text, View } from 'react-native';

import { Button, Eyebrow, Field, s, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { colors, fonts } from '@/lib/constants';
import { notify } from '@/lib/notify';

export default function Register() {
  const { signIn } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit() {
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
    <Screen>
      <View style={{ gap: 8 }}>
        <Eyebrow>Yeni kayıt</Eyebrow>
        <Text style={s.title}>
          Hesap <Text style={{ fontFamily: fonts.italic, color: colors.navy }}>oluştur.</Text>
        </Text>
      </View>
      <View style={{ gap: 18 }}>
        <Field label="Ad soyad" value={fullName} onChangeText={setFullName} autoComplete="name" />
        <Field label="Üniversite e-postası" value={email} onChangeText={setEmail} autoCapitalize="none"
          keyboardType="email-address" placeholder="ad.soyad@ogr.sakarya.edu.tr" />
        <Field label="Telefon" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="isteğe bağlı" />
        <Field label="Şifre" value={password} onChangeText={setPassword} secureTextEntry hint="En az 8 karakter" />
        <Button title="Kayıt ol  →" onPress={submit} loading={loading} />
      </View>
    </Screen>
  );
}
