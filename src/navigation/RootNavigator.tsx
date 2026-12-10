import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useNavigation } from '@react-navigation/native';
import {
  createBottomTabNavigator,
  type BottomTabNavigationProp,
} from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  BookOpen,
  GearSix,
  HandsPraying,
  House,
  type Icon as PhosphorIcon,
} from 'phosphor-react-native';
import HomeScreen from '../screens/HomeScreen';
import AzkarScreen from '../screens/AzkarScreen';
import AzkarDetailScreen from '../screens/AzkarDetailScreen';
import IstigfarScreen from '../screens/IstigfarScreen';
import AddNotificationScreen from '../screens/AddNotificationScreen';
import DevToolsScreen from '../screens/DevToolsScreen';
import NotificationManagementScreen from '../screens/NotificationManagementScreen';
import SavedAddressesScreen from '../screens/SavedAddressesScreen';
import SettingsScreen from '../screens/SettingsScreen';
import { useTheme } from '../theme/ThemeProvider';
import { fontFamilies } from '../theme/typography';
import type {
  AzkarStackParamList,
  RootTabParamList,
  SettingsStackParamList,
} from './types';

const Tab = createBottomTabNavigator<RootTabParamList>();
const AzkarStack = createNativeStackNavigator<AzkarStackParamList>();
const SettingsStack = createNativeStackNavigator<SettingsStackParamList>();

function AzkarNavigator() {
  const { colors } = useTheme();

  return (
    <AzkarStack.Navigator
      initialRouteName="AzkarList"
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.text,
        headerTitleStyle: {
          color: colors.text,
          fontFamily: fontFamilies.cairoSemiBold,
        },
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <AzkarStack.Screen name="AzkarList" component={AzkarScreen} />
      <AzkarStack.Screen name="AzkarDetail" component={AzkarDetailScreen} />
    </AzkarStack.Navigator>
  );
}

function SettingsNavigator() {
  const { colors } = useTheme();

  return (
    <SettingsStack.Navigator
      initialRouteName="SettingsMain"
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <SettingsStack.Screen name="SettingsMain" component={SettingsScreen} />
      <SettingsStack.Screen
        name="NotificationManagement"
        component={NotificationManagementScreen}
      />
      <SettingsStack.Screen
        name="AddNotification"
        component={AddNotificationScreen}
      />
      <SettingsStack.Screen
        name="SavedAddresses"
        component={SavedAddressesScreen}
      />
      <SettingsStack.Screen name="DevTools" component={DevToolsScreen} />
    </SettingsStack.Navigator>
  );
}

interface AnimatedTabIconProps {
  icon: PhosphorIcon;
  color: string;
  focused: boolean;
}

/**
 * Tab icon wrapper that plays a subtle scale bounce (1 -> 0.85 -> 1) on tabPress.
 */
export function AnimatedTabIcon({
  icon: Icon,
  color,
  focused,
}: AnimatedTabIconProps) {
  const navigation = useNavigation<BottomTabNavigationProp<RootTabParamList>>();
  const scale = useSharedValue(1);

  useEffect(() => {
    const unsubscribe = navigation.addListener('tabPress', () => {
      scale.value = withSequence(
        withTiming(0.85, { duration: 90 }),
        withSpring(1, { damping: 10, stiffness: 240 })
      );
    });

    return unsubscribe;
  }, [navigation, scale]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <Icon
        color={color}
        size={26}
        weight={focused ? 'fill' : 'regular'}
      />
    </Animated.View>
  );
}

export function RootNavigator() {
  const { colors } = useTheme();

  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerShown: false,
        headerStyle: { backgroundColor: colors.card },
        headerTintColor: colors.text,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: [
          styles.tabBar,
          {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
          },
        ],
        tabBarLabelStyle: styles.tabBarLabel,
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          title: 'الرئيسية',
          tabBarIcon: ({ color, focused }) => (
            <AnimatedTabIcon icon={House} color={color} focused={focused} />
          ),
        }}
      />
      <Tab.Screen
        name="Azkar"
        component={AzkarNavigator}
        options={{
          title: 'الأذكار',
          tabBarIcon: ({ color, focused }) => (
            <AnimatedTabIcon icon={BookOpen} color={color} focused={focused} />
          ),
        }}
      />
      <Tab.Screen
        name="Istigfar"
        component={IstigfarScreen}
        options={{
          title: 'الاستغفار',
          tabBarIcon: ({ color, focused }) => (
            <AnimatedTabIcon
              icon={HandsPraying}
              color={color}
              focused={focused}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsNavigator}
        options={{
          title: 'الإعدادات',
          tabBarIcon: ({ color, focused }) => (
            <AnimatedTabIcon icon={GearSix} color={color} focused={focused} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

export default RootNavigator;

const styles = StyleSheet.create({
  tabBar: {
    direction: 'rtl',
    borderTopWidth: 1,
    height: 64,
    paddingBottom: 8,
    paddingTop: 6,
  },
  tabBarLabel: {
    fontFamily: fontFamilies.cairoSemiBold,
    fontSize: 12,
    writingDirection: 'rtl',
  },
});
