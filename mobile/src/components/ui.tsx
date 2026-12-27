import { LinearGradient } from 'expo-linear-gradient';
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { radius, spacing } from '../theme/theme';
import { useTheme } from '../theme/ThemeProvider';

/** 3D layered elevated card with top-down lighting gradient, specular bevel, and extruded bottom lip. */
export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const { theme } = useTheme();
  const flat = StyleSheet.flatten(style) ?? {};
  const {
    flex,
    flexGrow,
    flexShrink,
    flexBasis,
    width,
    minWidth,
    maxWidth,
    height,
    margin,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    marginHorizontal,
    marginVertical,
    alignSelf,
    ...innerStyle
  } = flat;

  const outerStyle: ViewStyle = {
    flex,
    flexGrow,
    flexShrink,
    flexBasis,
    width,
    minWidth,
    maxWidth,
    height,
    margin,
    marginTop,
    marginBottom,
    marginLeft,
    marginRight,
    marginHorizontal,
    marginVertical,
    alignSelf,
  };

  return (
    <View
      style={[
        s.cardShadow,
        {
          shadowColor: theme.shadowColor,
          backgroundColor: theme.bevelBottom,
        },
        outerStyle,
      ]}
    >
      <LinearGradient
        colors={theme.cardGradient}
        start={{ x: 0.15, y: 0 }}
        end={{ x: 0.85, y: 1 }}
        style={[
          s.cardInner,
          flex !== undefined ? { flex: 1 } : null,
          {
            borderTopColor: theme.bevelTop,
            borderColor: theme.border,
          },
          innerStyle,
        ]}
      >
        {children}
      </LinearGradient>
    </View>
  );
}

/** 3D tactile pushable button with spring compression physics and extruded lip. */
export function Button({
  title,
  onPress,
  loading,
  variant = 'primary',
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  variant?: 'primary' | 'danger' | 'ghost';
}) {
  const { theme } = useTheme();
  const pressAnim = useRef(new Animated.Value(0)).current;

  const grad =
    variant === 'primary'
      ? theme.accentGradient
      : variant === 'danger'
        ? theme.dangerGradient
        : theme.ghostGradient;
  const lip =
    variant === 'primary'
      ? theme.accentLip
      : variant === 'danger'
        ? theme.dangerLip
        : theme.ghostLip;
  const color = variant === 'primary' ? theme.onAccent : variant === 'danger' ? '#FFFFFF' : theme.text;

  const handlePressIn = () => {
    Animated.spring(pressAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 40,
      bounciness: 4,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(pressAnim, {
      toValue: 0,
      useNativeDriver: true,
      speed: 28,
      bounciness: 8,
    }).start();
  };

  const translateY = pressAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 3] });
  const scale = pressAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.98] });

  return (
    <Pressable
      accessibilityRole="button"
      disabled={loading}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={onPress}
      style={{ opacity: loading ? 0.65 : 1 }}
    >
      <View style={[s.btnLip, { backgroundColor: lip, shadowColor: theme.shadowColor }]}>
        <Animated.View style={{ transform: [{ translateY }, { scale }] }}>
          <LinearGradient
            colors={grad}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={[
              s.btnFace,
              {
                borderTopColor: variant === 'ghost' ? theme.bevelTop : 'rgba(255,255,255,0.38)',
                borderColor: variant === 'ghost' ? theme.border : 'transparent',
                borderWidth: variant === 'ghost' ? 1 : 0,
              },
            ]}
          >
            {loading ? <ActivityIndicator color={color} /> : <Text style={[s.btnText, { color }]}>{title}</Text>}
          </LinearGradient>
        </Animated.View>
      </View>
    </Pressable>
  );
}

/** Tactile 3D pressable container for interactive cards and tiles. */
export function Pressable3D({
  children,
  onPress,
  style,
}: {
  children: React.ReactNode;
  onPress: () => void;
  style?: ViewStyle;
}) {
  const anim = useRef(new Animated.Value(0)).current;
  const scale = anim.interpolate({ inputRange: [0, 1], outputRange: [1, 0.96] });
  const translateY = anim.interpolate({ inputRange: [0, 1], outputRange: [0, 2] });

  return (
    <Pressable
      onPressIn={() => Animated.spring(anim, { toValue: 1, useNativeDriver: true, speed: 40, bounciness: 3 }).start()}
      onPressOut={() => Animated.spring(anim, { toValue: 0, useNativeDriver: true, speed: 24, bounciness: 9 }).start()}
      onPress={onPress}
      style={style}
    >
      <Animated.View style={{ transform: [{ scale }, { translateY }] }}>{children}</Animated.View>
    </Pressable>
  );
}

/** Recessed 3D input field with focus highlight glow and red asterisk for mandatory fields. */
export function Field({
  label,
  error,
  required,
  ...props
}: TextInputProps & { label: string; error?: string; required?: boolean }) {
  const { theme } = useTheme();
  const [focused, setFocused] = useState(false);
  const isMandatory = required || label.trimEnd().endsWith('*');
  const displayLabel = label.replace(/\s*\*+$/, '');

  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={{ color: theme.textMuted, fontSize: 13, fontWeight: '700', marginBottom: spacing.xs }}>
        {displayLabel}
        {isMandatory ? <Text style={{ color: theme.danger, fontWeight: '900' }}> *</Text> : null}
      </Text>
      <TextInput
        placeholderTextColor={theme.textMuted}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        style={[
          s.input,
          {
            color: theme.text,
            backgroundColor: theme.surfaceAlt,
            borderColor: error ? theme.danger : focused ? theme.accent : theme.border,
            borderBottomColor: error ? theme.danger : focused ? theme.accent : theme.bevelTop,
          },
        ]}
        {...props}
      />
      {error ? <Text style={{ color: theme.danger, fontSize: 12, marginTop: 4 }}>{error}</Text> : null}
    </View>
  );
}

/** 3D KPI Stat tile with elevated icon medallion. `value` is null until real API data arrives. */
export function StatCard({
  label,
  value,
  hint,
  icon,
  accentColor,
}: {
  label: string;
  value: string | null;
  hint?: string;
  icon?: React.ReactNode;
  accentColor?: string;
}) {
  const { theme } = useTheme();
  const badgeColor = accentColor ?? theme.accent;
  return (
    <Card style={{ flex: 1, padding: 14 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700', flex: 1, letterSpacing: 0.2 }}>
          {label}
        </Text>
        {icon ? (
          <View
            style={[
              s.iconMedallion,
              {
                backgroundColor: `${badgeColor}24`,
                borderColor: `${badgeColor}55`,
                shadowColor: badgeColor,
              },
            ]}
          >
            {icon}
          </View>
        ) : null}
      </View>
      <Text
        style={{ color: theme.text, fontSize: 22, fontWeight: '900', marginTop: 8, letterSpacing: -0.3 }}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {value ?? '—'}
      </Text>
      {hint ? <Text style={{ color: theme.textMuted, fontSize: 11, marginTop: 4 }}>{hint}</Text> : null}
    </Card>
  );
}

export function EmptyState({ title, message }: { title: string; message: string }) {
  const { theme } = useTheme();
  return (
    <Card style={{ alignItems: 'center', paddingVertical: 26 }}>
      <Text style={{ color: theme.text, fontWeight: '800', fontSize: 15 }}>{title}</Text>
      <Text style={{ color: theme.textMuted, marginTop: 6, textAlign: 'center', fontSize: 13 }}>{message}</Text>
    </Card>
  );
}

const s = StyleSheet.create({
  cardShadow: {
    borderRadius: radius.md,
    paddingBottom: 4,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 10,
    elevation: 7,
  },
  cardInner: {
    borderRadius: radius.md,
    borderWidth: 1,
    borderTopWidth: 1.5,
    padding: spacing.md,
  },
  btnLip: {
    borderRadius: radius.md,
    paddingBottom: 4,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
  btnFace: {
    borderRadius: radius.md,
    borderTopWidth: 1.5,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },
  input: {
    borderWidth: 1.2,
    borderTopWidth: 2,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
  },
  iconMedallion: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    borderBottomWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 4,
  },
});
