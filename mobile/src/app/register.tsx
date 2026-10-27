import { useState } from 'react';
import { Text } from 'react-native';

import { Button, Field, s, Screen } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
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
      <Text style={s.muted}>Yalnız Sakarya Üniversitesi e-postasıyla kayıt olunabilir.</Text>
      <Field label="Ad soyad" value={fullName} onChangeText={setFullName} autoComplete="name" />
      <Field label="Üniversite e-postası" value={email} onChangeText={setEmail} autoCapitalize="none"
        keyboardType="email-address" placeholder="ad.soyad@ogr.sakarya.edu.tr" />
      <Field label="Telefon (isteğe bağlı)" value={phone} onChangeText={setPhone} keyboardType="phone-pad"
        hint="Yalnız eşleşme onaylanınca karşı tarafa gösterilir." />
      <Field label="Şifre" value={password} onChangeText={setPassword} secureTextEntry hint="En az 8 karakter" />
      <Button title="Kayıt ol" onPress={submit} loading={loading} />
    </Screen>
  );
}
