import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  StyleSheet,
  Animated,
  Text,
  TouchableOpacity,
  Dimensions,
  Easing,
} from 'react-native';
import { AnimatedBadge } from './AnimatedBadge';
import type { BadgeSeries, BadgeSeriesDefinition, UserBadge } from '../../types/badge-types';

type BoosterPackAnimationProps = {
  packTier: 'bronze' | 'silver' | 'gold' | 'platinum';
  badges: Array<{
    badge: UserBadge;
    series: BadgeSeries;
    definition: BadgeSeriesDefinition;
  }>;
  onComplete: () => void;
};

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const PACK_COLORS = {
  bronze: ['#CD7F32', '#8B5A2B'],
  silver: ['#C0C0C0', '#808080'],
  gold: ['#FFD700', '#FFA500'],
  platinum: ['#E5E4E2', '#BCC6CC'],
};

export const BoosterPackAnimation: React.FC<BoosterPackAnimationProps> = ({
  packTier,
  badges,
  onComplete,
}) => {
  const [phase, setPhase] = useState<'opening' | 'revealing' | 'complete'>('opening');

  const packScale = useRef(new Animated.Value(0.5)).current;
  const packRotate = useRef(new Animated.Value(0)).current;
  const packOpacity = useRef(new Animated.Value(0)).current;
  const glowIntensity = useRef(new Animated.Value(0)).current;
  const cardAnimations = useRef(
    badges.map(() => ({
      translateY: new Animated.Value(0),
      translateX: new Animated.Value(0),
      scale: new Animated.Value(0),
      opacity: new Animated.Value(0),
      flip: new Animated.Value(0),
    })),
  ).current;

  useEffect(() => {
    startOpeningAnimation();
  }, []);

  const startOpeningAnimation = () => {
    Animated.parallel([
      Animated.timing(packScale, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
        easing: Easing.back(1.5),
      }),
      Animated.timing(packOpacity, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start(() => {
      pulseGlow();
    });
  };

  const pulseGlow = () => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(glowIntensity, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(glowIntensity, {
          toValue: 0.3,
          duration: 1000,
          useNativeDriver: true,
        }),
      ]),
    ).start();
  };

  const openPack = () => {
    Animated.parallel([
      Animated.timing(packRotate, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
        easing: Easing.cubic,
      }),
      Animated.timing(packScale, {
        toValue: 1.2,
        duration: 400,
        useNativeDriver: true,
      }),
      Animated.timing(packOpacity, {
        toValue: 0,
        duration: 600,
        delay: 200,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setPhase('revealing');
      revealBadges();
    });
  };

  const revealBadges = () => {
    const radius = Math.min(SCREEN_WIDTH, SCREEN_HEIGHT) * 0.3;
    const angleStep = (2 * Math.PI) / badges.length;

    badges.forEach((_, index) => {
      const angle = angleStep * index - Math.PI / 2;
      const targetX = Math.cos(angle) * radius;
      const targetY = Math.sin(angle) * radius;

      setTimeout(() => {
        Animated.parallel([
          Animated.spring(cardAnimations[index].translateX, {
            toValue: targetX,
            tension: 50,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.spring(cardAnimations[index].translateY, {
            toValue: targetY,
            tension: 50,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.timing(cardAnimations[index].scale, {
            toValue: 1,
            duration: 400,
            useNativeDriver: true,
          }),
          Animated.timing(cardAnimations[index].opacity, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true,
          }),
        ]).start(() => {
          setTimeout(() => flipCard(index), 500);
        });
      }, index * 150);
    });
  };

  const flipCard = (index: number) => {
    Animated.timing(cardAnimations[index].flip, {
      toValue: 1,
      duration: 600,
      useNativeDriver: true,
      easing: Easing.linear,
    }).start(() => {
      // Check if all cards have been flipped by checking the last index
      if (index === badges.length - 1) {
        setTimeout(() => setPhase('complete'), 1000);
      }
    });
  };

  const packSpinInterpolate = packRotate.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '720deg'],
  });

  const glowScale = glowIntensity.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.3],
  });

  return (
    <View style={styles.container}>
      {phase === 'opening' && (
        <TouchableOpacity onPress={openPack} activeOpacity={0.9}>
          <Animated.View
            style={[
              styles.packContainer,
              {
                transform: [{ scale: packScale }, { rotate: packSpinInterpolate }],
                opacity: packOpacity,
              },
            ]}
          >
            <Animated.View
              style={[
                styles.glowEffect,
                {
                  backgroundColor: PACK_COLORS[packTier][0],
                  transform: [{ scale: glowScale }],
                  opacity: glowIntensity,
                },
              ]}
            />
            <View
              style={[
                styles.pack,
                {
                  backgroundColor: PACK_COLORS[packTier][0],
                  borderColor: PACK_COLORS[packTier][1],
                },
              ]}
            >
              <Text style={styles.packTier}>{packTier.toUpperCase()}</Text>
              <Text style={styles.packLabel}>MYSTERY PACK</Text>
              <Text style={styles.tapHint}>TAP TO OPEN</Text>
            </View>
          </Animated.View>
        </TouchableOpacity>
      )}

      {(phase === 'revealing' || phase === 'complete') && (
        <View style={styles.badgesContainer}>
          {badges.map((item, index) => {
            const flipInterpolate = cardAnimations[index].flip.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: ['0deg', '90deg', '180deg'],
            });

            const frontOpacity = cardAnimations[index].flip.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: [1, 0, 0],
            });

            const backOpacity = cardAnimations[index].flip.interpolate({
              inputRange: [0, 0.5, 1],
              outputRange: [0, 0, 1],
            });

            return (
              <Animated.View
                key={item.badge.id}
                style={[
                  styles.cardContainer,
                  {
                    transform: [
                      { translateX: cardAnimations[index].translateX },
                      { translateY: cardAnimations[index].translateY },
                      { scale: cardAnimations[index].scale },
                      { rotateY: flipInterpolate },
                    ],
                    opacity: cardAnimations[index].opacity,
                  },
                ]}
              >
                <Animated.View
                  style={[styles.cardFace, styles.cardBack, { opacity: frontOpacity }]}
                >
                  <View
                    style={[styles.cardBackDesign, { backgroundColor: PACK_COLORS[packTier][0] }]}
                  >
                    <Text style={styles.cardBackText}>?</Text>
                  </View>
                </Animated.View>

                <Animated.View
                  style={[styles.cardFace, styles.cardFront, { opacity: backOpacity }]}
                >
                  <AnimatedBadge
                    badge={item.badge}
                    series={item.series}
                    definition={item.definition}
                    size="medium"
                    animated
                  />
                  <Text
                    style={[styles.rarityLabel, { color: getRarityColor(item.definition.rarity) }]}
                  >
                    {item.definition.rarity.toUpperCase()}
                  </Text>
                </Animated.View>
              </Animated.View>
            );
          })}
        </View>
      )}

      {phase === 'complete' && (
        <Animated.View style={styles.completeContainer}>
          <TouchableOpacity style={styles.continueButton} onPress={onComplete}>
            <Text style={styles.continueText}>Continue</Text>
          </TouchableOpacity>
        </Animated.View>
      )}
    </View>
  );
};

const getRarityColor = (rarity: string): string => {
  const colors: Record<string, string> = {
    common: '#808080',
    uncommon: '#1EFF00',
    rare: '#0080FF',
    epic: '#B040FF',
    legendary: '#FF8000',
  };
  return colors[rarity] || colors.common;
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  packContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowEffect: {
    position: 'absolute',
    width: 250,
    height: 250,
    borderRadius: 125,
    opacity: 0.3,
  },
  pack: {
    width: 180,
    height: 240,
    borderRadius: 12,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 20,
    elevation: 10,
  },
  packTier: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#FFF',
    marginBottom: 8,
  },
  packLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#FFF',
    opacity: 0.9,
  },
  tapHint: {
    fontSize: 12,
    color: '#FFF',
    opacity: 0.7,
    marginTop: 20,
  },
  badgesContainer: {
    position: 'absolute',
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardContainer: {
    position: 'absolute',
    width: 100,
    height: 140,
  },
  cardFace: {
    position: 'absolute',
    width: '100%',
    height: '100%',
    backfaceVisibility: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBack: {
    backgroundColor: '#333',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: '#555',
  },
  cardBackDesign: {
    width: '90%',
    height: '90%',
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBackText: {
    fontSize: 48,
    fontWeight: 'bold',
    color: '#FFF',
    opacity: 0.8,
  },
  cardFront: {
    backgroundColor: '#FFF',
    borderRadius: 8,
    padding: 10,
    transform: [{ rotateY: '180deg' }],
  },
  rarityLabel: {
    fontSize: 10,
    fontWeight: 'bold',
    marginTop: 8,
  },
  completeContainer: {
    position: 'absolute',
    bottom: 50,
  },
  continueButton: {
    backgroundColor: '#FFF',
    paddingHorizontal: 32,
    paddingVertical: 16,
    borderRadius: 24,
  },
  continueText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
});
