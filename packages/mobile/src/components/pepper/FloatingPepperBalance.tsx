import React, { useRef, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
  LayoutAnimation,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../../contexts/ThemeContext';
import { usePepperContext } from '../../contexts/PepperContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface Props {
  position?: 'top-right' | 'top-left' | 'bottom-right' | 'bottom-left';
  showAnimation?: boolean;
  style?: any;
}

export function FloatingPepperBalance({ 
  position = 'top-right',
  showAnimation = true,
  style 
}: Props) {
  const { theme } = useTheme();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { balance, isLoading } = usePepperContext();
  
  const [isExpanded, setIsExpanded] = useState(false);
  const scaleAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const prevBalance = useRef(balance);

  useEffect(() => {
    // Initial entrance animation
    Animated.spring(scaleAnim, {
      toValue: 1,
      tension: 50,
      friction: 7,
      useNativeDriver: true,
    }).start();
  }, []);

  useEffect(() => {
    // Pulse animation on balance change
    if (balance !== prevBalance.current && !isLoading && showAnimation) {
      const isIncrease = balance > prevBalance.current;
      
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: isIncrease ? 1.3 : 0.8,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.spring(pulseAnim, {
          toValue: 1,
          tension: 50,
          friction: 5,
          useNativeDriver: true,
        }),
      ]).start();
      
      prevBalance.current = balance;
    }
  }, [balance, isLoading, showAnimation]);

  const handlePress = () => {
    navigation.navigate('Pepper' as never);
  };

  const handleLongPress = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setIsExpanded(!isExpanded);
  };

  const getPositionStyle = () => {
    const base = { position: 'absolute' as const };
    const margin = 16;
    
    switch (position) {
      case 'top-left':
        return { ...base, top: insets.top + margin, left: margin };
      case 'top-right':
        return { ...base, top: insets.top + margin, right: margin };
      case 'bottom-left':
        return { ...base, bottom: insets.bottom + margin, left: margin };
      case 'bottom-right':
        return { ...base, bottom: insets.bottom + margin, right: margin };
    }
  };

  return (
    <Animated.View
      style={[
        styles.container,
        getPositionStyle(),
        {
          transform: [
            { scale: Animated.multiply(scaleAnim, pulseAnim) },
          ],
        },
        style,
      ]}
    >
      <TouchableOpacity
        style={[
          styles.button,
          {
            backgroundColor: theme.colors.card,
            borderColor: theme.colors.border,
            shadowColor: theme.colors.shadow,
          },
          isExpanded && styles.expandedButton,
        ]}
        onPress={handlePress}
        onLongPress={handleLongPress}
        activeOpacity={0.8}
      >
        <View style={styles.content}>
          <Ionicons name="flame" size={24} color={theme.colors.primary} />
          <Text style={[styles.balance, { color: theme.colors.text }]}>
            {isLoading ? '...' : balance.toLocaleString()}
          </Text>
        </View>
        
        {isExpanded && (
          <View style={styles.expandedContent}>
            <Text style={[styles.expandedLabel, { color: theme.colors.textSecondary }]}>
              Pepper Balance
            </Text>
            <TouchableOpacity
              style={[styles.expandedAction, { backgroundColor: theme.colors.primary }]}
              onPress={handlePress}
            >
              <Text style={[styles.expandedActionText, { color: theme.colors.white }]}>
                View Details
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    zIndex: 999,
  },
  button: {
    flexDirection: 'column',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 30,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 8,
  },
  expandedButton: {
    borderRadius: 16,
    paddingVertical: 16,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  balance: {
    fontSize: 16,
    fontWeight: '600',
  },
  expandedContent: {
    marginTop: 12,
    alignItems: 'center',
  },
  expandedLabel: {
    fontSize: 12,
    marginBottom: 8,
  },
  expandedAction: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
  },
  expandedActionText: {
    fontSize: 14,
    fontWeight: '600',
  },
});