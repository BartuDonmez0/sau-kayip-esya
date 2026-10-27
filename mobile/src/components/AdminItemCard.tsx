import { Text, View } from 'react-native';

import AuthImage from '@/components/AuthImage';
import { Card, Eyebrow, Facts, Sealed, sealText, useStyles } from '@/components/ui';
import { AdminItem, api } from '@/lib/api';
import { CATEGORIES, COLORS, formatDate, STATUS_LABELS, ticketNo } from '@/lib/constants';
import { useTheme } from '@/lib/theme';

/** Yönetici için ilanın tamamı: sahibi, açıklaması ve gizli bilgisi. */
export default function AdminItemCard({ item, showOwner = true }: { item: AdminItem; showOwner?: boolean }) {
  const { t } = useTheme();
  const st = useStyles();
  const lost = item.kind === 'lost';
  return (
    <Card style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: lost ? t.lost : t.found }} />
        <Eyebrow color={lost ? t.lostInk : t.foundInk}>{lost ? 'Kayıp' : 'Bulunan'} · {ticketNo(item.id)}</Eyebrow>
        <View style={{ marginLeft: 'auto' }}><Eyebrow>{STATUS_LABELS[item.status] ?? item.status}</Eyebrow></View>
      </View>
      <Text style={[st.title, { fontSize: 18 }]}>{item.title}</Text>
      {showOwner ? <Text style={st.muted}>{item.owner_name} · {item.owner_email}</Text> : null}
      {item.has_photo ? <AuthImage uri={api.photoUrl(item.id)} style={{ width: '100%', height: 180, borderRadius: 8 }} /> : null}
      <Facts rows={[
        ['Tür', CATEGORIES[item.category]],
        ['Renk', item.color ? COLORS[item.color]?.label : null],
        ['Yer', item.location_name],
        ['Tarih', formatDate(item.event_date)],
      ]} />
      {item.description ? <Text style={st.body}>{item.description}</Text> : null}
      {item.secret_details ? (
        <Sealed title="Gizli bilgi">
          <Text style={sealText(t)}>{item.secret_details}</Text>
        </Sealed>
      ) : null}
    </Card>
  );
}
