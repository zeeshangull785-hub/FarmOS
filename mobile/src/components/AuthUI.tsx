import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';

/** Shared dark forest-green 3D visual tokens matching assets/FarmOS_UI_Design.png */
export const AUTH_COLORS = {
  bg: '#07170E',
  bgGlow: '#0F301D',
  inputBg: '#12281B',
  inputBorder: '#264A36',
  inputBorderError: '#EF5350',
  text: '#F2F7F3',
  textMuted: '#93AF9D',
  lime: '#6BE01F',
  limeDarkText: '#07170E',
  danger: '#FF6B6B',
  warning: '#FFB74D',
  outlineBtnBg: '#102418',
};

export function FarmOSBrandHeader({ subtitle }: { subtitle: string }) {
  return (
    <View style={s.brandWrap}>
      <View style={s.logoOuter}>
        <LinearGradient colors={['#215434', '#0F2B1A']} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={s.logoCircle}>
          <MaterialCommunityIcons name="leaf" size={32} color={AUTH_COLORS.lime} style={{ marginRight: -6 }} />
          <MaterialCommunityIcons name="cow" size={34} color="#FFFFFF" />
        </LinearGradient>
      </View>
      <Text style={s.brandTitle}>
        <Text style={{ color: '#FFFFFF' }}>Farm</Text>
        <Text style={{ color: AUTH_COLORS.lime }}>OS</Text>
      </Text>
      <Text style={s.brandSubtitle}>{subtitle}</Text>
    </View>
  );
}

interface AuthInputProps extends TextInputProps {
  icon: keyof typeof Ionicons.glyphMap;
  error?: string;
  isPassword?: boolean;
}

export function AuthInput({ icon, error, isPassword, ...props }: AuthInputProps) {
  const [hidden, setHidden] = useState(Boolean(isPassword));
  const [focused, setFocused] = useState(false);

  return (
    <View style={{ marginBottom: 14 }}>
      <View
        style={[
          s.inputRow,
          focused ? { borderColor: AUTH_COLORS.lime, borderBottomColor: AUTH_COLORS.lime } : null,
          error ? { borderColor: AUTH_COLORS.inputBorderError } : null,
        ]}
      >
        <Ionicons name={icon} size={20} color={focused ? AUTH_COLORS.lime : AUTH_COLORS.textMuted} style={{ marginRight: 12 }} />
        <TextInput
          placeholderTextColor={AUTH_COLORS.textMuted}
          secureTextEntry={isPassword ? hidden : false}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          style={s.input}
          {...props}
        />
        {isPassword ? (
          <Pressable
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            onPress={() => setHidden((v) => !v)}
            hitSlop={10}
            style={{ paddingLeft: 8 }}
          >
            <Ionicons name={hidden ? 'eye-off-outline' : 'eye-outline'} size={21} color={AUTH_COLORS.textMuted} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={s.errorText}>{error}</Text> : null}
    </View>
  );
}

export function AuthPrimaryButton({ title, onPress, loading }: { title: string; onPress: () => void; loading?: boolean }) {
  const anim = useRef(new Animated.Value(0)).current;
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [0, 3.5] });
  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.98] });

  return (
    <Pressable
      accessibilityRole="button"
      disabled={loading}
      onPressIn={() => Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 40, bounciness: 4 }).start()}
      onPressOut={() => Animated.spring(anim, { toValue: 0, useNativeDriver: true, speed: 26, bounciness: 8 }).start()}
      onPress={onPress}
      style={{ opacity: loading ? 0.65 : 1 }}
    >
      <View style={s.primaryBtnLip}>
        <Animated.View style={{ transform: [{ translateY }, { scale }] }}>
          <LinearGradient colors={['#85F538', '#4AB60F']} start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }} style={s.primaryBtn}>
            {loading ? <ActivityIndicator color={AUTH_COLORS.limeDarkText} /> : <Text style={s.primaryBtnText}>{title}</Text>}
          </LinearGradient>
        </Animated.View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  brandWrap: { alignItems: 'center', marginBottom: 28 },
  logoOuter: {
    width: 90,
    height: 90,
    borderRadius: 45,
    paddingBottom: 5,
    backgroundColor: '#05110A',
    shadowColor: '#6BE01F',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 10,
    marginBottom: 14,
  },
  logoCircle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 45,
    borderWidth: 1.5,
    borderTopColor: 'rgba(134, 245, 56, 0.55)',
    borderColor: '#2B643E',
  },
  brandTitle: { fontSize: 38, fontWeight: '900', letterSpacing: 0.6 },
  brandSubtitle: { color: '#C8DDD0', fontSize: 15, marginTop: 6 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: AUTH_COLORS.inputBg,
    borderColor: AUTH_COLORS.inputBorder,
    borderWidth: 1.2,
    borderTopWidth: 2,
    borderBottomColor: 'rgba(134, 245, 56, 0.2)',
    borderRadius: 18,
    paddingHorizontal: 16,
    height: 56,
  },
  input: { flex: 1, color: AUTH_COLORS.text, fontSize: 15 },
  errorText: { color: AUTH_COLORS.danger, fontSize: 12, marginTop: 5, marginLeft: 4 },
  primaryBtnLip: {
    backgroundColor: '#2B7006',
    borderRadius: 18,
    paddingBottom: 4,
    shadowColor: '#6BE01F',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.38,
    shadowRadius: 12,
    elevation: 8,
  },
  primaryBtn: {
    borderRadius: 18,
    borderTopWidth: 1.5,
    borderTopColor: 'rgba(255,255,255,0.45)',
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: AUTH_COLORS.limeDarkText, fontSize: 17, fontWeight: '900', letterSpacing: 0.3 },
});
