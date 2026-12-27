import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Button, Card } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';

/** Compact translucent popup dialog for signing out cleanly without leaving context. */
export default function LogoutScreen() {
  const { theme } = useTheme();
  const { user, logout } = useAuth();
  const nav = useNavigation<any>();
  const [busy, setBusy] = useState(false);

  const handleLogout = async () => {
    setBusy(true);
    try {
      await logout();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={s.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => !busy && nav.goBack()} />

      <View style={s.dialogWrap}>
        <Card style={{ padding: 20 }}>
          <View style={{ alignItems: 'center', marginBottom: 14 }}>
            <View style={[s.iconBadge, { backgroundColor: `${theme.danger}22`, borderColor: `${theme.danger}55` }]}>
              <Ionicons name="log-out-outline" size={26} color={theme.danger} />
            </View>
            <Text style={{ color: theme.text, fontSize: 19, fontWeight: '900', marginTop: 10 }}>
              Logout from FarmOS?
            </Text>
            <Text style={{ color: theme.textMuted, fontSize: 13, textAlign: 'center', marginTop: 6, lineHeight: 19 }}>
              Thanks for managing your farm with FarmOS, {user?.name ?? 'Partner'}! See you back soon.
            </Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
            <View style={{ flex: 1 }}>
              <Button title="Cancel" variant="ghost" onPress={() => nav.goBack()} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title="Logout" variant="danger" loading={busy} onPress={handleLogout} />
            </View>
          </View>
        </Card>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  dialogWrap: {
    width: '100%',
    maxWidth: 360,
  },
  iconBadge: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
