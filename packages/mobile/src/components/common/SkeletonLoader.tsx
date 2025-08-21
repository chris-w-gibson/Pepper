import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet, ViewStyle, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/contexts/ThemeContext';

interface SkeletonLoaderProps {
  width?: number | string;
  height?: number | string;
  borderRadius?: number;
  style?: ViewStyle;
  variant?: 'box' | 'circle' | 'text';
  lines?: number;
  spacing?: number;
}

const { width: screenWidth } = Dimensions.get('window');

export function SkeletonLoader({
  width = '100%',
  height = 20,
  borderRadius = 4,
  style,
  variant = 'box',
  lines = 1,
  spacing = 8,
}: SkeletonLoaderProps) {
  const { theme, isDarkMode } = useTheme();
  const animatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(animatedValue, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(animatedValue, {
          toValue: 0,
          duration: 1000,
          useNativeDriver: true,
        }),
      ]),
    );

    animation.start();

    return () => {
      animation.stop();
    };
  }, [animatedValue]);

  const opacity = animatedValue.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0.3, 0.6, 0.3],
  });

  const translateX = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [-screenWidth, screenWidth],
  });

  const baseColor = isDarkMode ? '#2C2C2E' : '#E5E5EA';
  const highlightColor = isDarkMode ? '#3A3A3C' : '#F2F2F7';

  const getStyles = (): ViewStyle => {
    switch (variant) {
      case 'circle':
        return {
          width: typeof width === 'number' ? width : 40,
          height: typeof width === 'number' ? width : 40,
          borderRadius: typeof width === 'number' ? width / 2 : 20,
        };
      case 'text':
        return {
          width,
          height: 16,
          borderRadius: 4,
        };
      default:
        return {
          width,
          height,
          borderRadius,
        };
    }
  };

  const renderSkeleton = () => (
    <View style={[getStyles(), { backgroundColor: baseColor, overflow: 'hidden' }, style]}>
      <Animated.View
        style={[
          StyleSheet.absoluteFillObject,
          {
            opacity,
            transform: [{ translateX }],
          },
        ]}
      >
        <LinearGradient
          colors={[baseColor, highlightColor, baseColor]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>
    </View>
  );

  if (variant === 'text' && lines > 1) {
    return (
      <View>
        {Array.from({ length: lines }).map((_, index) => (
          <View key={index} style={{ marginBottom: index < lines - 1 ? spacing : 0 }}>
            {renderSkeleton()}
          </View>
        ))}
      </View>
    );
  }

  return renderSkeleton();
}

// Preset skeleton layouts
export function SkeletonCard({ style }: { style?: ViewStyle }) {
  const { theme } = useTheme();

  return (
    <View style={[styles.card, { backgroundColor: theme.colors.surface }, style]}>
      <SkeletonLoader width="100%" height={200} borderRadius={12} />
      <View style={styles.cardContent}>
        <SkeletonLoader width="60%" height={20} />
        <View style={{ height: 8 }} />
        <SkeletonLoader width="100%" height={16} variant="text" lines={2} />
      </View>
    </View>
  );
}

export function SkeletonListItem({ style }: { style?: ViewStyle }) {
  const { theme } = useTheme();

  return (
    <View style={[styles.listItem, { backgroundColor: theme.colors.surface }, style]}>
      <SkeletonLoader variant="circle" width={48} height={48} />
      <View style={styles.listItemContent}>
        <SkeletonLoader width="70%" height={18} />
        <View style={{ height: 4 }} />
        <SkeletonLoader width="50%" height={14} />
      </View>
      <SkeletonLoader width={60} height={24} borderRadius={12} />
    </View>
  );
}

export function SkeletonMessage({ isMyMessage = false }: { isMyMessage?: boolean }) {
  const { theme } = useTheme();

  return (
    <View style={[styles.message, isMyMessage && styles.myMessage]}>
      {!isMyMessage && <SkeletonLoader variant="circle" width={32} height={32} />}
      <SkeletonLoader
        width={isMyMessage ? '60%' : '70%'}
        height={60}
        borderRadius={16}
        style={[
          styles.messageBubble,
          { backgroundColor: isMyMessage ? theme.colors.primary + '20' : theme.colors.surface },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 16,
  },
  cardContent: {
    padding: 16,
  },
  listItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 8,
  },
  listItemContent: {
    flex: 1,
    marginHorizontal: 12,
  },
  message: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginVertical: 4,
    paddingHorizontal: 16,
  },
  myMessage: {
    justifyContent: 'flex-end',
  },
  messageBubble: {
    marginLeft: 8,
  },
});
