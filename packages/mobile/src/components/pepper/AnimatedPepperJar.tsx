import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Dimensions, ViewStyle } from 'react-native';
import Svg, { Path, Defs, LinearGradient, Stop, Circle, G } from 'react-native-svg';
import { Animated, Easing } from 'react-native';

interface AnimatedPepperJarProps {
  fillPercentage: number;
  size?: number;
  style?: ViewStyle;
  animationDuration?: number;
}

const { width: screenWidth } = Dimensions.get('window');

export function AnimatedPepperJar({
  fillPercentage,
  size = screenWidth * 0.5,
  style,
  animationDuration = 1500,
}: AnimatedPepperJarProps) {
  const fillAnimation = useRef(new Animated.Value(0)).current;
  const bubbleAnimation = useRef(new Animated.Value(0)).current;
  const waveAnimation = useRef(new Animated.Value(0)).current;

  const clampedFill = Math.max(0, Math.min(100, fillPercentage));

  useEffect(() => {
    // Animate fill level
    Animated.timing(fillAnimation, {
      toValue: clampedFill,
      duration: animationDuration,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();

    // Continuous wave animation
    const waveLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(waveAnimation, {
          toValue: 1,
          duration: 3000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
        Animated.timing(waveAnimation, {
          toValue: 0,
          duration: 3000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        }),
      ]),
    );
    waveLoop.start();

    // Bubble animation
    if (clampedFill > 10) {
      const bubbleLoop = Animated.loop(
        Animated.sequence([
          Animated.timing(bubbleAnimation, {
            toValue: 1,
            duration: 2000,
            easing: Easing.linear,
            useNativeDriver: false,
          }),
          Animated.timing(bubbleAnimation, {
            toValue: 0,
            duration: 0,
            useNativeDriver: false,
          }),
        ]),
      );
      bubbleLoop.start();
    }

    return () => {
      waveLoop.stop();
    };
  }, [clampedFill, animationDuration]);

  const jarHeight = size * 1.2;
  const jarWidth = size;

  // Calculate liquid fill height
  const liquidHeight = fillAnimation.interpolate({
    inputRange: [0, 100],
    outputRange: [jarHeight * 0.95, jarHeight * 0.15],
  });

  // Wave offset for liquid surface
  const waveOffset = waveAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [-20, 20],
  });

  // Bubble positions
  const bubble1Y = bubbleAnimation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -jarHeight * 0.8],
  });

  const bubble2Y = bubbleAnimation.interpolate({
    inputRange: [0, 0.2, 1],
    outputRange: [0, 0, -jarHeight * 0.8],
  });

  const bubble3Y = bubbleAnimation.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [0, 0, -jarHeight * 0.8],
  });

  return (
    <View style={[styles.container, { width: jarWidth, height: jarHeight }, style]}>
      <Svg width={jarWidth} height={jarHeight} viewBox={`0 0 ${jarWidth} ${jarHeight}`}>
        <Defs>
          <LinearGradient id="pepperGradient" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor="#FFD93D" />
            <Stop offset="100%" stopColor="#FFB03B" />
          </LinearGradient>
          <LinearGradient id="jarGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="rgba(255, 255, 255, 0.3)" />
            <Stop offset="100%" stopColor="rgba(255, 255, 255, 0.1)" />
          </LinearGradient>
        </Defs>

        {/* Jar outline */}
        <Path
          d={`
            M ${jarWidth * 0.25} ${jarHeight * 0.1}
            Q ${jarWidth * 0.25} ${jarHeight * 0.05} ${jarWidth * 0.35} ${jarHeight * 0.05}
            L ${jarWidth * 0.65} ${jarHeight * 0.05}
            Q ${jarWidth * 0.75} ${jarHeight * 0.05} ${jarWidth * 0.75} ${jarHeight * 0.1}
            L ${jarWidth * 0.75} ${jarHeight * 0.15}
            Q ${jarWidth * 0.85} ${jarHeight * 0.15} ${jarWidth * 0.85} ${jarHeight * 0.25}
            L ${jarWidth * 0.85} ${jarHeight * 0.85}
            Q ${jarWidth * 0.85} ${jarHeight * 0.95} ${jarWidth * 0.75} ${jarHeight * 0.95}
            L ${jarWidth * 0.25} ${jarHeight * 0.95}
            Q ${jarWidth * 0.15} ${jarHeight * 0.95} ${jarWidth * 0.15} ${jarHeight * 0.85}
            L ${jarWidth * 0.15} ${jarHeight * 0.25}
            Q ${jarWidth * 0.15} ${jarHeight * 0.15} ${jarWidth * 0.25} ${jarHeight * 0.15}
            Z
          `}
          fill="url(#jarGradient)"
          stroke="rgba(255, 255, 255, 0.5)"
          strokeWidth="2"
        />

        {/* Liquid mask */}
        <G>
          <AnimatedPath
            d={`
              M ${jarWidth * 0.17} ${liquidHeight}
              Q ${jarWidth * 0.5} ${liquidHeight + waveOffset} ${jarWidth * 0.83} ${liquidHeight}
              L ${jarWidth * 0.83} ${jarHeight * 0.93}
              Q ${jarWidth * 0.83} ${jarHeight * 0.93} ${jarWidth * 0.75} ${jarHeight * 0.93}
              L ${jarWidth * 0.25} ${jarHeight * 0.93}
              Q ${jarWidth * 0.17} ${jarHeight * 0.93} ${jarWidth * 0.17} ${jarHeight * 0.93}
              Z
            `}
            fill="url(#pepperGradient)"
            opacity={0.9}
          />

          {/* Bubbles */}
          {clampedFill > 10 && (
            <>
              <AnimatedCircle
                cx={jarWidth * 0.3}
                cy={jarHeight * 0.9}
                r="6"
                fill="rgba(255, 255, 255, 0.4)"
                transform={`translate(0, ${bubble1Y})`}
              />
              <AnimatedCircle
                cx={jarWidth * 0.5}
                cy={jarHeight * 0.85}
                r="4"
                fill="rgba(255, 255, 255, 0.3)"
                transform={`translate(0, ${bubble2Y})`}
              />
              <AnimatedCircle
                cx={jarWidth * 0.7}
                cy={jarHeight * 0.88}
                r="5"
                fill="rgba(255, 255, 255, 0.35)"
                transform={`translate(0, ${bubble3Y})`}
              />
            </>
          )}
        </G>

        {/* Lid */}
        <Path
          d={`
            M ${jarWidth * 0.35} ${jarHeight * 0.05}
            L ${jarWidth * 0.65} ${jarHeight * 0.05}
            L ${jarWidth * 0.65} ${jarHeight * 0.02}
            Q ${jarWidth * 0.65} 0 ${jarWidth * 0.6} 0
            L ${jarWidth * 0.4} 0
            Q ${jarWidth * 0.35} 0 ${jarWidth * 0.35} ${jarHeight * 0.02}
            Z
          `}
          fill="#C0C0C0"
          stroke="#A0A0A0"
          strokeWidth="1"
        />

        {/* Highlight */}
        <Path
          d={`
            M ${jarWidth * 0.25} ${jarHeight * 0.3}
            Q ${jarWidth * 0.3} ${jarHeight * 0.25} ${jarWidth * 0.3} ${jarHeight * 0.35}
            L ${jarWidth * 0.3} ${jarHeight * 0.5}
            Q ${jarWidth * 0.3} ${jarHeight * 0.55} ${jarWidth * 0.25} ${jarHeight * 0.6}
          `}
          fill="rgba(255, 255, 255, 0.3)"
        />
      </Svg>
    </View>
  );
}

// Animated components
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
