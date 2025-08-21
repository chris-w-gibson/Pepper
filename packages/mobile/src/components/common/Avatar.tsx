import React from 'react';
import { View, Image, Text, StyleSheet, ViewStyle, ImageStyle } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';

interface AvatarProps {
  uri?: string;
  name?: string;
  size?: 'small' | 'medium' | 'large' | 'xlarge';
  style?: ViewStyle;
  showBorder?: boolean;
  borderColor?: string;
}

const sizeMap = {
  small: 40,
  medium: 56,
  large: 80,
  xlarge: 120,
};

export function Avatar({ 
  uri, 
  name = '', 
  size = 'medium', 
  style, 
  showBorder = false,
  borderColor,
}: AvatarProps) {
  const { theme } = useTheme();
  const dimension = sizeMap[size];
  const fontSize = dimension * 0.4;

  const initials = name
    .split(' ')
    .map(part => part[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const containerStyle: ViewStyle = {
    width: dimension,
    height: dimension,
    borderRadius: dimension / 2,
    overflow: 'hidden',
    ...(showBorder && {
      borderWidth: 3,
      borderColor: borderColor || theme.colors.primary,
    }),
    ...style,
  };

  const imageStyle: ImageStyle = {
    width: '100%',
    height: '100%',
  };

  if (uri) {
    return (
      <View style={containerStyle}>
        <Image source={{ uri }} style={imageStyle} />
      </View>
    );
  }

  return (
    <View
      style={[
        containerStyle,
        styles.placeholder,
        { backgroundColor: theme.colors.surface },
      ]}
    >
      <Text style={[styles.initials, { fontSize, color: theme.colors.textSecondary }]}>
        {initials || '?'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  initials: {
    fontWeight: '600',
  },
});