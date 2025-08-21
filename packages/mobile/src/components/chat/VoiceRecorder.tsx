import React, { useState, useRef, useEffect } from 'react';
import { View, TouchableOpacity, Text, StyleSheet, Animated, Modal, Alert } from 'react-native';
import { Audio } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { haptic } from '@/services/haptics';

interface VoiceRecorderProps {
  onSendVoiceMessage: (audioUri: string, duration: number) => void;
  onCancel?: () => void;
}

export function VoiceRecorder({ onSendVoiceMessage, onCancel }: VoiceRecorderProps) {
  const { theme } = useTheme();
  const [isRecording, setIsRecording] = useState(false);
  const [recordingDuration, setRecordingDuration] = useState(0);
  const [permissionResponse, requestPermission] = Audio.usePermissions();

  const recording = useRef<Audio.Recording | null>(null);
  const animatedValue = useRef(new Animated.Value(1)).current;
  const durationInterval = useRef<NodeJS.Timer | null>(null);
  const recordingStartTime = useRef<number>(0);

  useEffect(() => {
    // Configure audio mode
    Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
    });

    return () => {
      if (recording.current) {
        recording.current.stopAndUnloadAsync();
      }
      if (durationInterval.current) {
        clearInterval(durationInterval.current);
      }
    };
  }, []);

  useEffect(() => {
    if (isRecording) {
      // Start pulsing animation
      Animated.loop(
        Animated.sequence([
          Animated.timing(animatedValue, {
            toValue: 1.2,
            duration: 500,
            useNativeDriver: true,
          }),
          Animated.timing(animatedValue, {
            toValue: 1,
            duration: 500,
            useNativeDriver: true,
          }),
        ]),
      ).start();
    } else {
      animatedValue.setValue(1);
    }
  }, [isRecording, animatedValue]);

  const startRecording = async () => {
    try {
      if (permissionResponse?.status !== 'granted') {
        const permission = await requestPermission();
        if (permission.status !== 'granted') {
          Alert.alert(
            'Permission Required',
            'Please allow microphone access to send voice messages.',
          );
          return;
        }
      }

      haptic.medium();

      // Start recording
      const { recording: newRecording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY,
      );

      recording.current = newRecording;
      setIsRecording(true);
      recordingStartTime.current = Date.now();

      // Update duration every 100ms
      durationInterval.current = setInterval(() => {
        const elapsed = Date.now() - recordingStartTime.current;
        setRecordingDuration(Math.floor(elapsed / 1000));
      }, 100);
    } catch (error) {
      console.error('Failed to start recording:', error);
      Alert.alert('Error', 'Failed to start recording. Please try again.');
    }
  };

  const stopRecording = async () => {
    if (!recording.current) return;

    try {
      haptic.light();

      await recording.current.stopAndUnloadAsync();
      const uri = recording.current.getURI();

      if (durationInterval.current) {
        clearInterval(durationInterval.current);
        durationInterval.current = null;
      }

      if (uri && recordingDuration > 0) {
        onSendVoiceMessage(uri, recordingDuration);
      }

      recording.current = null;
      setIsRecording(false);
      setRecordingDuration(0);
    } catch (error) {
      console.error('Failed to stop recording:', error);
      Alert.alert('Error', 'Failed to save recording. Please try again.');
    }
  };

  const cancelRecording = async () => {
    if (!recording.current) return;

    try {
      haptic.warning();

      await recording.current.stopAndUnloadAsync();
      recording.current = null;

      if (durationInterval.current) {
        clearInterval(durationInterval.current);
        durationInterval.current = null;
      }

      setIsRecording(false);
      setRecordingDuration(0);
      onCancel?.();
    } catch (error) {
      console.error('Failed to cancel recording:', error);
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <>
      {/* Record Button */}
      <TouchableOpacity
        style={styles.micButton}
        onPressIn={startRecording}
        onPressOut={stopRecording}
        disabled={isRecording && recordingDuration === 0}
      >
        <Ionicons
          name={isRecording ? 'mic' : 'mic-outline'}
          size={24}
          color={isRecording ? theme.colors.error : theme.colors.primary}
        />
      </TouchableOpacity>

      {/* Recording Modal */}
      <Modal visible={isRecording} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.recordingContainer, { backgroundColor: theme.colors.surface }]}>
            <Text style={[styles.recordingTitle, { color: theme.colors.text }]}>
              Recording Voice Message
            </Text>

            {/* Animated Recording Indicator */}
            <Animated.View
              style={[
                styles.recordingIndicator,
                {
                  backgroundColor: theme.colors.error,
                  transform: [{ scale: animatedValue }],
                },
              ]}
            >
              <Ionicons name="mic" size={32} color="#FFFFFF" />
            </Animated.View>

            {/* Duration */}
            <Text style={[styles.duration, { color: theme.colors.text }]}>
              {formatDuration(recordingDuration)}
            </Text>

            {/* Instructions */}
            <Text style={[styles.instructions, { color: theme.colors.textSecondary }]}>
              Release to send • Swipe to cancel
            </Text>

            {/* Cancel Button */}
            <TouchableOpacity
              style={[styles.cancelButton, { backgroundColor: theme.colors.border }]}
              onPress={cancelRecording}
            >
              <Ionicons name="close" size={24} color={theme.colors.text} />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  micButton: {
    padding: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  recordingContainer: {
    width: '80%',
    paddingVertical: 32,
    paddingHorizontal: 24,
    borderRadius: 24,
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  recordingTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 24,
  },
  recordingIndicator: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  duration: {
    fontSize: 32,
    fontWeight: '700',
    marginBottom: 16,
  },
  instructions: {
    fontSize: 14,
    marginBottom: 24,
  },
  cancelButton: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
