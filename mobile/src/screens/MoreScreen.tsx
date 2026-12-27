import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Card, Pressable3D } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';

export default function MoreScreen() {
  const { theme } = useTheme();
  const { user } = useAuth();
  const nav = useNavigation<any>();

  const can = (perm: string) =>
    !!user && (user.role === 'admin' || user.permissions.includes('*') || user.permissions.includes(perm));

  const items = [
    can('vet.read') && {
      title: 'Doctor Chat & Panel',
      subtitle: 'WhatsApp-style farm clinical brief & doctor chat',
      icon: 'chatbubbles-outline',
      color: '#6BE01F',
      route: 'DoctorInbox',
    },
    can('finance.read') && {
      title: 'Finance & Profit/Loss',
      subtitle: 'Income, auto-linked expenses & P&L',
      icon: 'wallet-outline',
      color: '#10B981',
      route: 'Finance',
    },
    can('reports.read') && {
      title: 'Reports & Analytics',
      subtitle: 'All 16 V1 farm & financial reports',
      icon: 'bar-chart-outline',
      color: '#3B82F6',
      route: 'Reports',
    },
    {
      title: 'Notifications & Reminders',
      subtitle: 'Vaccinations, calving, low stock & alerts',
      icon: 'notifications-outline',
      color: '#F59E0B',
      route: 'Notifications',
    },
    {
      title: 'Settings & Profile',
      subtitle: user?.role === 'admin' ? 'Theme, users & logout' : 'Theme, profile & logout',
      icon: 'settings-outline',
      color: '#8B5CF6',
      route: 'Settings',
    },
  ].filter(Boolean) as { title: string; subtitle: string; icon: any; color: string; route: string }[];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.bg }} contentContainerStyle={{ padding: spacing.md, gap: 12 }}>
      {items.map((item) => (
        <Pressable3D key={item.route} onPress={() => nav.navigate(item.route)}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={[s.iconBox, { backgroundColor: `${item.color}24`, borderBottomWidth: 3, borderBottomColor: `${item.color}55` }]}>
              <Ionicons name={item.icon} size={22} color={item.color} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15 }}>{item.title}</Text>
              <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>{item.subtitle}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
          </Card>
        </Pressable3D>
      ))}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  iconBox: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
});
