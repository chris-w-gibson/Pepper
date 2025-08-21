import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
  Modal,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../contexts/ThemeContext';
import AsyncStorage from '@react-native-async-storage/async-storage';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface Props {
  id: string;
  title: string;
  message: string;
  targetRef?: React.RefObject<View>;
  position?: 'top' | 'bottom' | 'left' | 'right';
  showArrow?: boolean;
  onDismiss?: () => void;
  onComplete?: () => void;
  triggerDelay?: number;
}

export function CoachingBubble({
  id,
  title,
  message,
  targetRef,
  position = 'bottom',
  showArrow = true,
  onDismiss,
  onComplete,
  triggerDelay = 500,
}: Props) {
  const { theme } = useTheme();
  const [visible, setVisible] = useState(false);
  const [targetLayout, setTargetLayout] = useState({ x: 0, y: 0, width: 0, height: 0 });
  
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    checkAndShow();
  }, []);

  const checkAndShow = async () => {
    const storageKey = `coaching_${id}_shown`;
    const hasShown = await AsyncStorage.getItem(storageKey);
    
    if (!hasShown) {
      setTimeout(() => {
        measureTarget();
        setVisible(true);
        animateIn();
      }, triggerDelay);
    }
  };

  const measureTarget = () => {
    if (targetRef?.current) {
      targetRef.current.measure((x, y, width, height, pageX, pageY) => {
        setTargetLayout({ x: pageX, y: pageY, width, height });
      });
    }
  };

  const animateIn = () => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        tension: 50,
        friction: 7,
        useNativeDriver: true,
      }),
    ]).start(() => {
      startPulse();
    });
  };

  const startPulse = () => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.05,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    ).start();
  };

  const handleDismiss = async () => {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => {
      setVisible(false);
      onDismiss?.();
    });

    // Mark as shown
    const storageKey = `coaching_${id}_shown`;
    await AsyncStorage.setItem(storageKey, 'true');
  };

  const handleComplete = async () => {
    handleDismiss();
    onComplete?.();
  };

  const getBubblePosition = () => {
    const bubbleWidth = SCREEN_WIDTH * 0.8;
    const bubbleHeight = 150;
    const padding = 20;

    switch (position) {
      case 'top':
        return {
          top: targetLayout.y - bubbleHeight - padding,
          left: targetLayout.x + targetLayout.width / 2 - bubbleWidth / 2,
        };
      case 'bottom':
        return {
          top: targetLayout.y + targetLayout.height + padding,
          left: targetLayout.x + targetLayout.width / 2 - bubbleWidth / 2,
        };
      case 'left':
        return {
          top: targetLayout.y + targetLayout.height / 2 - bubbleHeight / 2,
          left: targetLayout.x - bubbleWidth - padding,
        };
      case 'right':
        return {
          top: targetLayout.y + targetLayout.height / 2 - bubbleHeight / 2,
          left: targetLayout.x + targetLayout.width + padding,
        };
    }
  };

  const renderArrow = () => {
    if (!showArrow) return null;

    const arrowStyle = {
      top: position === 'bottom' ? -10 : undefined,
      bottom: position === 'top' ? -10 : undefined,
      left: position === 'right' ? -10 : undefined,
      right: position === 'left' ? -10 : undefined,
    };

    return (
      <View style={[styles.arrow, arrowStyle, styles[`arrow${position}`]]} />
    );
  };

  if (!visible) return null;

  return (
    <Modal transparent visible animationType="none">
      <BlurView intensity={80} style={styles.container}>
        <TouchableOpacity
          style={StyleSheet.absoluteFillObject}
          activeOpacity={1}
          onPress={handleDismiss}
        />

        {/* Highlight target area */}
        {targetRef && (
          <View
            style={[
              styles.highlight,
              {
                left: targetLayout.x - 10,
                top: targetLayout.y - 10,
                width: targetLayout.width + 20,
                height: targetLayout.height + 20,
              },
            ]}
          />
        )}

        {/* Coaching Bubble */}
        <Animated.View
          style={[
            styles.bubble,
            getBubblePosition(),
            {
              opacity: fadeAnim,
              transform: [
                { scale: Animated.multiply(scaleAnim, pulseAnim) },
              ],
            },
          ]}
        >
          <LinearGradient
            colors={[theme.colors.primary + '10', theme.colors.primary + '05']}
            style={styles.bubbleGradient}
          >
            {renderArrow()}
            
            <View style={styles.content}>
              <View style={styles.header}>
                <Ionicons name="sparkles" size={20} color={theme.colors.primary} />
                <Text style={[styles.title, { color: theme.colors.text }]}>
                  {title}
                </Text>
              </View>
              
              <Text style={[styles.message, { color: theme.colors.textSecondary }]}>
                {message}
              </Text>

              <View style={styles.actions}>
                <TouchableOpacity
                  style={[styles.skipButton]}
                  onPress={handleDismiss}
                >
                  <Text style={[styles.skipText, { color: theme.colors.textSecondary }]}>
                    Skip
                  </Text>
                </TouchableOpacity>
                
                <TouchableOpacity
                  style={[styles.gotItButton, { backgroundColor: theme.colors.primary }]}
                  onPress={handleComplete}
                >
                  <Text style={styles.gotItText}>Got it!</Text>
                </TouchableOpacity>
              </View>
            </View>
          </LinearGradient>
        </Animated.View>
      </BlurView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  highlight: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 8,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  bubble: {
    position: 'absolute',
    width: SCREEN_WIDTH * 0.8,
    maxWidth: 320,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 10,
  },
  bubbleGradient: {
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  arrow: {
    position: 'absolute',
    width: 0,
    height: 0,
    borderStyle: 'solid',
  },
  arrowtop: {
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderBottomWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: 'rgba(255,255,255,0.9)',
    alignSelf: 'center',
  },
  arrowbottom: {
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 10,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: 'rgba(255,255,255,0.9)',
    alignSelf: 'center',
  },
  arrowleft: {
    borderTopWidth: 10,
    borderBottomWidth: 10,
    borderRightWidth: 10,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderRightColor: 'rgba(255,255,255,0.9)',
    alignSelf: 'center',
  },
  arrowright: {
    borderTopWidth: 10,
    borderBottomWidth: 10,
    borderLeftWidth: 10,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: 'rgba(255,255,255,0.9)',
    alignSelf: 'center',
  },
  content: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 12,
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  title: {
    fontSize: 16,
    fontWeight: '600',
  },
  message: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  skipButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  skipText: {
    fontSize: 14,
  },
  gotItButton: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 20,
  },
  gotItText: {
    color: 'white',
    fontSize: 14,
    fontWeight: '600',
  },
});