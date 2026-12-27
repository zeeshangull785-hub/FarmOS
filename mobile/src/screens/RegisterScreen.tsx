import { LinearGradient } from 'expo-linear-gradient';
import React, { useState } from 'react';
import { ImageBackground, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ApiError } from '../api/client';
import { AUTH_COLORS, AuthInput, AuthPrimaryButton, FarmOSBrandHeader } from '../components/AuthUI';
import { useAuth } from '../context/AuthContext';

const FARM_HERO_BG = require('../../assets/3d/farm_hero_bg.jpg');

/**
 * Public registration is exclusively for Farm Owners (Admin).
 * Staff and Doctors receive a one-time temporary password from their Farm Owner and sign in via Login.
 */
export default function RegisterScreen({ onGoLogin }: { onGoLogin: () => void }) {
  const { register, verifyEmail, resendVerification } = useAuth();
  const [step, setStep] = useState<'form' | 'verify'>('form');
  const [name, setName] = useState('');
  const [farmName, setFarmName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const [verificationToken, setVerificationToken] = useState('');
  const [code, setCode] = useState('');
  const [info, setInfo] = useState<string | null>(null);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = 'Full name is required.';
    if (username.trim().length < 3) e.username = 'Username must be at least 3 characters.';
    if (!email.includes('@')) e.email = 'Enter a valid email address.';
    if (password.length < 6) e.password = 'Password must be at least 6 characters.';
    if (password !== confirm) e.confirm = 'Passwords do not match.';
    setErrors(e);
    setFormError(null);
    if (Object.keys(e).length) return;

    setBusy(true);
    try {
      const res = await register({
        name: name.trim(),
        farm_name: farmName.trim() || undefined,
        username: username.trim(),
        email: email.trim(),
        password,
        password_confirmation: confirm,
      });
      setVerificationToken(res.verification_token);
      setInfo(
        res.dev_verification_code
          ? `Verification code sent to ${res.email} (dev code: ${res.dev_verification_code})`
          : `We sent a 6-digit verification code to ${res.email}. Enter it below to verify your account.`,
      );
      setStep('verify');
    } catch (err) {
      if (err instanceof ApiError) {
        const fieldErrors: Record<string, string> = {};
        Object.entries(err.errors || {}).forEach(([k, v]) => {
          if (Array.isArray(v) && v[0]) fieldErrors[k] = v[0];
        });
        if (Object.keys(fieldErrors).length) setErrors(fieldErrors);
        setFormError(err.message);
      } else {
        setFormError('Could not create account. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const submitVerify = async () => {
    if (code.trim().length !== 6) {
      setFormError('Enter the 6-digit verification code sent to your email.');
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      await verifyEmail(email.trim(), code.trim(), verificationToken);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Verification failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async () => {
    setBusy(true);
    setFormError(null);
    try {
      const res = await resendVerification(email.trim());
      if (res.verification_token) setVerificationToken(res.verification_token);
      setInfo(
        res.dev_verification_code
          ? `New verification code sent (dev code: ${res.dev_verification_code})`
          : `A new 6-digit code was sent to ${email.trim()}.`,
      );
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Could not resend code.');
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
        <FarmOSBrandHeader subtitle={step === 'form' ? 'Register Farm Owner Account' : 'Verify Your Email'} />

        {step === 'form' ? (
          <>
            <AuthInput icon="person-circle-outline" placeholder="Owner Full Name *" value={name} onChangeText={setName} error={errors.name} />
            <AuthInput icon="business-outline" placeholder="Farm Name (e.g. Al-Madina Dairy Farm)" value={farmName} onChangeText={setFarmName} error={errors.farm_name} />
            <AuthInput
              icon="at-outline"
              placeholder="Username (e.g. farm_owner)"
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              error={errors.username}
            />
            <AuthInput
              icon="mail-outline"
              placeholder="Email Address"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              error={errors.email}
            />
            <AuthInput icon="lock-closed-outline" placeholder="Password" value={password} onChangeText={setPassword} isPassword error={errors.password} />
            <AuthInput icon="shield-checkmark-outline" placeholder="Confirm Password" value={confirm} onChangeText={setConfirm} isPassword error={errors.confirm} />

            {formError ? <Text style={s.formError}>{formError}</Text> : null}

            <AuthPrimaryButton title="Register as Farm Owner" onPress={submit} loading={busy} />

            <Text style={s.staffNote}>
              Staff or Doctor? Your Farm Owner creates your account — sign in on the Login screen with your temporary password.
            </Text>
          </>
        ) : (
          <>
            {info ? <Text style={s.infoText}>{info}</Text> : null}
            <AuthInput
              icon="key-outline"
              placeholder="6-Digit Verification Code"
              value={code}
              onChangeText={setCode}
              keyboardType="number-pad"
              maxLength={6}
            />
            {formError ? <Text style={s.formError}>{formError}</Text> : null}
            <AuthPrimaryButton title="Verify & Continue" onPress={submitVerify} loading={busy} />
            <Pressable onPress={handleResend} disabled={busy} style={{ alignItems: 'center', marginTop: 18 }} hitSlop={8}>
              <Text style={s.footerLink}>Resend Verification Code</Text>
            </Pressable>
          </>
        )}

        <View style={s.footerRow}>
          <Text style={s.footerMuted}>Already have an account? </Text>
          <Pressable onPress={onGoLogin} hitSlop={8}>
            <Text style={s.footerLink}>Login</Text>
          </Pressable>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: AUTH_COLORS.bg },
  bgArt: { position: 'absolute', top: 0, left: 0, right: 0, height: 290 },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 26, paddingVertical: 28 },
  infoText: { color: AUTH_COLORS.lime, textAlign: 'center', marginBottom: 16, fontSize: 13, lineHeight: 19 },
  formError: { color: AUTH_COLORS.danger, textAlign: 'center', marginBottom: 14, fontSize: 13 },
  staffNote: { color: AUTH_COLORS.textMuted, fontSize: 12, textAlign: 'center', marginTop: 16, lineHeight: 18 },
  footerRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 22 },
  footerMuted: { color: AUTH_COLORS.textMuted, fontSize: 14 },
  footerLink: { color: AUTH_COLORS.lime, fontSize: 14, fontWeight: '700' },
});
