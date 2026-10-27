import { Kind } from '@/lib/api';

const PROMPTS: Record<string, { lost: string; found: string }> = {
  cuzdan: { lost: 'İçinde sahibinin doğrulayabileceği hangi küçük eşya ya da iz vardı?', found: 'Cüzdanda hangi kart ya da tanımlayıcı eşya vardı? Tam kart numarasını yazma.' },
  anahtar: { lost: 'Anahtarlıkta, halkada veya anahtarın üzerinde ayırt edici ne vardı?', found: 'Anahtarlıkta, halkada veya anahtarın üzerinde ne gördün?' },
  telefon: { lost: 'Kılıfın içinde ya da telefonun kenarında hangi iz veya küçük ayrıntı vardı?', found: 'Kılıfın içinde ya da telefonun kenarında hangi iz veya ayrıntıyı gördün?' },
  kimlik_kart: { lost: 'Kartın kılıfında veya yakınında ne vardı? Tam kimlik ya da öğrenci numarasını yazma.', found: 'Kartta görünen adı yazabilirsin; tam kimlik ya da öğrenci numarasını ekleme.' },
  kitap_defter: { lost: 'Kapakta, sayfa arasında ya da defterin içinde hangi küçük işaret vardı?', found: 'Kapakta, sayfa arasında ya da defterin içinde ne gördün?' },
  canta: { lost: 'Çantanın içinde, cebinde veya fermuarında hangi ayrıntı vardı?', found: 'Çantanın içinde, cebinde veya fermuarında ne fark ettin?' },
  elektronik: { lost: 'Cihazın kablosu, etiketi veya bağlantı noktasında ayırt edici ne vardı?', found: 'Cihazın kablosu, etiketi veya bağlantı noktasında ne gördün?' },
  gozluk: { lost: 'Kutuda, sapta veya camda hangi küçük iz ya da işaret vardı?', found: 'Kutuda, sapta veya camda hangi küçük iz ya da işaret var?' },
  kiyafet: { lost: 'Cep, etiket, düğme ya da kumaşta hangi ayrıntı vardı?', found: 'Cep, etiket, düğme ya da kumaşta hangi ayrıntıyı fark ettin?' },
  taki_saat: { lost: 'Toka, arka yüz veya kutuda hangi küçük işaret vardı?', found: 'Toka, arka yüz veya kutuda hangi küçük işareti gördün?' },
  diger: { lost: 'Eşyanın ilk bakışta görünmeyen hangi ayrıntısı vardı?', found: 'Eşyada ilk bakışta anlaşılmayan hangi ayrıntıyı fark ettin?' },
};

/** Yerel soru; yalnız seçilen kategori ve kullanıcının kendi form ayrıntılarına dayanır. */
export function memoryPrompt(kind: Kind, category: string | null, title: string, description: string): string {
  if (!category) return '';
  const details = `${title} ${description}`.toLocaleLowerCase('tr-TR');
  const electronicQuestion = category === 'elektronik'
    ? /usb|bellek/.test(details)
      ? kind === 'lost' ? 'Üzerinde bant, yazı veya ayırt edici bir iz var mıydı?' : 'Üzerinde bant, yazı veya ayırt edici bir iz var mı?'
      : /kulaklık|kulaklik|airpods/.test(details)
        ? kind === 'lost' ? 'Kılıfında bir çizik veya çıkartma var mıydı?' : 'Kılıfında bir çizik veya çıkartma var mı?'
        : null
    : null;
  const question = electronicQuestion ?? (PROMPTS[category] ?? PROMPTS.diger)[kind];
  const item = title.trim();
  const context = description.trim();
  const lead = context ? 'Yazdığın ayrıntılara ek olarak, ' : kind === 'lost' ? 'Aklında tutmak için, ' : 'Notuna eklemek için, ';
  return `${item ? `${item}: ` : ''}${lead}${question.charAt(0).toLocaleLowerCase('tr-TR')}${question.slice(1)}`;
}
