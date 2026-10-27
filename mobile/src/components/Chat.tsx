import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';

import { Eyebrow, s } from '@/components/ui';
import { api, ChatMessage } from '@/lib/api';
import { colors, fonts, space, TOUCH } from '@/lib/constants';
import { notify } from '@/lib/notify';

function time(iso: string) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Eşleşme içi yazışma. Ekran açıkken birkaç saniyede bir yenilenir. */
export default function Chat({ matchId, canSend, accent }: { matchId: number; canSend: boolean; accent: string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(() => api.messages(matchId).then(setMessages).catch(() => {}), [matchId]);
  useEffect(() => {
    load();
    const timer = setInterval(load, 4000);
    return () => clearInterval(timer);
  }, [load]);

  async function send() {
    const body = draft.trim();
    if (!body) return;
    setSending(true);
    try {
      const msg = await api.sendMessage(matchId, body);
      setMessages((m) => [...m, msg]);
      setDraft('');
    } catch (e: any) {
      notify('Gönderilemedi', e.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', borderBottomWidth: 1.5, borderColor: colors.ink, paddingBottom: 6 }}>
        <Text style={s.serif}>Mesajlar</Text>
        <Eyebrow>{messages.length}</Eyebrow>
      </View>

      {messages.length === 0 ? <Text style={s.muted}>Henüz mesaj yok.</Text> : null}

      {messages.map((m) => (
        <View key={m.id} style={{ alignItems: m.mine ? 'flex-end' : 'flex-start' }}>
          <View style={{
            maxWidth: '82%', paddingHorizontal: space.md, paddingVertical: space.sm, gap: 2,
            backgroundColor: m.mine ? colors.ink : colors.card, borderWidth: 1.5, borderColor: colors.ink,
          }}>
            {!m.mine ? <Text style={[s.eyebrow, { color: accent, fontSize: 10 }]}>{m.sender}</Text> : null}
            <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: m.mine ? colors.paper : colors.ink }}>{m.body}</Text>
            <Text style={{ fontFamily: fonts.body, fontSize: 10, color: m.mine ? '#A8A091' : colors.inkSoft, alignSelf: 'flex-end' }}>
              {time(m.created_at)}
            </Text>
          </View>
        </View>
      ))}

      {canSend ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.sm }}>
          <TextInput value={draft} onChangeText={setDraft} placeholder="Mesaj yaz" placeholderTextColor="#A39C8E"
            multiline maxLength={1000} onSubmitEditing={send}
            style={{ flex: 1, minHeight: TOUCH, maxHeight: 120, borderWidth: 1.5, borderColor: colors.ink, backgroundColor: colors.card,
              paddingHorizontal: space.md, paddingVertical: space.sm + 2, fontFamily: fonts.medium, fontSize: 15, color: colors.ink }} />
          <Pressable onPress={send} disabled={sending || !draft.trim()}
            style={({ pressed }) => ({
              height: TOUCH, paddingHorizontal: space.lg, justifyContent: 'center', backgroundColor: accent,
              borderWidth: 1.5, borderColor: colors.ink, opacity: sending || !draft.trim() ? 0.45 : pressed ? 0.8 : 1,
            })}>
            <Text style={{ fontFamily: fonts.bold, color: colors.paper }}>Gönder</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
