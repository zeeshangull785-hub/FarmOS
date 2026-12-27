import NetInfo from '@react-native-community/netinfo';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import AuthFlow from './src/navigation/AuthFlow';
import MainNavigator from './src/navigation/MainNavigator';
import SetNewPasswordScreen from './src/screens/SetNewPasswordScreen';
import { ThemeProvider, useTheme } from './src/theme/ThemeProvider';

function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  useEffect(() => NetInfo.addEventListener((s) => setOffline(s.isConnected === false)), []);
  if (!offline) return null;
  return (
    <View style={{ backgroundColor: '#B26A00', padding: 8 }}>
      <Text style={{ color: '#fff', textAlign: 'center' }}>No connection — changes cannot be saved until you are back online.</Text>
    </View>
  );
}

// Role-aware routing: the signed-in role & permissions decide visible tabs; the server enforces every endpoint.
function Root() {
  const { user, loading } = useAuth();
  const { theme } = useTheme();
  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.primary }}>
        <ActivityIndicator color={theme.accent} size="large" />
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <OfflineBanner />
      {user ? (user.must_change_password ? <SetNewPasswordScreen /> : <MainNavigator />) : <AuthFlow />}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <Root />
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
