import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { api, ApiError } from '../api/client';
import { Card, EmptyState } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { radius, spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';
import { AnimalHealthRecord, DoctorVisit, MedicineUsage, VaccinationRecord } from '../types';

interface FarmBrief {
  farm: { id: number; name: string };
  sick_animals: AnimalHealthRecord[];
  observation_animals: AnimalHealthRecord[];
  active_medicines: MedicineUsage[];
  due_vaccinations: VaccinationRecord[];
  upcoming_visits: DoctorVisit[];
  animals: { id: number; tag_number: string; name: string | null; breed: string }[];
}

interface ChatMessage {
  id: number;
  farm_id: number;
  sender_id: number;
  animal_id: number | null;
  message_type: string;
  message: string;
  created_at: string;
  sender?: { id: number; name: string; username: string; role: string };
  animal?: { id: number; tag_number: string; name: string | null } | null;
}

export default function DoctorFarmChatScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const nav = useNavigation<any>();
  const route = useRoute<any>();
  const farmId: number = route.params?.farmId ?? user?.farm_id ?? 1;
  const farmName: string = route.params?.farmName ?? 'Farm Chat';

  const [mode, setMode] = useState<'chat' | 'status'>('chat');
  const [brief, setBrief] = useState<FarmBrief | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [taggedAnimalId, setTaggedAnimalId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const scrollRef = useRef<any>(null);
  const inFlightRef = useRef(false);
  const sendingRef = useRef(false);

  const loadMessagesOnly = useCallback(async () => {
    if (inFlightRef.current || sendingRef.current) return;
    inFlightRef.current = true;
    try {
      const m = await api<ChatMessage[]>(`/doctor-panel/farms/${farmId}/messages`);
      setMessages(m);
    } catch {
      /* silent background refresh */
    } finally {
      inFlightRef.current = false;
    }
  }, [farmId]);

  const load = useCallback(async (silent = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const m = await api<ChatMessage[]>(`/doctor-panel/farms/${farmId}/messages`);
      setMessages(m);
      const b = await api<FarmBrief>(`/doctor-panel/farms/${farmId}/brief`);
      setBrief(b);
      api(`/doctor-panel/farms/${farmId}/read`, { method: 'POST' }).catch(() => {});
    } catch (e) {
      if (!silent) setError(e instanceof ApiError ? e.message : 'Failed to load farm thread.');
    } finally {
      inFlightRef.current = false;
      if (!silent) setLoading(false);
    }
  }, [farmId]);

  useFocusEffect(
    useCallback(() => {
      load();
      const id = setInterval(() => loadMessagesOnly(), 20000);
      return () => clearInterval(id);
    }, [load, loadMessagesOnly]),
  );

  // Add WhatsApp-style future Emergency Call button in header
  useEffect(() => {
    nav.setOptions({
      title: brief?.farm.name ?? farmName,
      headerRight: () => (
        <Pressable
          onPress={() => {
            Alert.alert('Emergency Vet Call', 'Voice/video emergency call with the farm will be enabled in the next release.');
          }}
          hitSlop={10}
          style={{ paddingHorizontal: 8 }}
        >
          <Ionicons name="call-outline" size={22} color="#6BE01F" />
        </Pressable>
      ),
    });
  }, [nav, brief?.farm.name, farmName]);

  const send = async () => {
    const text = draft.trim();
    if (!text || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError(null);
    try {
      const created = await api<ChatMessage>(`/doctor-panel/farms/${farmId}/messages`, {
        method: 'POST',
        body: {
          message: text,
          animal_id: taggedAnimalId,
          message_type: 'text',
        },
      });
      setMessages((prev) => [...prev, created]);
      setDraft('');
      setTaggedAnimalId(null);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not send message.');
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const markHealthRecovered = async (healthId: number) => {
    try {
      await api(`/health-records/${healthId}`, { method: 'PUT', body: { status: 'recovered' } });
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not mark animal as recovered.');
    }
  };

  const markVisitCompleted = async (visitId: number) => {
    try {
      await api(`/doctor-visits/${visitId}`, { method: 'PUT', body: { status: 'completed' } });
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not mark visit as completed.');
    }
  };

  const sickCount = brief?.sick_animals.length ?? 0;
  const obsCount = brief?.observation_animals.length ?? 0;
  const vacCount = brief?.due_vaccinations.length ?? 0;
  const visitCount = brief?.upcoming_visits.length ?? 0;

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: theme.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 84}
    >
      {/* Live Clinical Summary Bar + Mode Switch (Chat | Farm Status) */}
      <View style={[s.topBar, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={() => setMode('chat')}
            style={[
              s.modeBtn,
              { backgroundColor: mode === 'chat' ? theme.accent : theme.surface, borderColor: theme.border },
            ]}
          >
            <Ionicons name="chatbubbles-outline" size={15} color={mode === 'chat' ? theme.onAccent : theme.text} />
            <Text style={{ color: mode === 'chat' ? theme.onAccent : theme.text, fontWeight: '800', fontSize: 13 }}>
              Chat ({messages.length})
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setMode('status')}
            style={[
              s.modeBtn,
              { backgroundColor: mode === 'status' ? theme.accent : theme.surface, borderColor: theme.border },
            ]}
          >
            <MaterialCommunityIcons name="clipboard-pulse-outline" size={16} color={mode === 'status' ? theme.onAccent : theme.text} />
            <Text style={{ color: mode === 'status' ? theme.onAccent : theme.text, fontWeight: '800', fontSize: 13 }}>
              Farm Status
            </Text>
          </Pressable>
        </View>
      </View>

      {error ? <Text style={{ color: theme.danger, paddingHorizontal: spacing.md, paddingTop: 8, fontSize: 12 }}>{error}</Text> : null}

      {mode === 'chat' ? (
        <>
          <ScrollView
            ref={scrollRef}
            style={{ flex: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: spacing.md, gap: 10, paddingBottom: 18 }}
            refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} tintColor={theme.accent} />}
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
          >
            {/* Compact Pinned Snapshot inside Chat */}
            {brief ? (
              <Pressable onPress={() => setMode('status')}>
                <Card style={{ padding: 12, borderColor: sickCount > 0 ? theme.warning : theme.border }}>
                  <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 12 }}>
                    LIVE FARM BRIEF (tap to expand)
                  </Text>
                  <Text style={{ color: theme.text, fontSize: 12, marginTop: 4 }}>
                    {sickCount} Sick · {obsCount} Observation · {brief.active_medicines.length} Active Meds · {vacCount} Due Vaccines · {brief.upcoming_visits.length} Visits
                  </Text>
                </Card>
              </Pressable>
            ) : null}

            {messages.length === 0 ? (
              <EmptyState
                title="Start conversation"
                message="Message the farm team about sick animals, medicines, vaccinations, or visit schedules."
              />
            ) : (
              messages.map((m) => {
                const mine = m.sender_id === user?.id;
                const time = new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                return (
                  <View key={m.id} style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
                    <View
                      style={[
                        s.bubble,
                        mine
                          ? { backgroundColor: '#1B5E20', borderTopRightRadius: 4 }
                          : { backgroundColor: theme.surface, borderColor: theme.border, borderWidth: 1, borderTopLeftRadius: 4 },
                      ]}
                    >
                      {!mine ? (
                        <Text style={{ color: theme.accent, fontSize: 11, fontWeight: '800', marginBottom: 2 }}>
                          {m.sender?.name ?? 'Farm'} ({m.sender?.role})
                        </Text>
                      ) : null}
                      {m.animal ? (
                        <View style={s.animalTagPill}>
                          <Text style={{ color: '#6BE01F', fontSize: 11, fontWeight: '800' }}>
                            🐄 #{m.animal.tag_number} {m.animal.name ?? ''}
                          </Text>
                        </View>
                      ) : null}
                      <Text style={{ color: mine ? '#FFFFFF' : theme.text, fontSize: 14, lineHeight: 20 }}>{m.message}</Text>
                      <Text style={{ color: mine ? '#C5E8C8' : theme.textMuted, fontSize: 10, alignSelf: 'flex-end', marginTop: 4 }}>
                        {time}
                      </Text>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>

          {/* Optional Animal Tag Bar + WhatsApp Compose Bar */}
          <View style={[s.composerWrap, { backgroundColor: theme.headerBg, borderTopColor: theme.border }]}>
            {brief && brief.animals.length > 0 ? (
              <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
                <Pressable
                  onPress={() => setTaggedAnimalId(null)}
                  style={[s.tagChip, { backgroundColor: taggedAnimalId === null ? theme.primary : theme.surface, borderColor: theme.border }]}
                >
                  <Text style={{ color: taggedAnimalId === null ? '#fff' : theme.textMuted, fontSize: 11, fontWeight: '700' }}>
                    General
                  </Text>
                </Pressable>
                {brief.animals.slice(0, 15).map((a) => {
                  const active = taggedAnimalId === a.id;
                  return (
                    <Pressable
                      key={a.id}
                      onPress={() => setTaggedAnimalId(active ? null : a.id)}
                      style={[s.tagChip, { backgroundColor: active ? theme.accent : theme.surface, borderColor: theme.border }]}
                    >
                      <Text style={{ color: active ? theme.onAccent : theme.textMuted, fontSize: 11, fontWeight: '700' }}>
                        #{a.tag_number} {a.name ?? ''}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="Type medical advice or message..."
                placeholderTextColor={theme.textMuted}
                multiline
                style={[s.input, { backgroundColor: theme.surface, color: theme.text, borderColor: theme.border }]}
              />
              <Pressable
                onPress={send}
                disabled={sending || !draft.trim()}
                hitSlop={8}
                style={[s.sendBtn, { backgroundColor: draft.trim() ? theme.accent : theme.surfaceAlt }]}
              >
                {sending ? (
                  <ActivityIndicator size="small" color={theme.onAccent} />
                ) : (
                  <Ionicons name="send" size={18} color={draft.trim() ? theme.onAccent : theme.textMuted} />
                )}
              </Pressable>
            </View>
          </View>
        </>
      ) : (
        /* Live Farm Clinical Status Board */
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: spacing.md, gap: 12, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={() => load()} tintColor={theme.accent} />}
        >
          <Card>
            <Text style={{ color: '#FF7B7B', fontWeight: '800', fontSize: 15, marginBottom: 8 }}>
              Sick Animals ({sickCount})
            </Text>
            {sickCount === 0 ? (
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>No active sick animals reported.</Text>
            ) : (
              brief?.sick_animals.map((h) => (
                <View key={h.id} style={[s.itemRow, { borderBottomColor: theme.border }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <Text style={{ color: theme.text, fontWeight: '700', flex: 1 }}>
                      #{h.animal?.tag_number} {h.animal?.name ?? ''} · {h.condition_name}
                    </Text>
                    <Pressable
                      onPress={() => markHealthRecovered(h.id)}
                      style={[s.resolveBtn, { backgroundColor: `${theme.accent}22`, borderColor: theme.accent }]}
                    >
                      <Text style={{ color: theme.accent, fontSize: 11, fontWeight: '800' }}>✓ Recovered</Text>
                    </Pressable>
                  </View>
                  {h.treatment_plan ? <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>{h.treatment_plan}</Text> : null}
                </View>
              ))
            )}
          </Card>

          <Card>
            <Text style={{ color: theme.warning, fontWeight: '800', fontSize: 15, marginBottom: 8 }}>
              Under Observation ({obsCount})
            </Text>
            {obsCount === 0 ? (
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>No animals currently under observation.</Text>
            ) : (
              brief?.observation_animals.map((h) => (
                <View key={h.id} style={[s.itemRow, { borderBottomColor: theme.border }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <Text style={{ color: theme.text, fontWeight: '700', flex: 1 }}>
                      #{h.animal?.tag_number} {h.animal?.name ?? ''} · {h.condition_name} ({h.status})
                    </Text>
                    <Pressable
                      onPress={() => markHealthRecovered(h.id)}
                      style={[s.resolveBtn, { backgroundColor: `${theme.accent}22`, borderColor: theme.accent }]}
                    >
                      <Text style={{ color: theme.accent, fontSize: 11, fontWeight: '800' }}>✓ Recovered</Text>
                    </Pressable>
                  </View>
                  {h.follow_up_date ? <Text style={{ color: theme.warning, fontSize: 12 }}>Follow-up: {h.follow_up_date}</Text> : null}
                </View>
              ))
            )}
          </Card>

          <Card>
            <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 15, marginBottom: 8 }}>
              Active Medicines & Withdrawals ({brief?.active_medicines.length ?? 0})
            </Text>
            {(brief?.active_medicines.length ?? 0) === 0 ? (
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>No recent medicines in the last 14 days.</Text>
            ) : (
              brief?.active_medicines.map((m) => (
                <View key={m.id} style={[s.itemRow, { borderBottomColor: theme.border }]}>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>
                    #{m.animal?.tag_number} · {m.medicine?.name} ({m.quantity} {m.unit})
                  </Text>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {m.usage_date}{m.withdrawal_ends_at ? ` · ⚠ Withdrawal until ${m.withdrawal_ends_at}` : ''}
                  </Text>
                </View>
              ))
            )}
          </Card>

          <Card>
            <Text style={{ color: '#38BDF8', fontWeight: '800', fontSize: 15, marginBottom: 8 }}>
              Due / Overdue Vaccinations ({vacCount})
            </Text>
            {vacCount === 0 ? (
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>No vaccinations due in the next 14 days.</Text>
            ) : (
              brief?.due_vaccinations.map((v) => (
                <View key={v.id} style={[s.itemRow, { borderBottomColor: theme.border }]}>
                  <Text style={{ color: theme.text, fontWeight: '700' }}>
                    #{v.animal?.tag_number} · {v.vaccine_name}
                  </Text>
                  <Text style={{ color: '#38BDF8', fontSize: 12 }}>Due: {v.next_due_date}</Text>
                </View>
              ))
            )}
          </Card>

          <Card>
            <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15, marginBottom: 8 }}>
              Upcoming Visits ({brief?.upcoming_visits.length ?? 0})
            </Text>
            {(brief?.upcoming_visits.length ?? 0) === 0 ? (
              <Text style={{ color: theme.textMuted, fontSize: 13 }}>No scheduled visits or follow-ups.</Text>
            ) : (
              brief?.upcoming_visits.map((v) => (
                <View key={v.id} style={[s.itemRow, { borderBottomColor: theme.border }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <Text style={{ color: theme.text, fontWeight: '700', flex: 1 }}>
                      {v.visit_date} · {v.reason}
                    </Text>
                    <Pressable
                      onPress={() => markVisitCompleted(v.id)}
                      style={[s.resolveBtn, { backgroundColor: `${theme.accent}22`, borderColor: theme.accent }]}
                    >
                      <Text style={{ color: theme.accent, fontSize: 11, fontWeight: '800' }}>✓ Complete</Text>
                    </Pressable>
                  </View>
                  <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                    {v.animal ? `#${v.animal.tag_number}` : 'Farm-wide'}{v.follow_up_date ? ` · Follow-up: ${v.follow_up_date}` : ''}
                  </Text>
                </View>
              ))
            )}
          </Card>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  topBar: {
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  bubble: {
    maxWidth: '84%',
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  animalTagPill: {
    backgroundColor: 'rgba(107, 224, 31, 0.14)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    alignSelf: 'flex-start',
    marginBottom: 4,
  },
  composerWrap: {
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  tagChip: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxHeight: 100,
    fontSize: 14,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemRow: {
    paddingVertical: 7,
    borderBottomWidth: 1,
  },
  resolveBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
});
