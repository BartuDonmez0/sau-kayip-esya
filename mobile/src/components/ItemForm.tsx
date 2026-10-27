import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Text, TextInput, View } from 'react-native';

import {
  Button, Chips, Eyebrow, Field, Redacted, s, ScanLine, Screen, Sealed, Step,
} from '@/components/ui';
import { api, Kind, UploadResult } from '@/lib/api';
import { CATEGORIES, colors, COLORS, fonts, isoDaysAgo, LOCATIONS } from '@/lib/constants';
import { notify } from '@/lib/notify';

const DATE_OPTIONS = [
  { key: '0', label: 'Bugün' },
  { key: '1', label: 'Dün' },
  { key: '2', label: '2 gün önce' },
  { key: '3', label: '3 gün önce' },
  { key: '7', label: 'Geçen hafta' },
];

const COPY = {
  lost: {
    color: colors.lost,
    eyebrow: 'Kayıp ilanı',
    headline: ['Neyi', 'kaybettin?'],
    where: 'Nerede, ne zaman?',
    secretTitle: 'Mühürlü · yalnız eşleştirme okur',
    secretPlaceholder: 'Ayşe Kaya, 12.03.2004 · öğrenci kartı + 2 banka kartı',
    submit: 'Kayıp ilanını bırak',
  },
  found: {
    color: colors.found,
    eyebrow: 'Buluntu kaydı',
    headline: ['Ne', 'buldun?'],
    where: 'Nerede, ne zaman buldun?',
    secretTitle: 'Mühürlü · sahibini doğrulamak için',
    secretPlaceholder: 'İçinde Ziraat kartı ve vesikalık var',
    submit: 'Buluntuyu kaydet',
  },
} as const;

const PHOTO_H = 240;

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
      <View style={{ marginTop: 28, gap: 8 }}>
        <Eyebrow color={copy.color}>{copy.eyebrow}</Eyebrow>
        <Text style={[s.title, { fontSize: 36, lineHeight: 38 }]}>
          {copy.headline[0]} <Text style={{ fontFamily: fonts.italic, color: copy.color }}>{copy.headline[1]}</Text>
        </Text>
      </View>

      <Step n="01" title="Fotoğraf">
        <View style={{ height: PHOTO_H, borderWidth: 1.5, borderColor: colors.ink, borderStyle: photoUri ? 'solid' : 'dashed', overflow: 'hidden', backgroundColor: colors.paperDeep }}>
          {photoUri ? (
            <>
              <Image source={{ uri: photoUri }} style={{ width: '100%', height: '100%' }} />
              {analyzing ? <ScanLine height={PHOTO_H} color={copy.color} /> : null}
            </>
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 6 }}>
              <Text style={[s.serif, { textAlign: 'center' }]}>Fotoğraf yok</Text>
            </View>
          )}
        </View>
        {analyzing || upload ? <Readout analyzing={analyzing} upload={upload} accent={copy.color} /> : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Kamera" color={copy.color} onPress={() => pick('camera')} style={{ flex: 1 }} />
          <Button title="Galeri" variant="ghost" onPress={() => pick('library')} style={{ flex: 1 }} />
        </View>
      </Step>

      <Step n="02" title="Ne?">
        <Chips color={copy.color} value={category} onChange={setCategory}
          options={Object.entries(CATEGORIES).map(([key, label]) => ({ key, label }))} />
        <Field label="Başlık" value={title} onChangeText={setTitle} placeholder="Siyah deri cüzdan" maxLength={120} />
        <Field label="Ayırt edici özellikler" value={description} onChangeText={setDescription} multiline
          placeholder="Köşesi yıpranmış, içinde fermuarlı bölme var" maxLength={2000} />
        <Eyebrow>Renk</Eyebrow>
        <Chips color={colors.ink} value={color} onChange={setColor}
          options={Object.entries(COLORS).map(([key, c]) => ({ key, label: c.label, swatch: c.hex }))} />
        <Field label="Marka / model" value={brand} onChangeText={setBrand} maxLength={60} placeholder="varsa" />
      </Step>

      <Step n="03" title={copy.where}>
        <Chips color={copy.color} value={locationName} onChange={setLocationName}
          options={LOCATIONS.map((l) => ({ key: l, label: l }))} />
        <Button title={coords ? 'Konum eklendi ✓' : 'Bulunduğum konumu ekle'} variant="ghost" onPress={addMyLocation} />
        <Chips color={copy.color} value={daysAgo} onChange={setDaysAgo} options={DATE_OPTIONS} />
      </Step>

      <Step n="04" title="Gizli kanıt">
        <Sealed title={copy.secretTitle}>
          <TextInput value={secret} onChangeText={setSecret} multiline maxLength={1000}
            placeholder={copy.secretPlaceholder} placeholderTextColor="#8C8576"
            style={{ fontFamily: fonts.medium, fontSize: 16, color: colors.paper, minHeight: 64, textAlignVertical: 'top',
              borderBottomWidth: 1, borderColor: '#4A453C', paddingVertical: 8 }} />
        </Sealed>
      </Step>

      <Button title={`${copy.submit}  →`} color={copy.color} onPress={submit} loading={saving} disabled={analyzing} />
    </Screen>
  );
}

/** Fotoğraf analizinin dökümü: ne okundu, ne sansürlendi. */
function Readout({ analyzing, upload, accent }: { analyzing: boolean; upload: UploadResult | null; accent: string }) {
  const rows: [string, React.ReactNode][] = analyzing
    ? [['durum', 'taranıyor…']]
    : [
        ['tür', CATEGORIES[upload!.suggestion.category] ?? '—'],
        ['renk', upload!.suggestion.color ? COLORS[upload!.suggestion.color]?.label : '—'],
        ['marka', upload!.suggestion.brand || '—'],
        ['kişisel bilgi', upload!.private_info_found
          ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Redacted widths={Array.from({ length: Math.min(upload!.private_info_found, 4) }, (_, i) => [46, 30, 58, 38][i])} height={11} />
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.ink }}>{upload!.private_info_found} öğe mühürlendi</Text>
            </View>
          : 'okunmadı'],
        ['analiz', upload!.source === 'deepseek' ? 'OCR + DeepSeek' : 'OCR (yerel)'],
      ];
  return (
    <View style={{ borderLeftWidth: 3, borderColor: accent, paddingLeft: 12, gap: 6 }}>
      {rows.map(([k, v]) => (
        <View key={k} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ width: 110, fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.2, color: colors.inkSoft, textTransform: 'uppercase' }}>{k}</Text>
          {typeof v === 'string' ? <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: colors.ink }}>{v}</Text> : v}
        </View>
      ))}
    </View>
  );
}
