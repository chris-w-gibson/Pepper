import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import type { Badge, BadgeWithProgress } from '@pepper/shared/types/badges';

interface Props {
  badges: BadgeWithProgress[];
  onBadgePress?: (badge: Badge) => void;
  maxDisplay?: number;
  animationDelay?: number;
}

export function AnimatedBadgeList({ 
  badges, 
  onBadgePress,
  maxDisplay = 6,
  animationDelay = 100 
}: Props) {
  const { theme } = useTheme();
  const displayBadges = badges.slice(0, maxDisplay);
  const remainingCount = Math.max(0, badges.length - maxDisplay);
  
  const scaleAnims = useRef(
    displayBadges.map(() => new Animated.Value(0))
  ).current;
  
  const shimmerAnims = useRef(
    displayBadges.map(() => new Animated.Value(0))
  ).current;

  useEffect(() => {
    // Staggered entrance animation
    displayBadges.forEach((_, index) => {
      Animated.sequence([
        Animated.delay(index * animationDelay),
        Animated.spring(scaleAnims[index], {
          toValue: 1,
          tension: 50,
          friction: 7,
          useNativeDriver: true,
        }),
      ]).start();
    });

    // Continuous shimmer effect for special badges
    displayBadges.forEach((badge, index) => {
      if (badge.tier === 'platinum' || badge.tier === 'gold') {
        Animated.loop(
          Animated.sequence([
            Animated.timing(shimmerAnims[index], {
              toValue: 1,
              duration: 2000,
              useNativeDriver: true,
            }),
            Animated.timing(shimmerAnims[index], {
              toValue: 0,
              duration: 2000,
              useNativeDriver: true,
            }),
          ])
        ).start();
      }
    });
  }, []);

  const getTierGradient = (tier?: string): string[] => {
    switch (tier) {
      case 'bronze': return ['#CD7F32', '#B87333'];
      case 'silver': return ['#C0C0C0', '#A8A8A8'];
      case 'gold': return ['#FFD700', '#FFC107'];
      case 'platinum': return ['#E5E4E2', '#BFC1C2'];
      default: return [theme.colors.primary, theme.colors.secondary];
    }
  };

  const renderBadge = (badge: BadgeWithProgress, index: number) => {
    const shimmerOpacity = shimmerAnims[index].interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [0, 0.3, 0],
    });

    return (
      <Animated.View
        key={badge.id}
        style={[
          styles.badgeWrapper,
          {
            transform: [{ scale: scaleAnims[index] }],
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => onBadgePress?.(badge)}
          activeOpacity={0.8}
        >
          <LinearGradient
            colors={getTierGradient(badge.tier)}
            style={styles.badge}
          >
            <Text style={styles.badgeEmoji}>{badge.emoji}</Text>
            
            {/* Progress Ring */}
            {badge.progress && badge.progress < 100 && (
              <View style={styles.progressRing}>
                <CircularProgress
                  size={60}
                  strokeWidth={3}
                  percentage={badge.progress}
                  color="rgba(255,255,255,0.8)"
                  backgroundColor="rgba(255,255,255,0.2)"
                />
              </View>
            )}

            {/* Tier Star */}
            {badge.tier && (
              <View style={[styles.tierStar, styles[`tier${badge.tier}`]]}>
                <Ionicons 
                  name={badge.tier === 'platinum' ? 'diamond' : 'star'} 
                  size={12} 
                  color="white" 
                />
              </View>
            )}

            {/* Shimmer Effect */}
            <Animated.View
              style={[
                styles.shimmer,
                {
                  opacity: shimmerOpacity,
                },
              ]}
            />
          </LinearGradient>
          
          <Text 
            style={[styles.badgeName, { color: theme.colors.text }]}
            numberOfLines={1}
          >
            {badge.name}
          </Text>
        </TouchableOpacity>
      </Animated.View>
    );
  };

  const renderMoreBadges = () => {
    if (remainingCount === 0) return null;

    return (
      <TouchableOpacity
        style={[styles.moreBadges, { backgroundColor: theme.colors.surface }]}
        onPress={() => {/* Navigate to all badges */}}
      >
        <Text style={[styles.moreText, { color: theme.colors.primary }]}>
          +{remainingCount} more
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {displayBadges.map((badge, index) => renderBadge(badge, index))}
        {renderMoreBadges()}
      </ScrollView>
    </View>
  );
}

// Simplified circular progress for badge display
function CircularProgress({ 
  size, 
  strokeWidth, 
  percentage, 
  color, 
  backgroundColor 
}: {
  size: number;
  strokeWidth: number;
  percentage: number;
  color: string;
  backgroundColor: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <View style={{ width: size, height: size, position: 'absolute' }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: strokeWidth,
          borderColor: backgroundColor,
          position: 'absolute',
        }}
      />
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: strokeWidth,
          borderColor: color,
          borderTopColor: 'transparent',
          borderRightColor: 'transparent',
          transform: [{ rotate: '-45deg' }],
          position: 'absolute',
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 100,
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 12,
  },
  badgeWrapper: {
    alignItems: 'center',
  },
  badge: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 4,
  },
  badgeEmoji: {
    fontSize: 28,
  },
  progressRing: {
    position: 'absolute',
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierStar: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tierbronze: {
    backgroundColor: '#CD7F32',
  },
  tiersilver: {
    backgroundColor: '#C0C0C0',
  },
  tiergold: {
    backgroundColor: '#FFD700',
  },
  tierplatinum: {
    backgroundColor: '#E5E4E2',
  },
  shimmer: {
    position: 'absolute',
    top: -30,
    left: -30,
    right: -30,
    bottom: -30,
    backgroundColor: 'white',
  },
  badgeName: {
    fontSize: 11,
    marginTop: 4,
    maxWidth: 60,
    textAlign: 'center',
  },
  moreBadges: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: 'rgba(0,0,0,0.1)',
  },
  moreText: {
    fontSize: 12,
    fontWeight: '600',
  },
});