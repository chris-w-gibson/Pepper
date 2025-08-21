import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../../contexts/ThemeContext';
import { usePepperContext } from '../../contexts/PepperContext';

interface Props {
  size?: 'small' | 'medium' | 'large';
  showLabel?: boolean;
  onPress?: () => void;
  animated?: boolean;
}

export function PepperBalance({ 
  size = 'medium', 
  showLabel = false,
  onPress,
  animated = true 
}: Props) {
  const { theme } = useTheme();
  const navigation = useNavigation();
  const { balance, isLoading } = usePepperContext();
  
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const prevBalance = useRef(balance);

  useEffect(() => {
    if (animated && balance !== prevBalance.current && !isLoading) {
      const increased = balance > prevBalance.current;
      
      Animated.sequence([
        Animated.timing(scaleAnim, {
          toValue: increased ? 1.2 : 0.9,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 50,
          friction: 5,
          useNativeDriver: true,
        }),
      ]).start();
      
      prevBalance.current = balance;
    }
  }, [balance, isLoading, animated]);

  const handlePress = () => {
    if (onPress) {
      onPress();
    } else {
      navigation.navigate('Pepper' as never);
    }
  };

  const sizes = {
    small: {
      container: { paddingHorizontal: 8, paddingVertical: 4 },
      icon: 14,
      text: 12,
      gap: 4,
    },
    medium: {
      container: { paddingHorizontal: 12, paddingVertical: 6 },
      icon: 18,
      text: 14,
      gap: 6,
    },
    large: {
      container: { paddingHorizontal: 16, paddingVertical: 8 },
      icon: 24,
      text: 16,
      gap: 8,
    },
  };

  const config = sizes[size];

  return (
    <TouchableOpacity onPress={handlePress} activeOpacity={0.7}>
      <Animated.View
        style={[
          styles.container,
          config.container,
          {
            backgroundColor: theme.colors.surface,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        <Ionicons 
          name="flame" 
          size={config.icon} 
          color={theme.colors.primary} 
        />
        <Text 
          style={[
            styles.balance, 
            { 
              fontSize: config.text,
              color: theme.colors.text,
            }
          ]}
        >
          {isLoading ? '...' : balance.toLocaleString()}
        </Text>
        {showLabel && (
          <Text 
            style={[
              styles.label, 
              { 
                fontSize: config.text - 2,
                color: theme.colors.textSecondary,
              }
            ]}
          >
            peppers
          </Text>
        )}
      </Animated.View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    gap: 6,
  },
  balance: {
    fontWeight: '600',
  },
  label: {
    fontWeight: '400',
  },
});