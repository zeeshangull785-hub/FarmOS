import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { ImageBackground, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../api/client';
import { AUTH_COLORS, AuthInput, AuthPrimaryButton, FarmOSBrandHeader } from '../components/AuthUI';
import { useAuth } from '../context/AuthContext';
import { tokenStore } from '../storage/tokenStore';

const FARM_HERO_BG = require('../../assets/3d/farm_hero_bg.jpg');

interface Props {
  onGoRegister: () => void;
  onGoForgot: () => void;
}

export default function LoginScreen({ onGoRegister, onGoForgot }: Props) {
  const { login, notice } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [errors, setErrors] = useState<{ username?: string; password?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pinInfo, setPinInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([tokenStore.getSavedLogin(), tokenStore.getSavedPassword()]).then(([savedUser, savedPass]) => {
      if (savedUser) setUsername(savedUser);
      if (savedPass) setPassword(savedPass);
    });
  }, []);

  const submit = async () => {
    const e: typeof errors = {};
    if (!username.trim()) e.username = 'Enter your username or email.';
    if (!password) e.password = 'Enter your password.';
    setErrors(e);
    setFormError(null);
    setPinInfo(null);
    if (Object.keys(e).length) return;

    setBusy(true);
    try {
      await login(username.trim(), password, rememberMe);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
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
        <FarmOSBrandHeader subtitle="Login to Continue" />

        {notice ? (
          <View style={s.banner}>
            <Ionicons name="alert-circle-outline" size={18} color={AUTH_COLORS.warning} />
            <Text style={s.bannerText}>{notice}</Text>
          </View>
        ) : null}

        <AuthInput
          icon="person-outline"
          placeholder="Username or Email"
          value={username}
          onChangeText={setUsername}
          autoCapitalize="none"
          autoCorrect={false}
          error={errors.username}
        />

        <AuthInput
          icon="lock-closed-outline"
          placeholder="Password"
          value={password}
          onChangeText={setPassword}
          isPassword
          error={errors.password}
        />

        {/* Remember Me + Forgot Password */}
        <View style={s.optionsRow}>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: rememberMe }}
            onPress={() => setRememberMe((v) => !v)}
            style={s.rememberBtn}
            hitSlop={8}
          >
            <Ionicons
              name={rememberMe ? 'checkbox' : 'square-outline'}
              size={20}
              color={rememberMe ? AUTH_COLORS.lime : AUTH_COLORS.textMuted}
            />
            <Text style={s.rememberText}>Remember me</Text>
          </Pressable>

          <Pressable onPress={onGoForgot} hitSlop={8}>
            <Text style={s.forgotText}>Forgot Password?</Text>
          </Pressable>
        </View>

        {formError ? <Text style={s.formError}>{formError}</Text> : null}

        <AuthPrimaryButton title="Login" onPress={submit} loading={busy} />

        {/* Divider matching approved mockup */}
        <View style={s.dividerRow}>
          <View style={s.dividerLine} />
          <Text style={s.dividerText}>or</Text>
          <View style={s.dividerLine} />
        </View>

        {/* Login with PIN button from approved mockup */}
        <Pressable
          accessibilityRole="button"
          onPress={() => setPinInfo('Sign in with your username and password first to enable quick PIN on this device.')}
          style={({ pressed }) => [s.pinBtn, { opacity: pressed ? 0.8 : 1 }]}
        >
          <Ionicons name="finger-print-outline" size={22} color="#E0EFE5" style={{ marginRight: 10 }} />
          <Text style={s.pinBtnText}>Login with PIN</Text>
        </Pressable>

        {pinInfo ? <Text style={s.pinInfo}>{pinInfo}</Text> : null}

        {/* User Registration link */}
        <View style={s.footerRow}>
          <Text style={s.footerMuted}>Don&apos;t have an account? </Text>
          <Pressable onPress={onGoRegister} hitSlop={8}>
            <Text style={s.footerLink}>Register</Text>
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
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#2B2412',
    borderColor: '#5B481B',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 16,
  },
  bannerText: { color: AUTH_COLORS.warning, flex: 1, fontSize: 13 },
  optionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
    marginBottom: 20,
  },
  rememberBtn: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rememberText: { color: '#D3E5D9', fontSize: 14 },
  forgotText: { color: AUTH_COLORS.lime, fontSize: 14, fontWeight: '600' },
  formError: { color: AUTH_COLORS.danger, textAlign: 'center', marginBottom: 14, fontSize: 13 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 18 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#1E3A29' },
  dividerText: { color: AUTH_COLORS.textMuted, marginHorizontal: 14, fontSize: 13 },
  pinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 52,
    borderRadius: 16,
    backgroundColor: AUTH_COLORS.outlineBtnBg,
    borderWidth: 1,
    borderColor: '#2A4D38',
  },
  pinBtnText: { color: '#E8F4EC', fontSize: 15, fontWeight: '600' },
  pinInfo: { color: AUTH_COLORS.textMuted, textAlign: 'center', fontSize: 12, marginTop: 10 },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 28 },
  footerMuted: { color: AUTH_COLORS.textMuted, fontSize: 14 },
  footerLink: { color: AUTH_COLORS.lime, fontSize: 14, fontWeight: '700' },
});
