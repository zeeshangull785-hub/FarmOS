import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { ImageBackground, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api, ApiError } from '../api/client';
import { AUTH_COLORS, AuthInput, AuthPrimaryButton, FarmOSBrandHeader } from '../components/AuthUI';

const FARM_HERO_BG = require('../../assets/3d/farm_hero_bg.jpg');

export default function ForgotPasswordScreen({ onGoLogin }: { onGoLogin: () => void }) {
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [login, setLogin] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [info, setInfo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const requestCode = async () => {
    if (!login.trim()) {
      setError('Enter your username or email.');
      return;
    }
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      const res = await api<{ message_sent: boolean; dev_reset_code?: string }>('/auth/forgot-password', {
        method: 'POST',
        body: { login: login.trim() },
        auth: false,
      });
      setInfo(
        res.dev_reset_code
          ? `Reset code generated (dev mode): ${res.dev_reset_code}`
          : 'If your account exists, a 6-digit reset code has been sent.',
      );
      setStep('reset');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async () => {
    if (code.trim().length !== 6) {
      setError('Enter the 6-digit reset code.');
      return;
    }
    if (password.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api('/auth/reset-password', {
        method: 'POST',
        body: { login: login.trim(), code: code.trim(), password, password_confirmation: confirm },
        auth: false,
      });
      setInfo('Password updated! You can now sign in.');
      setTimeout(onGoLogin, 1200);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Reset failed.');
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
        <FarmOSBrandHeader subtitle={step === 'request' ? 'Reset Your Password' : 'Enter Reset Code'} />

        {info ? <Text style={s.infoText}>{info}</Text> : null}
        {error ? <Text style={s.errorText}>{error}</Text> : null}

        {step === 'request' ? (
          <>
            <AuthInput
              icon="mail-outline"
              placeholder="Username or Email"
              value={login}
              onChangeText={setLogin}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <AuthPrimaryButton title="Send Reset Code" onPress={requestCode} loading={busy} />
          </>
        ) : (
          <>
            <AuthInput
              icon="key-outline"
              placeholder="6-Digit Reset Code"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              maxLength={6}
            />
            <AuthInput icon="lock-closed-outline" placeholder="New Password" value={password} onChangeText={setPassword} isPassword />
            <AuthInput icon="shield-checkmark-outline" placeholder="Confirm New Password" value={confirm} onChangeText={setConfirm} isPassword />
            <AuthPrimaryButton title="Update Password" onPress={resetPassword} loading={busy} />
          </>
        )}

        <View style={s.footerRow}>
          <Pressable onPress={onGoLogin} hitSlop={8}>
            <Text style={s.footerLink}>← Back to Login</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: AUTH_COLORS.bg },
  bgArt: { position: 'absolute', top: 0, left: 0, right: 0, height: 290 },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 26, paddingVertical: 32 },
  infoText: { color: AUTH_COLORS.lime, textAlign: 'center', marginBottom: 16, fontSize: 13 },
  errorText: { color: AUTH_COLORS.danger, textAlign: 'center', marginBottom: 16, fontSize: 13 },
  footerRow: { alignItems: 'center', marginTop: 26 },
  footerLink: { color: AUTH_COLORS.lime, fontSize: 14, fontWeight: '700' },
});
