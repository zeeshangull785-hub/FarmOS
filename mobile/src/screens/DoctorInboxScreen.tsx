import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { api, ApiError } from '../api/client';
import { EmptyState } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { radius, spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';

export interface DoctorFarmInboxItem {
  farm_id: number;
  farm_name: string;
  assigned_doctors?: { id: number; name: string; specialty: string | null; phone: string | null }[];
  total_animals: number;
  sick_count: number;
  observation_count: number;
  active_withdrawals_count: number;
  due_vaccinations_count: number;
  upcoming_visits_count: number;
  unread_count: number;
  last_message: {
    id: number;
    message: string;
    sender_name: string | null;
    sender_role: string | null;
    animal_tag: string | null;
    created_at: string | null;
  } | null;
}

function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function DoctorInboxScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const nav = useNavigation<any>();
  const [farms, setFarms] = useState<DoctorFarmInboxItem[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const res = await api<DoctorFarmInboxItem[]>(`/doctor-panel/farms${qs}`);
      setFarms(res);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load assigned farms.');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* WhatsApp-style Search Bar */}
      <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xs }}>
        <View style={[s.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="search-outline" size={18} color={theme.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search farm..."
            placeholderTextColor={theme.textMuted}
            style={{ flex: 1, color: theme.text, fontSize: 14, paddingVertical: 8 }}
          />
          {search ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={theme.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: 28 }}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={theme.accent} />}
      >
        {error ? <Text style={{ color: theme.danger, padding: spacing.md, fontSize: 13 }}>{error}</Text> : null}

        {farms.length === 0 && !loading ? (
          <View style={{ padding: spacing.md }}>
            <EmptyState
              title="No farms assigned yet"
              message="Farms linked to your Doctor account will appear here like WhatsApp chats."
            />
          </View>
        ) : (
          farms.map((farm) => {
            const hasUrgent = farm.sick_count > 0 || farm.active_withdrawals_count > 0;
            const doctorNames = (farm.assigned_doctors ?? []).map((d) => d.name).join(', ');
            const displayTitle =
              user?.role !== 'doctor' && doctorNames
                ? `${doctorNames} · ${farm.farm_name}`
                : farm.farm_name;
            const preview = farm.last_message
              ? `${farm.last_message.sender_name ?? 'User'}: ${farm.last_message.animal_tag ? `[#${farm.last_message.animal_tag}] ` : ''}${farm.last_message.message}`
              : `${farm.total_animals} active animals · Tap to open clinical brief & chat`;

            return (
              <Pressable
                key={farm.farm_id}
                onPress={() => {
                  nav.navigate('DoctorFarmChat', {
                    farmId: farm.farm_id,
                    farmName: displayTitle,
                  });
                }}
                style={({ pressed }) => [
                  s.chatRow,
                  {
                    borderBottomColor: theme.border,
                    backgroundColor: pressed ? theme.surfaceAlt : 'transparent',
                  },
                ]}
              >
                {/* Farm Avatar */}
                <View style={[s.avatar, { backgroundColor: `${theme.primary}38`, borderColor: hasUrgent ? theme.danger : theme.accent }]}>
                  <MaterialCommunityIcons name={user?.role === 'doctor' ? 'barn' : 'doctor'} size={24} color={theme.accent} />
                  {hasUrgent ? <View style={[s.urgentDot, { backgroundColor: theme.danger }]} /> : null}
                </View>

                {/* Farm Name, Preview & Clinical Pills */}
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: theme.text, fontSize: 16, fontWeight: '800', flex: 1 }} numberOfLines={1}>
                      {displayTitle}
                    </Text>
                    <Text style={{ color: farm.unread_count > 0 ? theme.accent : theme.textMuted, fontSize: 11, fontWeight: '700' }}>
                      {formatShortTime(farm.last_message?.created_at)}
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3, gap: 8 }}>
                    <Text style={{ color: theme.textMuted, fontSize: 13, flex: 1 }} numberOfLines={1}>
                      {preview}
                    </Text>
                    {farm.unread_count > 0 ? (
                      <View style={[s.unreadBadge, { backgroundColor: theme.accent }]}>
                        <Text style={{ color: theme.onAccent, fontSize: 11, fontWeight: '900' }}>{farm.unread_count}</Text>
                      </View>
                    ) : null}
                  </View>

                  {/* Live Clinical Badges */}
                  <View style={s.pillRow}>
                    {farm.sick_count > 0 ? (
                      <View style={[s.pill, { backgroundColor: 'rgba(239, 83, 80, 0.18)', borderColor: '#EF5350' }]}>
                        <Text style={{ color: '#FF7B7B', fontSize: 10, fontWeight: '800' }}>{farm.sick_count} Sick</Text>
                      </View>
                    ) : null}
                    {farm.observation_count > 0 ? (
                      <View style={[s.pill, { backgroundColor: 'rgba(255, 183, 77, 0.18)', borderColor: '#FFB74D' }]}>
                        <Text style={{ color: '#FFB74D', fontSize: 10, fontWeight: '800' }}>{farm.observation_count} Observation</Text>
                      </View>
                    ) : null}
                    {farm.due_vaccinations_count > 0 ? (
                      <View style={[s.pill, { backgroundColor: 'rgba(56, 189, 248, 0.16)', borderColor: '#38BDF8' }]}>
                        <Text style={{ color: '#38BDF8', fontSize: 10, fontWeight: '800' }}>{farm.due_vaccinations_count} Vaccine</Text>
                      </View>
                    ) : null}
                    {farm.upcoming_visits_count > 0 ? (
                      <View style={[s.pill, { backgroundColor: 'rgba(107, 224, 31, 0.16)', borderColor: theme.accent }]}>
                        <Text style={{ color: theme.accent, fontSize: 10, fontWeight: '800' }}>{farm.upcoming_visits_count} Visit</Text>
                      </View>
                    ) : null}
                    {farm.sick_count === 0 && farm.observation_count === 0 && farm.due_vaccinations_count === 0 ? (
                      <View style={[s.pill, { backgroundColor: `${theme.accent}14`, borderColor: theme.border }]}>
                        <Text style={{ color: theme.textMuted, fontSize: 10, fontWeight: '700' }}>All Stable · {farm.total_animals} Animals</Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: 13,
    borderBottomWidth: 1,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  urgentDot: {
    position: 'absolute',
    top: 1,
    right: 1,
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#07170E',
  },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  pill: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
});
