import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '../api/client';
import { Button, Card, EmptyState } from '../components/ui';
import { radius, spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';
import { DoctorFarmInboxItem } from './DoctorInboxScreen';

interface DoctorAlertItem {
  id: string;
  farm_id: number;
  farm_name: string;
  category: 'sick' | 'observation' | 'withdrawal' | 'vaccination' | 'visit';
  severity: 'urgent' | 'warning' | 'info';
  animal_tag: string | null;
  title: string;
  detail: string;
  date: string | null;
}

export default function DoctorAlertsScreen() {
  const { theme } = useTheme();
  const nav = useNavigation<any>();
  const [farms, setFarms] = useState<DoctorFarmInboxItem[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState<number | null>(null);
  const [alerts, setAlerts] = useState<DoctorAlertItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = selectedFarmId ? `?farm_id=${selectedFarmId}` : '';
      const [fRes, aRes] = await Promise.all([
        api<DoctorFarmInboxItem[]>('/doctor-panel/farms'),
        api<DoctorAlertItem[]>(`/doctor-panel/alerts${qs}`),
      ]);
      setFarms(fRes);
      setAlerts(aRes);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load farm alerts.');
    } finally {
      setLoading(false);
    }
  }, [selectedFarmId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const badgeColor = (sev: DoctorAlertItem['severity']) => {
    if (sev === 'urgent') return '#EF5350';
    if (sev === 'warning') return '#FFB74D';
    return '#38BDF8';
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Farm-Specific Filter Bar */}
      <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xs }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Pressable
            onPress={() => setSelectedFarmId(null)}
            style={[
              s.chip,
              {
                backgroundColor: selectedFarmId === null ? theme.accent : theme.surface,
                borderColor: selectedFarmId === null ? theme.accent : theme.border,
              },
            ]}
          >
            <Text style={{ color: selectedFarmId === null ? theme.onAccent : theme.text, fontWeight: '800', fontSize: 12 }}>
              All Farms ({farms.length})
            </Text>
          </Pressable>
          {farms.map((f) => {
            const active = selectedFarmId === f.farm_id;
            return (
              <Pressable
                key={f.farm_id}
                onPress={() => setSelectedFarmId(f.farm_id)}
                style={[
                  s.chip,
                  {
                    backgroundColor: active ? theme.accent : theme.surface,
                    borderColor: active ? theme.accent : theme.border,
                  },
                ]}
              >
                <Text style={{ color: active ? theme.onAccent : theme.text, fontWeight: '700', fontSize: 12 }}>
                  {f.farm_name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: spacing.md, gap: 12, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.accent} />}
      >
        {error ? <Text style={{ color: theme.danger, fontSize: 13 }}>{error}</Text> : null}

        {alerts.length === 0 && !loading ? (
          <EmptyState
            title="No active clinical alerts"
            message="Sick animals, observation cases, due vaccines, and scheduled visits for your assigned farms appear here."
          />
        ) : (
          alerts.map((al) => {
            const color = badgeColor(al.severity);
            return (
              <Card key={al.id} style={{ borderColor: `${color}66` }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <View style={[s.farmTag, { backgroundColor: `${color}22`, borderColor: color }]}>
                    <Text style={{ color, fontSize: 11, fontWeight: '800' }}>{al.farm_name}</Text>
                  </View>
                  {al.date ? <Text style={{ color: theme.textMuted, fontSize: 11 }}>{al.date}</Text> : null}
                </View>

                <Text style={{ color: theme.text, fontSize: 15, fontWeight: '800' }}>{al.title}</Text>
                <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 4, lineHeight: 18 }}>{al.detail}</Text>

                <View style={{ marginTop: 12 }}>
                  <Button
                    title={`Start Conversation · ${al.farm_name}`}
                    variant="ghost"
                    onPress={() =>
                      nav.navigate('DoctorFarmChat', {
                        farmId: al.farm_id,
                        farmName: al.farm_name,
                      })
                    }
                  />
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  farmTag: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
});
