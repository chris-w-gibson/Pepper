import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';

interface Props {
  count: number;
  isActive: boolean;
  showAnimation?: boolean;
  showTooltip?: string;
  size?: 'small' | 'medium' | 'large';
  style?: ViewStyle;
}

export function StreakBadge({
  count,
  isActive,
  showAnimation = false,
  showTooltip,
  size = 'medium',
  style,
}: Props) {
  const { theme } = useTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (showAnimation && isActive) {
      // Pulse animation
      Animated.loop(
        Animated.sequence([
          Animated.timing(scaleAnim, {
            toValue: 1.2,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.timing(scaleAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
        ])
      ).start();

      // Glow animation
      Animated.loop(
        Animated.sequence([
          Animated.timing(glowAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(glowAnim, {
            toValue: 0,
            duration: 1000,
            useNativeDriver: true,
          }),
        ])
      ).start();
    }
  }, [showAnimation, isActive]);

  const sizes = {
    small: {
      container: 40,
      icon: 14,
      text: 11,
      padding: 4,
    },
    medium: {
      container: 48,
      icon: 18,
      text: 13,
      padding: 6,
    },
    large: {
      container: 64,
      icon: 24,
      text: 16,
      padding: 8,
    },
  };

  const sizeConfig = sizes[size];
  const backgroundColor = isActive ? '#FF6B6B' : theme.colors.disabled;
  const iconColor = isActive ? '#FFF' : theme.colors.textSecondary;

  return (
    <Animated.View
      style={[
        styles.container,
        {
          minWidth: sizeConfig.container,
          transform: [{ scale: scaleAnim }],
        },
        style,
      ]}
    >
      {showAnimation && isActive && (
        <Animated.View
          style={[
            styles.glowEffect,
            {
              opacity: glowAnim,
              backgroundColor,
            },
          ]}
        />
      )}
      
      <View
        style={[
          styles.badge,
          {
            backgroundColor,
            paddingHorizontal: sizeConfig.padding,
            paddingVertical: sizeConfig.padding / 2,
          },
        ]}
      >
        <Ionicons 
          name="flame" 
          size={sizeConfig.icon} 
          color={iconColor}
        />
        <Text
          style={[
            styles.count,
            {
              fontSize: sizeConfig.text,
              color: iconColor,
            },
          ]}
        >
          {count}
        </Text>
      </View>

      {showTooltip && (
        <View style={[styles.tooltip, { backgroundColor: theme.colors.surface }]}>
          <Text style={[styles.tooltipText, { color: theme.colors.textSecondary }]}>
            {showTooltip}
          </Text>
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    gap: 4,
  },
  count: {
    fontWeight: '600',
  },
  glowEffect: {
    position: 'absolute',
    width: '120%',
    height: '120%',
    borderRadius: 30,
    transform: [{ scale: 1.5 }],
  },
  tooltip: {
    position: 'absolute',
    top: -30,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  tooltipText: {
    fontSize: 11,
  },
});