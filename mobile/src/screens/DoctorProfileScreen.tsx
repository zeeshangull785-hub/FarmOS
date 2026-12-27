import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { api } from '../api/client';
import { Button, Card, StatCard } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';
import { DoctorFarmInboxItem } from './DoctorInboxScreen';

export default function DoctorProfileScreen() {
  const { theme, toggle } = useTheme();
  const { user } = useAuth();
  const nav = useNavigation<any>();
  const [farms, setFarms] = useState<DoctorFarmInboxItem[]>([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setFarms(await api<DoctorFarmInboxItem[]>('/doctor-panel/farms'));
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const totalSick = farms.reduce((a, f) => a + f.sick_count, 0);
  const totalVaccines = farms.reduce((a, f) => a + f.due_vaccinations_count, 0);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: 32 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.accent} />}
    >
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View
            style={{
              width: 54,
              height: 54,
              borderRadius: 27,
              backgroundColor: `${theme.accent}22`,
              borderWidth: 1.5,
              borderColor: theme.accent,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="medkit" size={26} color={theme.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: theme.text, fontSize: 18, fontWeight: '900' }}>{user?.name}</Text>
            <Text style={{ color: theme.textMuted, fontSize: 13, marginTop: 2 }}>
              @{user?.username} · Veterinarian
            </Text>
            <Text style={{ color: theme.accent, fontSize: 11, fontWeight: '700', marginTop: 4 }}>
              ● Active Session (Always On)
            </Text>
          </View>
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <StatCard label="Assigned Farms" value={`${farms.length}`} />
        <StatCard label="Active Cases" value={`${totalSick} Sick`} hint={`${totalVaccines} vaccines due`} />
      </View>

      <Card>
        <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15, marginBottom: 12 }}>Preferences</Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Button title={theme.mode === 'dark' ? 'Light Theme' : 'Dark Theme'} variant="ghost" onPress={toggle} />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Logout" variant="danger" onPress={() => nav.navigate('Logout')} />
          </View>
        </View>
      </Card>
    </ScrollView>
  );
}
