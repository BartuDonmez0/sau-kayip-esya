import { useEffect, useState } from 'react';
import { Image, ImageStyle, Platform } from 'react-native';

import { authHeaders } from '@/lib/api';

// Fotoğraflar yetki ister. Native Image başlık gönderebilir; react-native-web gönderemez,
// bu yüzden web'de fotoğraf token'la indirilip blob URL olarak gösterilir.
export default function AuthImage({ uri, style }: { uri: string; style: ImageStyle }) {
  const [webUri, setWebUri] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let objectUrl: string | null = null;
    fetch(uri, { headers: authHeaders() })
      .then((res) => (res.ok ? res.blob() : Promise.reject()))
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        setWebUri(objectUrl);
      })
      .catch(() => setWebUri(null));
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [uri]);

  if (Platform.OS === 'web') return webUri ? <Image source={{ uri: webUri }} style={style} /> : null;
  return <Image source={{ uri, headers: authHeaders() }} style={style} />;
}
