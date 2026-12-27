import { useFocusEffect } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '../api/client';
import { Button, Card, EmptyState, Field } from '../components/ui';
import { radius, spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';
import { FarmNotificationItem, Paginated, ReminderItem } from '../types';

const todayStr = () => new Date().toISOString().slice(0, 10);

export default function NotificationsScreen() {
  const { theme } = useTheme();
  const [tab, setTab] = useState<'notifications' | 'reminders'>('notifications');
  const [notifications, setNotifications] = useState<FarmNotificationItem[]>([]);
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState(todayStr());
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [n, r] = await Promise.all([
        api<Paginated<FarmNotificationItem>>('/notifications'),
        api<Paginated<ReminderItem>>('/reminders'),
      ]);
      setNotifications(n.items);
      setReminders(r.items);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load alerts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const markAllRead = async () => {
    await api('/notifications/read-all', { method: 'POST' });
    load();
  };

  const completeReminder = async (id: number) => {
    await api(`/reminders/${id}`, { method: 'PUT', body: { status: 'completed' } });
    load();
  };

  const addReminder = async () => {
    if (!title.trim()) return setError('Reminder title is required.');
    setSaving(true);
    try {
      await api('/reminders', { method: 'POST', body: { title: title.trim(), due_date: dueDate } });
      setTitle('');
      setShowForm(false);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to add reminder.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.accent} />}
    >
      {error ? <Text style={{ color: theme.danger, fontSize: 13 }}>{error}</Text> : null}

      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(['notifications', 'reminders'] as const).map((t) => (
          <Pressable
            key={t}
            onPress={() => setTab(t)}
            style={[
              s.pill,
              { flex: 1, alignItems: 'center', backgroundColor: tab === t ? theme.accent : theme.surface, borderColor: theme.border },
            ]}
          >
            <Text style={{ color: tab === t ? theme.onAccent : theme.text, fontWeight: '700', textTransform: 'capitalize' }}>{t}</Text>
          </Pressable>
        ))}
      </View>

      {tab === 'notifications' ? (
        <>
          <Button title="Mark All as Read" variant="ghost" onPress={markAllRead} />
          {notifications.length ? (
            notifications.map((n) => (
              <Card key={n.id} style={!n.read_at ? { borderColor: theme.accent } : undefined}>
                <Text style={{ color: theme.text, fontWeight: n.read_at ? '600' : '800', fontSize: 14 }}>{n.title}</Text>
                {n.body ? <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>{n.body}</Text> : null}
              </Card>
            ))
          ) : (
            <EmptyState title="All caught up" message="Vaccination, calving, low stock, and withdrawal alerts appear here." />
          )}
        </>
      ) : (
        <>
          <Button title={showForm ? 'Close Form' : '+ Add Custom Reminder'} onPress={() => setShowForm((v) => !v)} />
          {showForm ? (
            <Card>
              <Field label="Title *" value={title} onChangeText={setTitle} placeholder="Schedule hoof trimming" />
              <Field label="Due Date (YYYY-MM-DD)" value={dueDate} onChangeText={setDueDate} />
              <Button title="Save Reminder" loading={saving} onPress={addReminder} />
            </Card>
          ) : null}
          {reminders.length ? (
            reminders.map((r) => (
              <Card key={r.id}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={{ color: theme.text, fontWeight: '700', fontSize: 14, flex: 1 }}>{r.title}</Text>
                  <Text style={{ color: r.status === 'completed' ? theme.accent : theme.warning, fontWeight: '700', fontSize: 11 }}>
                    {r.status.toUpperCase()}
                  </Text>
                </View>
                <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 4 }}>Due: {r.due_date}</Text>
                {r.status === 'pending' ? (
                  <View style={{ marginTop: 8 }}>
                    <Button title="Mark Completed" variant="ghost" onPress={() => completeReminder(r.id)} />
                  </View>
                ) : null}
              </Card>
            ))
          ) : (
            <EmptyState title="No reminders" message="System and custom reminders appear here." />
          )}
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  pill: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: radius.md, borderWidth: 1 },
});
