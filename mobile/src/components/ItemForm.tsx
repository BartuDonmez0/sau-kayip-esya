import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Image, Text, View } from 'react-native';

import { Button, Chips, Field, Notice, s, Screen, Section } from '@/components/ui';
import { api, Kind, UploadResult } from '@/lib/api';
import { CATEGORIES, colors, COLORS, isoDaysAgo, LOCATIONS } from '@/lib/constants';
import { notify } from '@/lib/notify';

const DATE_OPTIONS = [
  { key: '0', label: 'Bugün' },
  { key: '1', label: 'Dün' },
  { key: '2', label: '2 gün önce' },
  { key: '3', label: '3 gün önce' },
  { key: '7', label: '1 hafta önce' },
];

const COPY = {
  lost: {
    color: colors.lost,
    intro: 'Kaybettiğin eşyayı anlat. İlanın kimseye listelenmez; sistem bulunan eşyalarla arka planda eşleştirir ve sana skorla bildirir.',
    photo: 'Benzer bir fotoğraf varsa ekle (isteğe bağlı)',
    secretLabel: 'Gizli doğrulama bilgisi',
    secretHint: 'Kimse göremez. Kartlardaki ad-soyad, doğum tarihi, öğrenci no, içinde ne vardı... Bulunan eşyanın fotoğrafındaki yazılarla otomatik karşılaştırılır.',
    secretPlaceholder: 'Ör. Ayşe Kaya, 12.03.2004, öğrenci kartı + 2 banka kartı',
    submit: 'Kayıp ilanı ver',
  },
  found: {
    color: colors.found,
    intro: 'Eşyanın fotoğrafını net çek. Kategori, renk ve açıklama otomatik doldurulur; kartlardaki isim/tarih gibi bilgiler gizli tutulur ve yalnız eşleştirmede kullanılır.',
    photo: 'Eşyanın fotoğrafı (önerilir)',
    secretLabel: 'Gizli not (isteğe bağlı)',
    secretHint: 'Eşyada gördüğün ama paylaşmak istemediğin ayrıntılar. Sahibini doğrulamak için kullanılır, kimseye gösterilmez.',
    secretPlaceholder: 'Ör. içinde Ziraat kartı ve bir fotoğraf var',
    submit: 'Buldum ilanı ver',
  },
} as const;

export default function ItemForm({ kind }: { kind: Kind }) {
  const copy = COPY[kind];
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [upload, setUpload] = useState<UploadResult | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [category, setCategory] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState<string | null>(null);
  const [brand, setBrand] = useState('');
  const [locationName, setLocationName] = useState<string | null>(null);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [daysAgo, setDaysAgo] = useState('0');
  const [secret, setSecret] = useState('');
  const [saving, setSaving] = useState(false);

  async function pick(source: 'camera' | 'library') {
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.6 };
    let result: ImagePicker.ImagePickerResult;
    if (source === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return notify('Kamera izni gerekli');
      result = await ImagePicker.launchCameraAsync(opts);
    } else {
      result = await ImagePicker.launchImageLibraryAsync(opts);
    }
    if (result.canceled) return;
    const uri = result.assets[0].uri;
    setPhotoUri(uri);
    setUpload(null);
    setAnalyzing(true);
    try {
      const res = await api.uploadPhoto(uri);
      setUpload(res);
      const sg = res.suggestion;
      // Fotoğraftan gelen öneriyi yalnız boş alanlara yaz; kullanıcının yazdığını ezme.
      if (sg.category && sg.category !== 'diger') setCategory((c) => c ?? sg.category);
      if (sg.title) setTitle((t) => t || sg.title);
      if (sg.description) setDescription((d) => d || sg.description);
      if (sg.color) setColor((c) => c ?? sg.color);
      if (sg.brand) setBrand((b) => b || sg.brand!);
    } catch (e: any) {
      notify('Fotoğraf yüklenemedi', e.message);
      setPhotoUri(null);
    } finally {
      setAnalyzing(false);
    }
  }

  async function addMyLocation() {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (!perm.granted) return notify('Konum izni verilmedi');
    const pos = await Location.getCurrentPositionAsync({});
    setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
  }

  async function submit() {
    if (!category) return notify('Kategori seç');
    if (title.trim().length < 2) return notify('Kısa bir başlık yaz');
    if (analyzing) return;
    setSaving(true);
    try {
      const item = await api.createItem({
        kind, category, title, description, color, brand: brand || null,
        location_name: locationName, lat: coords?.lat ?? null, lng: coords?.lng ?? null,
        event_date: isoDaysAgo(Number(daysAgo)), upload_id: upload?.upload_id ?? null, secret_details: secret,
      });
      reset();
      router.push({ pathname: '/item/[id]', params: { id: String(item.id), created: '1' } });
    } catch (e: any) {
      notify('İlan kaydedilemedi', e.message);
    } finally {
      setSaving(false);
    }
  }

  function reset() {
    setPhotoUri(null); setUpload(null); setCategory(null); setTitle(''); setDescription('');
    setColor(null); setBrand(''); setLocationName(null); setCoords(null); setDaysAgo('0'); setSecret('');
  }

  return (
    <Screen>
      <Text style={s.muted}>{copy.intro}</Text>

      <Section title={copy.photo}>
        {photoUri ? (
          <View>
            <Image source={{ uri: photoUri }} style={{ width: '100%', height: 220, borderRadius: 12 }} />
            {analyzing ? (
              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 8 }}>
                <ActivityIndicator color={copy.color} />
                <Text style={s.muted}>Fotoğraf analiz ediliyor…</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Fotoğraf çek" color={copy.color} onPress={() => pick('camera')} style={{ flex: 1 }} />
          <Button title="Galeriden seç" variant="outline" color={copy.color} onPress={() => pick('library')} style={{ flex: 1 }} />
        </View>
        {upload ? (
          <Notice tone="success">
            {upload.source === 'deepseek'
              ? 'Fotoğraftaki yazılar okundu, bilgiler otomatik dolduruldu; kontrol et.'
              : 'Fotoğraftan renk ve yazılar okundu; eksik alanları sen doldur.'}
            {upload.private_info_found > 0
              ? `\nFotoğrafta ${upload.private_info_found} kişisel bilgi (isim, tarih, numara) okundu. Bunlar gizli tutulur, yalnız eşleştirmede kullanılır.`
              : ''}
          </Notice>
        ) : null}
      </Section>

      <Section title="Kategori">
        <Chips color={copy.color} value={category} onChange={setCategory}
          options={Object.entries(CATEGORIES).map(([key, label]) => ({ key, label }))} />
      </Section>

      <Field label="Başlık" value={title} onChangeText={setTitle} placeholder="Ör. Siyah deri cüzdan" maxLength={120} />
      <Field label="Açıklama" value={description} onChangeText={setDescription} multiline
        placeholder="Malzeme, desen, çıkartma, çizik gibi ayırt edici özellikler" maxLength={2000} />

      <Section title="Renk">
        <Chips color={copy.color} value={color} onChange={setColor}
          options={Object.entries(COLORS).map(([key, c]) => ({ key, label: c.label, swatch: c.hex }))} />
      </Section>

      <Field label="Marka / model (varsa)" value={brand} onChangeText={setBrand} maxLength={60} />

      <Section title={kind === 'lost' ? 'Nerede kaybettin?' : 'Nerede buldun?'}>
        <Chips color={copy.color} value={locationName} onChange={setLocationName}
          options={LOCATIONS.map((l) => ({ key: l, label: l }))} />
        <Button title={coords ? 'Konum eklendi ✓' : 'Şu anki konumumu ekle'} variant="outline" color={copy.color} onPress={addMyLocation} />
      </Section>

      <Section title={kind === 'lost' ? 'Ne zaman kaybettin?' : 'Ne zaman buldun?'}>
        <Chips color={copy.color} value={daysAgo} onChange={setDaysAgo} options={DATE_OPTIONS} />
      </Section>

      <Field label={copy.secretLabel} hint={copy.secretHint} value={secret} onChangeText={setSecret}
        placeholder={copy.secretPlaceholder} multiline maxLength={1000} />

      <Button title={copy.submit} color={copy.color} onPress={submit} loading={saving} disabled={analyzing} />
    </Screen>
  );
}
