import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, ViewStyle, Image, Text } from 'react-native';
import type { BadgeSeries, BadgeSeriesDefinition, UserBadge } from '../../types/badge-types';

type AnimatedBadgeProps = {
  badge: UserBadge;
  series: BadgeSeries;
  definition: BadgeSeriesDefinition;
  size?: 'small' | 'medium' | 'large';
  showTier?: boolean;
  animated?: boolean;
  style?: ViewStyle;
};

const SIZES = {
  small: 48,
  medium: 72,
  large: 96,
};

const TIER_COLORS = {
  1: '#CD7F32', // Bronze
  2: '#C0C0C0', // Silver
  3: '#FFD700', // Gold
};

export const AnimatedBadge: React.FC<AnimatedBadgeProps> = ({
  badge,
  series,
  definition,
  size = 'medium',
  showTier = true,
  animated = true,
  style,
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;

  const badgeSize = SIZES[size];
  const isAnimatedBadge = animated && series.animated_icon_url;
  const isMystery = series.is_mystery;
  const fxConfig = series.fx_config ? JSON.parse(series.fx_config) : {};

  useEffect(() => {
    if (!animated) return;

    const animations: Animated.CompositeAnimation[] = [];

    animations.push(
      Animated.loop(
        Animated.sequence([
          Animated.timing(scaleAnim, {
            toValue: 1.05,
            duration: 1500,
            useNativeDriver: true,
          }),
          Animated.timing(scaleAnim, {
            toValue: 1,
            duration: 1500,
            useNativeDriver: true,
          }),
        ]),
      ),
    );

    if (isMystery) {
      animations.push(
        Animated.loop(
          Animated.timing(rotateAnim, {
            toValue: 1,
            duration: 10000,
            useNativeDriver: true,
          }),
        ),
      );
    }

    if (badge.tier >= 3 || fxConfig.glow) {
      animations.push(
        Animated.loop(
          Animated.sequence([
            Animated.timing(glowAnim, {
              toValue: 1,
              duration: 2000,
              useNativeDriver: false,
            }),
            Animated.timing(glowAnim, {
              toValue: 0,
              duration: 2000,
              useNativeDriver: false,
            }),
          ]),
        ),
      );
    }

    Animated.parallel(animations).start();

    return () => {
      animations.forEach((anim) => anim.stop());
    };
  }, [animated, isMystery, badge.tier, fxConfig.glow]);

  const spin = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const glowOpacity = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.8],
  });

  const rarityGradients = {
    common: ['#808080', '#A0A0A0'],
    uncommon: ['#1EFF00', '#60FF60'],
    rare: ['#0080FF', '#40A0FF'],
    epic: ['#B040FF', '#D080FF'],
    legendary: ['#FF8000', '#FFA040'],
  };

  const getBorderColor = () => {
    if (badge.tier >= 3) return TIER_COLORS[3];
    if (badge.tier === 2) return TIER_COLORS[2];
    return rarityGradients[definition.rarity][0];
  };

  return (
    <View style={[styles.container, { width: badgeSize, height: badgeSize }, style]}>
      <Animated.View
        style={[
          styles.badgeContainer,
          {
            transform: [{ scale: scaleAnim }, { rotate: isMystery ? spin : '0deg' }],
          },
        ]}
      >
        {(badge.tier >= 3 || fxConfig.glow) && (
          <Animated.View
            style={[
              styles.glowEffect,
              {
                width: badgeSize * 1.5,
                height: badgeSize * 1.5,
                opacity: glowOpacity,
                backgroundColor: getBorderColor(),
              },
            ]}
          />
        )}

        <View
          style={[
            styles.badgeBorder,
            {
              width: badgeSize,
              height: badgeSize,
              borderColor: getBorderColor(),
              borderWidth: badge.tier >= 2 ? 3 : 2,
            },
          ]}
        >
          <Image
            source={{ uri: isAnimatedBadge ? series.animated_icon_url! : series.icon_url }}
            style={[
              styles.badgeImage,
              {
                width: badgeSize - 8,
                height: badgeSize - 8,
              },
            ]}
            resizeMode="contain"
          />

          {isMystery && (
            <View style={styles.mysteryOverlay}>
              <Text style={styles.mysteryText}>?</Text>
            </View>
          )}
        </View>

        {showTier && badge.tier > 1 && (
          <View
            style={[
              styles.tierIndicator,
              {
                backgroundColor: TIER_COLORS[badge.tier as keyof typeof TIER_COLORS],
              },
            ]}
          >
            <Text style={styles.tierText}>{badge.tier}</Text>
          </View>
        )}

        {fxConfig.sparkle && (
          <>
            <SparkleEffect size={8} style={{ top: 0, left: '20%' }} />
            <SparkleEffect size={6} style={{ top: '30%', right: 0 }} delay={500} />
            <SparkleEffect size={10} style={{ bottom: '10%', left: '10%' }} delay={1000} />
          </>
        )}
      </Animated.View>
    </View>
  );
};

type SparkleEffectProps = {
  size: number;
  style: ViewStyle;
  delay?: number;
};

const SparkleEffect: React.FC<SparkleEffectProps> = ({ size, style, delay = 0 }) => {
  const sparkleAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    setTimeout(() => {
      Animated.loop(
        Animated.sequence([
          Animated.timing(sparkleAnim, {
            toValue: 1,
            duration: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(sparkleAnim, {
            toValue: 0,
            duration: 1000,
            useNativeDriver: true,
          }),
        ]),
      ).start();
    }, delay);
  }, [delay]);

  const scale = sparkleAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 1.5, 0],
  });

  const opacity = sparkleAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 1, 0],
  });

  return (
    <Animated.View
      style={[
        styles.sparkle,
        style,
        {
          width: size,
          height: size,
          transform: [{ scale }],
          opacity,
        },
      ]}
    />
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowEffect: {
    position: 'absolute',
    borderRadius: 100,
    opacity: 0.5,
  },
  badgeBorder: {
    borderRadius: 100,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F5F5F5',
    overflow: 'hidden',
  },
  badgeImage: {
    borderRadius: 100,
  },
  mysteryOverlay: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 100,
  },
  mysteryText: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#FFD700',
  },
  tierIndicator: {
    position: 'absolute',
    bottom: -5,
    right: -5,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFF',
  },
  tierText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#FFF',
  },
  sparkle: {
    position: 'absolute',
    backgroundColor: '#FFF',
    borderRadius: 100,
    shadowColor: '#FFD700',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 4,
  },
});
