import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useState } from 'react';
import { Image, ImageBackground, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, ApiError } from '../api/client';
import { Card, EmptyState, Pressable3D, StatCard } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { radius, spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';
import { DashboardData } from '../types';

const FARM_HERO_BG = require('../../assets/3d/farm_hero_bg.jpg');
const COW_3D = require('../../assets/3d/cow_3d.jpg');
const MILK_CAN_3D = require('../../assets/3d/milk_can_3d.jpg');
const COINS_WALLET_3D = require('../../assets/3d/coins_wallet_3d.jpg');

const ROLE_TITLES = {
  admin: { title: 'Admin Dashboard', subtitle: 'Complete Farm Overview' },
  staff: { title: 'User Dashboard', subtitle: 'Daily Operations' },
  doctor: { title: 'Doctor Dashboard', subtitle: 'Assigned Animals & Visits' },
  milkman: { title: 'Milkman Dashboard', subtitle: 'Collection & Delivery' },
};

export default function DashboardScreen() {
  const { theme, toggle } = useTheme();
  const { user, logout } = useAuth();
  const nav = useNavigation<any>();
  const [data, setData] = useState<DashboardData | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      setData(await api<DashboardData>('/dashboard'));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load dashboard.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!user) return null;
  const header = ROLE_TITLES[user.role];
  const maxLiters = Math.max(1, ...(data?.milk_trend_7d.map((d) => d.liters) ?? [1]));
  const total7d = data ? Math.round(data.milk_trend_7d.reduce((acc, d) => acc + d.liters, 0) * 10) / 10 : 0;

  const can = (perm: string) =>
    user.role === 'admin' || user.permissions.includes('*') || user.permissions.includes(perm);

  const confirmLogout = () => {
    nav.navigate('Logout');
  };

  const quickActions = [
    can('animals.read') && { label: 'Animals', icon: 'cow', color: '#E07A1F', tab: 'Animals' },
    can('milk.read') && { label: 'Milk Entry', icon: 'cup-water', color: '#2B7DE9', tab: 'Milk' },
    (can('feed.read') || can('inventory.read')) && { label: 'Feed & Stock', icon: 'barley', color: '#4CAF50', tab: 'Feed' },
    can('sales.read') && { label: 'Milk Sale', icon: 'cash-register', color: '#8E44AD', tab: 'Sales' },
    (can('vet.read') || can('medicines.read') || can('breeding.read')) && { label: 'Vet & Health', icon: 'medical-bag', color: '#E11D48', tab: 'Vet' },
  ].filter(Boolean) as { label: string; icon: any; color: string; tab: string }[];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.headerBg }} edges={['top']}>
      <View style={[s.topBar, { backgroundColor: theme.headerBg, borderBottomColor: theme.border }]}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <MaterialCommunityIcons name="leaf" size={20} color={theme.accent} />
            <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800' }}>{header.title}</Text>
          </View>
          <Text style={{ color: '#A5C2AF', fontSize: 12, marginTop: 2 }}>
            {header.subtitle} · {user.name}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable
            onPress={toggle}
            style={[s.iconBtn, { backgroundColor: '#153823' }]}
            hitSlop={8}
          >
            <Ionicons name={theme.mode === 'dark' ? 'sunny-outline' : 'moon-outline'} size={19} color={theme.accent} />
          </Pressable>
          <Pressable
            onPress={confirmLogout}
            style={[s.iconBtn, { backgroundColor: '#361A1E' }]}
            hitSlop={8}
          >
            <Ionicons name="log-out-outline" size={19} color="#FF7B7B" />
          </Pressable>
        </View>
      </View>

      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <ImageBackground
          source={FARM_HERO_BG}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 220 }}
          imageStyle={{ opacity: theme.mode === 'dark' ? 0.22 : 0.16 }}
          resizeMode="cover"
        >
          <LinearGradient
            colors={theme.mode === 'dark' ? ['rgba(7,23,14,0.18)', theme.bg] : ['rgba(238,244,236,0.2)', theme.bg]}
            style={StyleSheet.absoluteFill}
          />
        </ImageBackground>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: spacing.md, gap: 12, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={theme.accent} />}
        >
        {error ? (
          <Card style={{ borderColor: theme.danger }}>
            <Text style={{ color: theme.danger, fontSize: 13 }}>{error}</Text>
          </Card>
        ) : null}

        {/* Active Milk Withdrawal Alert */}
        {data && data.active_withdrawal_count > 0 ? (
          <Pressable onPress={() => (can('vet.read') || can('medicines.read')) && nav.navigate('Vet')}>
            <Card style={{ borderColor: theme.warning, backgroundColor: `${theme.warning}16` }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="warning" size={18} color={theme.warning} />
                <Text style={{ color: theme.warning, fontWeight: '800', fontSize: 14 }}>
                  {data.active_withdrawal_count} Active Milk Withdrawal Warning{data.active_withdrawal_count > 1 ? 's' : ''}
                </Text>
              </View>
              {data.active_withdrawals?.slice(0, 2).map((w) => (
                <Text key={w.id} style={{ color: theme.text, fontSize: 12, marginTop: 4 }}>
                  • #{w.animal?.tag_number} ({w.medicine?.name}) until {w.withdrawal_ends_at}
                </Text>
              ))}
            </Card>
          </Pressable>
        ) : null}

        {/* Veterinary & Breeding Summary (Doctor & Admin) */}
        {data && (can('vet.read') || can('breeding.read')) ? (
          <View style={s.kpiRow}>
            <Pressable style={s.kpiCell} onPress={() => nav.navigate('Vet')}>
              <StatCard
                label="Health & Vaccines"
                value={`${data.active_health_issues_count} active`}
                hint={`${data.overdue_vaccinations_count} overdue · ${data.upcoming_vaccinations_count} due`}
                accentColor="#E11D48"
                icon={<Ionicons name="medkit" size={18} color="#E11D48" />}
              />
            </Pressable>
            <Pressable style={s.kpiCell} onPress={() => nav.navigate('Vet')}>
              <StatCard
                label="Pregnant / Calving"
                value={`${data.pregnant_animals_count}`}
                hint={`${data.upcoming_calvings_count} due in 30d · ${data.upcoming_follow_ups_count} follow-ups`}
                accentColor="#A855F7"
                icon={<MaterialCommunityIcons name="heart-pulse" size={19} color="#A855F7" />}
              />
            </Pressable>
          </View>
        ) : null}

        {/* Row 1 of KPI Grid (fixed 2-column rows prevent card overlap) */}
        <View style={s.kpiRow}>
          <Pressable style={s.kpiCell} onPress={() => can('animals.read') && nav.navigate('Animals')}>
            <StatCard
              label="Total Animals"
              value={data ? `${data.total_animals}` : null}
              hint={data ? `${data.active_animals} active · ${data.animal_breakdown.sold} sold` : undefined}
              accentColor={theme.accent}
              icon={<Image source={COW_3D} style={{ width: 34, height: 34, borderRadius: 10 }} />}
            />
          </Pressable>

          <Pressable style={s.kpiCell} onPress={() => can('milk.read') && nav.navigate('Milk')}>
            <StatCard
              label="Today's Milk"
              value={data ? `${data.today_milk_liters} L` : null}
              hint={data ? `Month: ${data.month_milk_liters} L` : undefined}
              accentColor="#38BDF8"
              icon={<Image source={MILK_CAN_3D} style={{ width: 34, height: 34, borderRadius: 10 }} />}
            />
          </Pressable>
        </View>

        {/* Row 2 of KPI Grid */}
        <View style={s.kpiRow}>
          <Pressable style={s.kpiCell} onPress={() => can('sales.read') && nav.navigate('Sales')}>
            <StatCard
              label="Today's Sales"
              value={data ? `Rs. ${data.today_sales_amount.toLocaleString()}` : null}
              hint={data ? `Cash: Rs. ${data.today_cash_received.toLocaleString()}` : undefined}
              accentColor="#F59E0B"
              icon={<Image source={COINS_WALLET_3D} style={{ width: 34, height: 34, borderRadius: 10 }} />}
            />
          </Pressable>

          <Pressable style={s.kpiCell} onPress={() => can('feed.read') && nav.navigate('Feed')}>
            <StatCard
              label="Month Expenses"
              value={data ? `Rs. ${data.month_expenses_amount.toLocaleString()}` : null}
              hint={data ? `Today: Rs. ${data.today_expenses_amount.toLocaleString()}` : undefined}
              accentColor="#EF5350"
              icon={<Ionicons name="wallet" size={19} color="#EF5350" />}
            />
          </Pressable>
        </View>

        {/* Monthly Revenue, Cash Collected, Expenses, Receivables & Net Profit */}
        {data ? (
          <Card style={{ paddingVertical: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>THIS MONTH FINANCE OVERVIEW</Text>
              <Text style={{ color: theme.warning, fontSize: 11, fontWeight: '700' }}>
                Due: Rs. {data.outstanding_sales_amount.toLocaleString()}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.textMuted, fontSize: 11 }}>Revenue</Text>
                <Text style={{ color: theme.accent, fontSize: 15, fontWeight: '800', marginTop: 2 }}>
                  Rs. {data.month_sales_amount.toLocaleString()}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 10, marginTop: 2 }}>
                  Cash: Rs. {data.month_cash_received.toLocaleString()}
                </Text>
              </View>
              <View style={{ width: 1, backgroundColor: theme.border, marginHorizontal: 8 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.textMuted, fontSize: 11 }}>Expenses</Text>
                <Text style={{ color: theme.warning, fontSize: 15, fontWeight: '800', marginTop: 2 }}>
                  Rs. {data.month_expenses_amount.toLocaleString()}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 10, marginTop: 2 }}>
                  Buyers: {data.total_customers}
                </Text>
              </View>
              <View style={{ width: 1, backgroundColor: theme.border, marginHorizontal: 8 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.textMuted, fontSize: 11 }}>Net Profit</Text>
                <Text
                  style={{
                    color: data.month_net_profit >= 0 ? theme.accent : theme.danger,
                    fontSize: 15,
                    fontWeight: '800',
                    marginTop: 2,
                  }}
                >
                  Rs. {data.month_net_profit.toLocaleString()}
                </Text>
              </View>
            </View>
          </Card>
        ) : null}

        {/* Milk Production Trend (7 Days) */}
        {data ? (
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <View>
                <Text style={{ color: theme.text, fontWeight: '700', fontSize: 15 }}>Milk Production Trend</Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>Last 7 Days</Text>
              </View>
              <View style={{ backgroundColor: `${theme.accent}22`, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 }}>
                <Text style={{ color: theme.accent, fontWeight: '700', fontSize: 12 }}>{total7d} L total</Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', height: 118, paddingTop: 10 }}>
              {data.milk_trend_7d.map((pt) => {
                const barH = pt.liters > 0 ? Math.max(12, Math.round((pt.liters / maxLiters) * 76)) : 6;
                return (
                  <View key={pt.date} style={{ alignItems: 'center', flex: 1 }}>
                    <Text style={{ color: theme.textMuted, fontSize: 10, marginBottom: 4 }}>
                      {pt.liters > 0 ? pt.liters : ''}
                    </Text>
                    <View
                      style={{
                        width: 20,
                        height: barH,
                        borderRadius: 8,
                        backgroundColor: pt.liters > 0 ? theme.accent : theme.surfaceAlt,
                      }}
                    />
                    <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 6, fontWeight: '600' }}>{pt.label}</Text>
                  </View>
                );
              })}
            </View>
          </Card>
        ) : (
          <EmptyState title="Loading farm overview..." message="Pull down to refresh live data." />
        )}

        {/* Quick Actions */}
        {quickActions.length > 0 ? (
          <View>
            <Text style={{ color: theme.text, fontSize: 15, fontWeight: '700', marginBottom: 10 }}>Quick Actions</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {quickActions.map((qa) => (
                <Pressable3D
                  key={qa.label}
                  onPress={() => nav.navigate(qa.tab)}
                  style={{ flex: 1 }}
                >
                  <View
                    style={[
                      s.qaTile,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.border,
                        borderTopColor: theme.bevelTop,
                        borderBottomColor: theme.bevelBottom,
                        borderBottomWidth: 4,
                        shadowColor: theme.shadowColor,
                        elevation: 6,
                      },
                    ]}
                  >
                    <View style={[s.qaIconWrap, { backgroundColor: qa.color, borderBottomWidth: 3, borderBottomColor: 'rgba(0,0,0,0.28)' }]}>
                      <MaterialCommunityIcons name={qa.icon} size={22} color="#FFFFFF" />
                    </View>
                    <Text style={{ color: theme.text, fontSize: 11, fontWeight: '700', textAlign: 'center', marginTop: 6 }} numberOfLines={1}>
                      {qa.label}
                    </Text>
                  </View>
                </Pressable3D>
              ))}
            </View>
          </View>
        ) : null}

        {/* Feed & Inventory Stock + Low Stock Alerts */}
        {data ? (
          <Pressable onPress={() => (can('feed.read') || can('inventory.read')) && nav.navigate('Feed')}>
            <Card>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                  <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: `${theme.accent}22`, alignItems: 'center', justifyContent: 'center' }}>
                    <MaterialCommunityIcons name="barley" size={22} color={theme.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.text, fontWeight: '700', fontSize: 14 }}>Feed & Inventory Stock</Text>
                    <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                      {data.total_feed_stock_kg} kg available · {data.today_feed_consumed_kg} kg used today
                    </Text>
                  </View>
                </View>
                <View
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 12,
                    backgroundColor: data.low_stock_count > 0 ? `${theme.danger}24` : `${theme.accent}22`,
                  }}
                >
                  <Text style={{ color: data.low_stock_count > 0 ? theme.danger : theme.accent, fontSize: 11, fontWeight: '700' }}>
                    {data.low_stock_count > 0 ? `${data.low_stock_count} Low` : 'Healthy'}
                  </Text>
                </View>
              </View>

              {data.low_stock_items.length > 0 ? (
                <View style={{ marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: theme.border, gap: 6 }}>
                  {data.low_stock_items.map((item) => (
                    <View key={item.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ color: theme.warning, fontSize: 12, fontWeight: '600' }}>Low: {item.name}</Text>
                      <Text style={{ color: theme.danger, fontSize: 12, fontWeight: '700' }}>
                        {item.current_stock} / {item.low_stock_threshold} {item.unit}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </Card>
          </Pressable>
        ) : null}
      </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'stretch',
  },
  kpiCell: {
    flex: 1,
  },
  qaTile: {
    flex: 1,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  qaIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
