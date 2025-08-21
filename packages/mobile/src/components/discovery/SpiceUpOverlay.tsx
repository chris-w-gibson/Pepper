import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Modal,
  Dimensions,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { usePepper } from '../../hooks/usePepper';
import { Avatar } from '../common/Avatar';
import { PepperBalance } from '../pepper/PepperBalance';
import type { DiscoveryProfile } from '@pepper/shared/types/discovery';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface Props {
  profile: DiscoveryProfile;
  onClose: () => void;
  onSuccess: () => void;
}

export function SpiceUpOverlay({ profile, onClose, onSuccess }: Props) {
  const { theme } = useTheme();
  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  const { balance, sendSpiceMessage } = usePepper();
  
  const slideAnim = useRef(new Animated.Value(SCREEN_HEIGHT)).current;
  const pepperAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    // Slide in animation
    Animated.spring(slideAnim, {
      toValue: 0,
      tension: 50,
      friction: 8,
      useNativeDriver: true,
    }).start();
  }, []);

  const handleClose = () => {
    Animated.timing(slideAnim, {
      toValue: SCREEN_HEIGHT,
      duration: 300,
      useNativeDriver: true,
    }).start(() => onClose());
  };

  const handleSend = async () => {
    if (!message.trim() || balance < 1 || isSending) return;

    setIsSending(true);

    // Animate pepper flying to avatar
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.8,
        duration: 100,
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.timing(pepperAnim, {
          toValue: 1,
          duration: 600,
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 0,
          duration: 600,
          useNativeDriver: true,
        }),
      ]),
    ]).start();

    try {
      await sendSpiceMessage(profile.id, message);
      setTimeout(() => {
        onSuccess();
      }, 800);
    } catch (error) {
      setIsSending(false);
      pepperAnim.setValue(0);
      scaleAnim.setValue(1);
    }
  };

  const pepperTranslateX = pepperAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -SCREEN_WIDTH / 2 + 60],
  });

  const pepperTranslateY = pepperAnim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, -100, -SCREEN_HEIGHT / 2 + 100],
  });

  const canSend = message.trim().length > 0 && balance >= 1 && !isSending;

  return (
    <Modal
      transparent
      visible
      animationType="fade"
      onRequestClose={handleClose}
    >
      <BlurView intensity={20} style={styles.container}>
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={handleClose}
        />

        <Animated.View
          style={[
            styles.sheet,
            {
              transform: [{ translateY: slideAnim }],
              backgroundColor: theme.colors.card,
            },
          ]}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.content}
          >
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.headerInfo}>
                <Avatar size={50} uri={profile.photoUrls[0]} />
                <View style={styles.headerText}>
                  <Text style={[styles.title, { color: theme.colors.text }]}>
                    Spice up {profile.name}'s day
                  </Text>
                  <Text style={[styles.subtitle, { color: theme.colors.textSecondary }]}>
                    Send a message for 1 pepper
                  </Text>
                </View>
              </View>
              <TouchableOpacity onPress={handleClose}>
                <Ionicons name="close" size={24} color={theme.colors.text} />
              </TouchableOpacity>
            </View>

            {/* Message Input */}
            <View style={[styles.inputContainer, { borderColor: theme.colors.border }]}>
              <TextInput
                style={[styles.input, { color: theme.colors.text }]}
                placeholder="Write something spicy..."
                placeholderTextColor={theme.colors.textSecondary}
                value={message}
                onChangeText={setMessage}
                maxLength={140}
                multiline
                autoFocus
              />
              <Text style={[styles.charCount, { color: theme.colors.textSecondary }]}>
                {message.length}/140
              </Text>
            </View>

            {/* Info Box */}
            <View style={[styles.infoBox, { backgroundColor: theme.colors.surface }]}>
              <Ionicons name="information-circle" size={20} color={theme.colors.primary} />
              <Text style={[styles.infoText, { color: theme.colors.textSecondary }]}>
                If {profile.name} doesn't respond within 72 hours, you'll get your pepper back
              </Text>
            </View>

            {/* Send Button */}
            <TouchableOpacity
              style={[
                styles.sendButton,
                {
                  backgroundColor: canSend ? theme.colors.primary : theme.colors.disabled,
                },
              ]}
              onPress={handleSend}
              disabled={!canSend}
            >
              <View style={styles.buttonContent}>
                <Text style={[styles.sendText, { color: theme.colors.white }]}>
                  Send Message
                </Text>
                <View style={styles.pepperCost}>
                  <Text style={[styles.costText, { color: theme.colors.white }]}>
                    1
                  </Text>
                  <Ionicons name="flame" size={16} color={theme.colors.white} />
                </View>
              </View>
            </TouchableOpacity>

            {/* Balance Display */}
            <View style={styles.balanceContainer}>
              <Text style={[styles.balanceLabel, { color: theme.colors.textSecondary }]}>
                Your balance:
              </Text>
              <PepperBalance />
            </View>
          </KeyboardAvoidingView>

          {/* Flying Pepper Animation */}
          <Animated.View
            style={[
              styles.flyingPepper,
              {
                transform: [
                  { translateX: pepperTranslateX },
                  { translateY: pepperTranslateY },
                  { scale: scaleAnim },
                ],
                opacity: pepperAnim,
              },
            ]}
            pointerEvents="none"
          >
            <Ionicons name="flame" size={30} color={theme.colors.primary} />
          </Animated.View>
        </Animated.View>
      </BlurView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  backdrop: {
    flex: 1,
  },
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 10,
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  headerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  headerText: {
    marginLeft: 12,
    flex: 1,
  },
  title: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 2,
  },
  subtitle: {
    fontSize: 14,
  },
  inputContainer: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    minHeight: 100,
    marginBottom: 16,
  },
  input: {
    fontSize: 16,
    lineHeight: 22,
  },
  charCount: {
    fontSize: 12,
    textAlign: 'right',
    marginTop: 8,
  },
  infoBox: {
    flexDirection: 'row',
    padding: 12,
    borderRadius: 8,
    marginBottom: 20,
  },
  infoText: {
    fontSize: 13,
    marginLeft: 8,
    flex: 1,
    lineHeight: 18,
  },
  sendButton: {
    paddingVertical: 16,
    borderRadius: 12,
    marginBottom: 16,
  },
  buttonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendText: {
    fontSize: 16,
    fontWeight: '600',
    marginRight: 12,
  },
  pepperCost: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  costText: {
    fontSize: 14,
    fontWeight: '600',
    marginRight: 4,
  },
  balanceContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  balanceLabel: {
    fontSize: 14,
  },
  flyingPepper: {
    position: 'absolute',
    bottom: 180,
    right: 80,
  },
});