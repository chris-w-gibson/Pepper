import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  Dimensions,
} from 'react-native';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { usePepperContext } from '../../contexts/PepperContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const TAB_ICONS: Record<string, string> = {
  Discovery: 'compass',
  Matches: 'heart',
  Messages: 'chatbubbles',
  Pepper: 'flame',
  Profile: 'person',
};

export function TabBarWithPepper({ state, descriptors, navigation }: BottomTabBarProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { balance, isLoading } = usePepperContext();
  
  const tabAnimations = useRef(
    state.routes.map(() => new Animated.Value(0))
  ).current;
  
  const pepperPulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Animate active tab
    tabAnimations.forEach((anim, index) => {
      Animated.spring(anim, {
        toValue: state.index === index ? 1 : 0,
        tension: 50,
        friction: 7,
        useNativeDriver: true,
      }).start();
    });
  }, [state.index]);

  useEffect(() => {
    // Pulse pepper tab occasionally
    const pulseInterval = setInterval(() => {
      Animated.sequence([
        Animated.timing(pepperPulse, {
          toValue: 1.2,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(pepperPulse, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    }, 10000);

    return () => clearInterval(pulseInterval);
  }, []);

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: theme.colors.card,
          borderTopColor: theme.colors.border,
          paddingBottom: insets.bottom,
        },
      ]}
    >
      {/* Pepper Balance Display */}
      <View style={[styles.pepperBalance, { backgroundColor: theme.colors.surface }]}>
        <Ionicons name="flame" size={16} color={theme.colors.primary} />
        <Text style={[styles.balanceText, { color: theme.colors.text }]}>
          {isLoading ? '...' : balance.toLocaleString()}
        </Text>
      </View>

      {/* Tab Items */}
      <View style={styles.tabs}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label = options.tabBarLabel ?? options.title ?? route.name;
          const isFocused = state.index === index;
          const isPepperTab = route.name === 'Pepper';

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });

            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          const onLongPress = () => {
            navigation.emit({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          const scale = tabAnimations[index].interpolate({
            inputRange: [0, 1],
            outputRange: [1, 1.1],
          });

          const translateY = tabAnimations[index].interpolate({
            inputRange: [0, 1],
            outputRange: [0, -2],
          });

          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? { selected: true } : {}}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              testID={options.tabBarTestID}
              onPress={onPress}
              onLongPress={onLongPress}
              style={styles.tab}
            >
              <Animated.View
                style={[
                  styles.tabContent,
                  {
                    transform: [
                      { scale: isPepperTab ? pepperPulse : scale },
                      { translateY },
                    ],
                  },
                ]}
              >
                <Ionicons
                  name={TAB_ICONS[route.name] as any}
                  size={24}
                  color={
                    isFocused
                      ? theme.colors.primary
                      : theme.colors.textSecondary
                  }
                />
                {isPepperTab && balance > 0 && !isLoading && (
                  <View style={[styles.badge, { backgroundColor: theme.colors.primary }]}>
                    <Text style={styles.badgeText}>{balance > 99 ? '99+' : balance}</Text>
                  </View>
                )}
              </Animated.View>
              <Text
                style={[
                  styles.label,
                  {
                    color: isFocused
                      ? theme.colors.primary
                      : theme.colors.textSecondary,
                  },
                ]}
              >
                {label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderTopWidth: StyleSheet.hairlineWidth,
    position: 'relative',
  },
  pepperBalance: {
    position: 'absolute',
    top: -30,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  balanceText: {
    fontSize: 14,
    fontWeight: '600',
  },
  tabs: {
    flexDirection: 'row',
    paddingTop: 8,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
  },
  tabContent: {
    position: 'relative',
    marginBottom: 4,
  },
  label: {
    fontSize: 11,
    fontWeight: '500',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: 'white',
    fontSize: 10,
    fontWeight: '600',
  },
});