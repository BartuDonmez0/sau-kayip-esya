import { useState } from 'react';
import { RefreshControl, Text } from 'react-native';

import AdminMatchCard from '@/components/AdminMatchCard';
import { Chips, Header, Notice, Screen, useStyles } from '@/components/ui';
import { AdminMatch, api } from '@/lib/api';
import { useLoad } from '@/lib/useLoad';

const FILTERS = [
  { key: 'all', label: 'Tümü' },
  { key: 'auto', label: 'Otomatik' },
  { key: 'suggested', label: 'Aday' },
  { key: 'returned', label: 'Teslim' },
  { key: 'rejected', label: 'Kapalı' },
];

export default function AdminMatches() {
  const st = useStyles();
  const [filter, setFilter] = useState('all');
  const { data, loading, error, load } = useLoad(() => api.admin.matches(), [] as AdminMatch[]);
  const shown = data.filter((m) =>
    filter === 'all' ? true
      : filter === 'auto' ? ['chatting', 'approved', 'returned'].includes(m.status)
      : m.status === filter);
  return (
    <Screen header={<Header title="Eşleşmeler" gear />} refresh={<RefreshControl refreshing={loading} onRefresh={load} />}>
      <Chips value={filter} onChange={setFilter} options={FILTERS} />
      {error ? <Notice tone="warn">{error}</Notice> : null}
      {shown.length === 0 && !loading ? <Text style={st.muted}>Bu filtrede eşleşme yok.</Text> : null}
      {shown.map((m) => <AdminMatchCard key={m.id} m={m} />)}
    </Screen>
  );
}
