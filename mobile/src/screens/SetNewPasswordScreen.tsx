import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { ImageBackground, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../api/client';
import { AUTH_COLORS, AuthInput, AuthPrimaryButton, FarmOSBrandHeader } from '../components/AuthUI';
import { useAuth } from '../context/AuthContext';

const FARM_HERO_BG = require('../../assets/3d/farm_hero_bg.jpg');

/**
 * Forced first-login password setup for Staff & Doctor accounts provisioned by the Farm Owner
 * with a one-time temporary password.
 */
export default function SetNewPasswordScreen() {
  const { user, changePassword, logout } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (password.length < 6) {
      setError('Your new password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await changePassword(password, confirm);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not update password. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ImageBackground source={FARM_HERO_BG} style={s.bgArt} imageStyle={{ opacity: 0.34 }} resizeMode="cover">
        <LinearGradient colors={['rgba(7,23,14,0.2)', 'rgba(7,23,14,0.88)', AUTH_COLORS.bg]} style={StyleSheet.absoluteFill} />
      </ImageBackground>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <FarmOSBrandHeader subtitle="Set Your Personal Password" />

        <View style={s.infoBox}>
          <Text style={s.infoText}>
            Welcome, {user?.name ?? 'Team Member'}! Your Farm Owner created your {user?.role} account with a temporary
            password. Create your own private password to continue.
          </Text>
        </View>

        <AuthInput icon="lock-closed-outline" placeholder="New Password (min 6 chars)" value={password} onChangeText={setPassword} isPassword />
        <AuthInput icon="shield-checkmark-outline" placeholder="Confirm New Password" value={confirm} onChangeText={setConfirm} isPassword />

        {error ? <Text style={s.errorText}>{error}</Text> : null}

        <AuthPrimaryButton title="Save Password & Continue" onPress={submit} loading={busy} />

        <Pressable onPress={logout} style={{ alignItems: 'center', marginTop: 22 }} hitSlop={8}>
          <Text style={s.logoutLink}>Sign out instead</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: AUTH_COLORS.bg },
  bgArt: { position: 'absolute', top: 0, left: 0, right: 0, height: 290 },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 26, paddingVertical: 30 },
  infoBox: {
    backgroundColor: 'rgba(18, 42, 29, 0.92)',
    borderColor: 'rgba(107, 224, 31, 0.35)',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginBottom: 18,
  },
  infoText: { color: '#D2E7D8', fontSize: 13, lineHeight: 19, textAlign: 'center' },
  errorText: { color: AUTH_COLORS.danger, textAlign: 'center', marginBottom: 14, fontSize: 13 },
  logoutLink: { color: AUTH_COLORS.textMuted, fontSize: 13, fontWeight: '600' },
});
