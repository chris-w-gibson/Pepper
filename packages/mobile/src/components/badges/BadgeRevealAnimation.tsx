import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  Dimensions,
  Modal,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import LottieView from 'lottie-react-native';
import { useTheme } from '../../contexts/ThemeContext';
import type { Badge, BadgeTier } from '@pepper/shared/types/badges';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface Props {
  badge: Badge;
  tier?: BadgeTier;
  visible: boolean;
  onComplete: () => void;
}

const TIER_COLORS = {
  bronze: ['#CD7F32', '#B87333'],
  silver: ['#C0C0C0', '#A8A8A8'],
  gold: ['#FFD700', '#FFC107'],
  platinum: ['#E5E4E2', '#BFC1C2'],
};

const TIER_PARTICLES = {
  bronze: require('../../assets/lottie/bronze-particles.json'),
  silver: require('../../assets/lottie/silver-particles.json'),
  gold: require('../../assets/lottie/gold-particles.json'),
  platinum: require('../../assets/lottie/platinum-particles.json'),
};

export function BadgeRevealAnimation({ badge, tier, visible, onComplete }: Props) {
  const { theme } = useTheme();
  const scaleAnim = useRef(new Animated.Value(0)).current;
  const rotateAnim = useRef(new Animated.Value(0)).current;
  const glowAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const textFadeAnim = useRef(new Animated.Value(0)).current;
  const lottieRef = useRef<LottieView>(null);

  useEffect(() => {
    if (visible) {
      startAnimation();
    }
  }, [visible]);

  const startAnimation = () => {
    // Reset values
    scaleAnim.setValue(0);
    rotateAnim.setValue(0);
    glowAnim.setValue(0);
    fadeAnim.setValue(0);
    textFadeAnim.setValue(0);

    // Fade in background
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 300,
      useNativeDriver: true,
    }).start();

    // Badge reveal sequence
    Animated.sequence([
      // Scale up with rotation
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1.2,
          tension: 20,
          friction: 5,
          useNativeDriver: true,
        }),
        Animated.timing(rotateAnim, {
          toValue: 1,
          duration: 800,
          useNativeDriver: true,
        }),
      ]),
      // Scale down to normal
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 50,
        friction: 7,
        useNativeDriver: true,
      }),
      // Glow effect
      Animated.parallel([
        Animated.timing(glowAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(textFadeAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),
    ]).start(() => {
      // Play confetti
      lottieRef.current?.play();
      
      // Auto dismiss after delay
      setTimeout(() => {
        handleClose();
      }, 2500);
    });
  };

  const handleClose = () => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.timing(scaleAnim, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onComplete();
    });
  };

  const rotation = rotateAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const glowScale = glowAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.8, 1.5],
  });

  const tierConfig = tier ? TIER_COLORS[tier] : ['#FF6B6B', '#FF8E53'];

  if (!visible) return null;

  return (
    <Modal transparent visible animationType="none">
      <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
        <BlurView intensity={80} style={StyleSheet.absoluteFillObject} />
        
        {/* Particle Effects */}
        {tier && (
          <LottieView
            ref={lottieRef}
            source={TIER_PARTICLES[tier]}
            style={styles.particles}
            loop={false}
            autoPlay={false}
          />
        )}

        {/* Badge Container */}
        <Animated.View
          style={[
            styles.badgeContainer,
            {
              transform: [
                { scale: scaleAnim },
                { rotate: rotation },
              ],
            },
          ]}
        >
          {/* Glow Effect */}
          <Animated.View
            style={[
              styles.glowEffect,
              {
                opacity: glowAnim,
                transform: [{ scale: glowScale }],
              },
            ]}
          >
            <LinearGradient
              colors={[...tierConfig, 'transparent']}
              style={styles.glowGradient}
              start={{ x: 0.5, y: 0.5 }}
              end={{ x: 1, y: 1 }}
            />
          </Animated.View>

          {/* Badge */}
          <LinearGradient
            colors={tierConfig}
            style={styles.badge}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <Text style={styles.badgeEmoji}>{badge.emoji}</Text>
            {tier && (
              <View style={styles.tierIndicator}>
                <Ionicons 
                  name={tier === 'platinum' ? 'diamond' : 'star'} 
                  size={20} 
                  color="white" 
                />
              </View>
            )}
          </LinearGradient>
        </Animated.View>

        {/* Text Content */}
        <Animated.View
          style={[
            styles.textContent,
            { opacity: textFadeAnim },
          ]}
        >
          <Text style={styles.congratsText}>Congratulations! 🎉</Text>
          <Text style={styles.badgeName}>{badge.name}</Text>
          {tier && (
            <Text style={styles.tierText}>
              {tier.charAt(0).toUpperCase() + tier.slice(1)} Tier Unlocked!
            </Text>
          )}
          <Text style={styles.description}>{badge.description}</Text>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.8)',
  },
  particles: {
    position: 'absolute',
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
  },
  badgeContainer: {
    position: 'relative',
    marginBottom: 40,
  },
  glowEffect: {
    position: 'absolute',
    width: 200,
    height: 200,
    alignSelf: 'center',
    top: -50,
    left: -50,
  },
  glowGradient: {
    width: '100%',
    height: '100%',
    borderRadius: 100,
  },
  badge: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 10,
  },
  badgeEmoji: {
    fontSize: 48,
  },
  tierIndicator: {
    position: 'absolute',
    bottom: -5,
    right: -5,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textContent: {
    alignItems: 'center',
    paddingHorizontal: 40,
  },
  congratsText: {
    fontSize: 24,
    fontWeight: '700',
    color: 'white',
    marginBottom: 16,
  },
  badgeName: {
    fontSize: 28,
    fontWeight: '600',
    color: 'white',
    marginBottom: 8,
    textAlign: 'center',
  },
  tierText: {
    fontSize: 18,
    color: '#FFD700',
    marginBottom: 16,
    fontWeight: '600',
  },
  description: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.8)',
    textAlign: 'center',
    lineHeight: 22,
  },
});