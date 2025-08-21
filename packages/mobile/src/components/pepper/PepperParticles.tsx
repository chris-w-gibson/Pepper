import React, { useEffect, useRef } from 'react';
import { View, StyleSheet } from 'react-native';
import { Animated, Easing } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface Particle {
  id: number;
  x: Animated.Value;
  y: Animated.Value;
  scale: Animated.Value;
  opacity: Animated.Value;
  rotation: Animated.Value;
}

interface PepperParticlesProps {
  active: boolean;
  count?: number;
  duration?: number;
  onComplete?: () => void;
}


export function PepperParticles({
  active,
  count = 8,
  duration = 2000,
  onComplete,
}: PepperParticlesProps) {
  const particles = useRef<Particle[]>([]);

  useEffect(() => {
    if (active) {
      // Create particles
      const newParticles: Particle[] = [];

      for (let i = 0; i < count; i++) {
        newParticles.push({
          id: i,
          x: new Animated.Value(0),
          y: new Animated.Value(0),
          scale: new Animated.Value(0),
          opacity: new Animated.Value(1),
          rotation: new Animated.Value(0),
        });
      }

      particles.current = newParticles;

      // Animate particles
      const animations = newParticles.map((particle, index) => {
        const delay = index * 50;
        const angle = (index / count) * Math.PI * 2;
        const distance = 80 + Math.random() * 40;

        return Animated.parallel([
          // Position animation - spread outward
          Animated.timing(particle.x, {
            toValue: Math.cos(angle) * distance,
            duration: duration,
            delay,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(particle.y, {
            toValue: Math.sin(angle) * distance - 50,
            duration: duration,
            delay,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          // Scale animation
          Animated.sequence([
            Animated.timing(particle.scale, {
              toValue: 1 + Math.random() * 0.5,
              duration: duration * 0.3,
              delay,
              easing: Easing.out(Easing.back(2)),
              useNativeDriver: true,
            }),
            Animated.timing(particle.scale, {
              toValue: 0,
              duration: duration * 0.7,
              easing: Easing.in(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
          // Opacity animation
          Animated.timing(particle.opacity, {
            toValue: 0,
            duration: duration,
            delay,
            easing: Easing.in(Easing.ease),
            useNativeDriver: true,
          }),
          // Rotation animation
          Animated.timing(particle.rotation, {
            toValue: 360 + Math.random() * 360,
            duration: duration,
            delay,
            easing: Easing.linear,
            useNativeDriver: true,
          }),
        ]);
      });

      Animated.parallel(animations).start(() => {
        onComplete?.();
      });
    }
  }, [active, count, duration, onComplete]);

  if (!active) return null;

  return (
    <View style={styles.container} pointerEvents="none">
      {particles.current.map((particle) => (
        <Animated.View
          key={particle.id}
          style={[
            styles.particle,
            {
              transform: [
                { translateX: particle.x },
                { translateY: particle.y },
                { scale: particle.scale },
                {
                  rotate: particle.rotation.interpolate({
                    inputRange: [0, 360],
                    outputRange: ['0deg', '360deg'],
                  }),
                },
              ],
              opacity: particle.opacity,
            },
          ]}
        >
          <Ionicons name="flame" size={24} color="#FFD93D" />
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  particle: {
    position: 'absolute',
  },
});
