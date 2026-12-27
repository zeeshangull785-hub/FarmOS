import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { useAuth } from '../context/AuthContext';
import AnimalDetailScreen from '../screens/AnimalDetailScreen';
import AnimalsScreen from '../screens/AnimalsScreen';
import DashboardScreen from '../screens/DashboardScreen';
import DoctorAlertsScreen from '../screens/DoctorAlertsScreen';
import DoctorFarmChatScreen from '../screens/DoctorFarmChatScreen';
import DoctorInboxScreen from '../screens/DoctorInboxScreen';
import DoctorProfileScreen from '../screens/DoctorProfileScreen';
import FeedInventoryScreen from '../screens/FeedInventoryScreen';
import FinanceScreen from '../screens/FinanceScreen';
import LogoutScreen from '../screens/LogoutScreen';
import MilkProductionScreen from '../screens/MilkProductionScreen';
import MoreScreen from '../screens/MoreScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import ReportsScreen from '../screens/ReportsScreen';
import SalesScreen from '../screens/SalesScreen';
import SettingsScreen from '../screens/SettingsScreen';
import VeterinaryScreen from '../screens/VeterinaryScreen';
import { useTheme } from '../theme/ThemeProvider';

const Tab = createBottomTabNavigator();
const RootStack = createNativeStackNavigator();
const AnimalStack = createNativeStackNavigator();
const DoctorPanelStack = createNativeStackNavigator();
const DoctorAlertsStack = createNativeStackNavigator();
const MoreStack = createNativeStackNavigator();

function DoctorPanelStackScreen() {
  const { theme } = useTheme();
  return (
    <DoctorPanelStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: theme.headerBg },
        headerTintColor: '#FFFFFF',
        headerShadowVisible: false,
      }}
    >
      <DoctorPanelStack.Screen name="DoctorInbox" component={DoctorInboxScreen} options={{ title: 'Doctor Panel · Farms' }} />
      <DoctorPanelStack.Screen name="DoctorFarmChat" component={DoctorFarmChatScreen} options={{ title: 'Farm Chat' }} />
    </DoctorPanelStack.Navigator>
  );
}

function DoctorAlertsStackScreen() {
  const { theme } = useTheme();
  return (
    <DoctorAlertsStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: theme.headerBg },
        headerTintColor: '#FFFFFF',
        headerShadowVisible: false,
      }}
    >
      <DoctorAlertsStack.Screen name="DoctorAlertsHome" component={DoctorAlertsScreen} options={{ title: 'Farm Alerts' }} />
      <DoctorAlertsStack.Screen name="DoctorFarmChat" component={DoctorFarmChatScreen} options={{ title: 'Farm Chat' }} />
    </DoctorAlertsStack.Navigator>
  );
}

function MoreStackScreen() {
  const { theme } = useTheme();
  return (
    <MoreStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: theme.headerBg },
        headerTintColor: '#FFFFFF',
        headerShadowVisible: false,
      }}
    >
      <MoreStack.Screen name="MoreHome" component={MoreScreen} options={{ title: 'More' }} />
      <MoreStack.Screen name="DoctorInbox" component={DoctorInboxScreen} options={{ title: 'Doctor Chat & Farms' }} />
      <MoreStack.Screen name="DoctorFarmChat" component={DoctorFarmChatScreen} options={{ title: 'Doctor Chat' }} />
      <MoreStack.Screen name="Finance" component={FinanceScreen} options={{ title: 'Finance & P/L' }} />
      <MoreStack.Screen name="Reports" component={ReportsScreen} options={{ title: 'Reports & Analytics' }} />
      <MoreStack.Screen name="Notifications" component={NotificationsScreen} options={{ title: 'Alerts & Reminders' }} />
      <MoreStack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings & Profile' }} />
    </MoreStack.Navigator>
  );
}

function AnimalsStackScreen() {
  const { theme } = useTheme();
  return (
    <AnimalStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: theme.headerBg },
        headerTintColor: '#FFFFFF',
        headerShadowVisible: false,
      }}
    >
      <AnimalStack.Screen name="AnimalsList" component={AnimalsScreen} options={{ title: 'Animals' }} />
      <AnimalStack.Screen name="AnimalDetail" component={AnimalDetailScreen} options={{ title: 'Animal Profile' }} />
    </AnimalStack.Navigator>
  );
}

export default function MainNavigator() {
  const { theme } = useTheme();
  const { user } = useAuth();

  const can = (perm: string) => {
    if (!user) return false;
    return user.role === 'admin' || user.permissions.includes('*') || user.permissions.includes(perm);
  };

  function MainTabs() {
    if (user?.role === 'doctor') {
      return (
        <Tab.Navigator
          screenOptions={{
            headerStyle: { backgroundColor: theme.headerBg },
            headerTintColor: '#FFFFFF',
            headerShadowVisible: false,
            tabBarStyle: {
              backgroundColor: theme.headerBg,
              borderTopColor: theme.bevelTop,
              borderTopWidth: 1.5,
              height: 68,
              paddingBottom: 9,
              paddingTop: 7,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: -4 },
              shadowOpacity: 0.32,
              shadowRadius: 12,
              elevation: 14,
            },
            tabBarActiveTintColor: theme.accent,
            tabBarInactiveTintColor: theme.textMuted,
            tabBarLabelStyle: { fontSize: 12, fontWeight: '700' },
          }}
        >
          <Tab.Screen
            name="DoctorChats"
            component={DoctorPanelStackScreen}
            options={{
              title: 'Chats',
              headerShown: false,
              tabBarIcon: ({ color, size }) => <Ionicons name="chatbubbles-outline" size={size} color={color} />,
            }}
          />
          <Tab.Screen
            name="DoctorAlerts"
            component={DoctorAlertsStackScreen}
            options={{
              title: 'Alerts',
              headerShown: false,
              tabBarIcon: ({ color, size }) => <Ionicons name="notifications-outline" size={size} color={color} />,
            }}
          />
          <Tab.Screen
            name="DoctorProfile"
            component={DoctorProfileScreen}
            options={{
              title: 'My Profile',
              headerTitle: 'Doctor Profile',
              tabBarIcon: ({ color, size }) => <Ionicons name="person-circle-outline" size={size} color={color} />,
            }}
          />
        </Tab.Navigator>
      );
    }

    return (
      <Tab.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: theme.headerBg },
          headerTintColor: '#FFFFFF',
          headerShadowVisible: false,
          tabBarStyle: {
            backgroundColor: theme.headerBg,
            borderTopColor: theme.bevelTop,
            borderTopWidth: 1.5,
            height: 68,
            paddingBottom: 9,
            paddingTop: 7,
            shadowColor: '#000',
            shadowOffset: { width: 0, height: -4 },
            shadowOpacity: 0.32,
            shadowRadius: 12,
            elevation: 14,
          },
          tabBarActiveTintColor: theme.accent,
          tabBarInactiveTintColor: theme.textMuted,
          tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
        }}
      >
        <Tab.Screen
          name="Home"
          component={DashboardScreen}
          options={{
            title: 'Home',
            headerShown: false,
            tabBarIcon: ({ color, size }) => <Ionicons name="grid-outline" size={size} color={color} />,
          }}
        />
        {can('animals.read') ? (
          <Tab.Screen
            name="Animals"
            component={AnimalsStackScreen}
            options={{
              headerShown: false,
              tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="cow" size={size + 2} color={color} />,
            }}
          />
        ) : null}
        {can('milk.read') ? (
          <Tab.Screen
            name="Milk"
            component={MilkProductionScreen}
            options={{
              title: 'Milk',
              tabBarIcon: ({ color, size }) => <Ionicons name="water-outline" size={size} color={color} />,
            }}
          />
        ) : null}
        {can('sales.read') ? (
          <Tab.Screen
            name="Sales"
            component={SalesScreen}
            options={{
              title: 'Sales',
              tabBarIcon: ({ color, size }) => <Ionicons name="cash-outline" size={size} color={color} />,
            }}
          />
        ) : null}
        {can('feed.read') || can('inventory.read') ? (
          <Tab.Screen
            name="Feed"
            component={FeedInventoryScreen}
            options={{
              title: 'Feed',
              headerTitle: 'Feed & Stock',
              tabBarIcon: ({ color, size }) => <MaterialCommunityIcons name="barley" size={size + 1} color={color} />,
            }}
          />
        ) : null}
        {can('vet.read') || can('medicines.read') || can('vaccinations.read') || can('breeding.read') ? (
          <Tab.Screen
            name="Vet"
            component={VeterinaryScreen}
            options={{
              title: 'Vet',
              headerTitle: 'Veterinary & Breeding',
              tabBarIcon: ({ color, size }) => <Ionicons name="medkit-outline" size={size} color={color} />,
            }}
          />
        ) : null}
        <Tab.Screen
          name="More"
          component={MoreStackScreen}
          options={{
            title: 'More',
            headerShown: false,
            tabBarIcon: ({ color, size }) => <Ionicons name="ellipsis-horizontal-circle-outline" size={size} color={color} />,
          }}
        />
      </Tab.Navigator>
    );
  }

  return (
    <NavigationContainer>
      <RootStack.Navigator screenOptions={{ headerShown: false }}>
        <RootStack.Screen name="MainTabs" component={MainTabs} />
        <RootStack.Screen
          name="Logout"
          component={LogoutScreen}
          options={{ presentation: 'transparentModal', animation: 'fade' }}
        />
      </RootStack.Navigator>
    </NavigationContainer>
  );
}
