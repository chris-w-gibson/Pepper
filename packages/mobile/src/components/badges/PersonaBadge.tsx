import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ViewStyle,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import type { PersonaType } from '@pepper/shared/types';

interface Props {
  type: PersonaType;
  size?: 'small' | 'medium' | 'large';
  showLabel?: boolean;
  onPress?: () => void;
  style?: ViewStyle;
}

const PERSONA_CONFIG: Record<PersonaType, {
  emoji: string;
  label: string;
  colors: string[];
  icon: string;
}> = {
  thrill_chaser: {
    emoji: '🎢',
    label: 'Thrill Chaser',
    colors: ['#FF6B6B', '#FF8E53'],
    icon: 'rocket',
  },
  focus_flame: {
    emoji: '🔥',
    label: 'Focus Flame',
    colors: ['#FF7F50', '#FF6347'],
    icon: 'flame',
  },
  spark_connector: {
    emoji: '✨',
    label: 'Spark Connector',
    colors: ['#9B59B6', '#8E44AD'],
    icon: 'sparkles',
  },
  easy_breezy: {
    emoji: '🌊',
    label: 'Easy Breezy',
    colors: ['#3498DB', '#2980B9'],
    icon: 'water',
  },
  steady_anchor: {
    emoji: '⚓',
    label: 'Steady Anchor',
    colors: ['#2ECC71', '#27AE60'],
    icon: 'anchor',
  },
  plan_flare: {
    emoji: '📅',
    label: 'Plan Flare',
    colors: ['#F39C12', '#E67E22'],
    icon: 'calendar',
  },
  undeclared: {
    emoji: '❓',
    label: 'Undeclared',
    colors: ['#95A5A6', '#7F8C8D'],
    icon: 'help-circle',
  },
};

export function PersonaBadge({ 
  type, 
  size = 'medium', 
  showLabel = true,
  onPress,
  style 
}: Props) {
  const { theme } = useTheme();
  const config = PERSONA_CONFIG[type] || PERSONA_CONFIG.undeclared;

  const sizes = {
    small: {
      badge: { paddingHorizontal: 8, paddingVertical: 4 },
      emoji: 14,
      text: 11,
    },
    medium: {
      badge: { paddingHorizontal: 12, paddingVertical: 6 },
      emoji: 18,
      text: 13,
    },
    large: {
      badge: { paddingHorizontal: 16, paddingVertical: 8 },
      emoji: 24,
      text: 15,
    },
  };

  const sizeConfig = sizes[size];

  const content = (
    <LinearGradient
      colors={config.colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[
        styles.badge,
        sizeConfig.badge,
        style,
      ]}
    >
      <Text style={{ fontSize: sizeConfig.emoji }}>
        {config.emoji}
      </Text>
      {showLabel && (
        <Text style={[styles.label, { fontSize: sizeConfig.text }]}>
          {config.label}
        </Text>
      )}
    </LinearGradient>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.8}>
        {content}
      </TouchableOpacity>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 20,
  },
  label: {
    color: 'white',
    fontWeight: '600',
  },
});