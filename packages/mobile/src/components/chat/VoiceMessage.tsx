import React, { useState, useRef, useEffect } from 'react';
import { View, TouchableOpacity, Text, StyleSheet, Animated } from 'react-native';
import { Audio } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { haptic } from '@/services/haptics';

interface VoiceMessageProps {
  uri: string;
  duration: number;
  isMyMessage: boolean;
}

export function VoiceMessage({ uri, duration, isMyMessage }: VoiceMessageProps) {
  const { theme } = useTheme();
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackPosition, setPlaybackPosition] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  const sound = useRef<Audio.Sound | null>(null);
  const progressAnimation = useRef(new Animated.Value(0)).current;
  const playbackStatusUpdateInterval = useRef<NodeJS.Timer | null>(null);

  useEffect(() => {
    return () => {
      if (sound.current) {
        sound.current.unloadAsync();
      }
      if (playbackStatusUpdateInterval.current) {
        clearInterval(playbackStatusUpdateInterval.current);
      }
    };
  }, []);

  const loadSound = async () => {
    try {
      const { sound: audioSound } = await Audio.Sound.createAsync({ uri }, { shouldPlay: false });
      sound.current = audioSound;

      // Set up status update listener
      audioSound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded) {
          if (status.didJustFinish) {
            setIsPlaying(false);
            setPlaybackPosition(0);
            progressAnimation.setValue(0);
          }
        }
      });
    } catch (error) {
      console.error('Error loading sound:', error);
    }
  };

  const playPause = async () => {
    try {
      haptic.light();

      if (!sound.current) {
        setIsLoading(true);
        await loadSound();
        setIsLoading(false);
      }

      if (isPlaying) {
        await sound.current?.pauseAsync();
        setIsPlaying(false);

        if (playbackStatusUpdateInterval.current) {
          clearInterval(playbackStatusUpdateInterval.current);
        }
      } else {
        await sound.current?.playAsync();
        setIsPlaying(true);

        // Update progress
        playbackStatusUpdateInterval.current = setInterval(async () => {
          const status = await sound.current?.getStatusAsync();
          if (status?.isLoaded && status.isPlaying) {
            const progress = status.positionMillis / (duration * 1000);
            setPlaybackPosition(Math.floor(status.positionMillis / 1000));

            Animated.timing(progressAnimation, {
              toValue: progress,
              duration: 100,
              useNativeDriver: false,
            }).start();
          }
        }, 100);
      }
    } catch (error) {
      console.error('Error playing sound:', error);
      setIsPlaying(false);
    }
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const currentTime = isPlaying ? playbackPosition : duration;

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: isMyMessage ? theme.colors.primary : theme.colors.surface,
        },
      ]}
    >
      <TouchableOpacity
        style={[
          styles.playButton,
          {
            backgroundColor: isMyMessage ? 'rgba(255, 255, 255, 0.2)' : theme.colors.primary + '20',
          },
        ]}
        onPress={playPause}
        disabled={isLoading}
      >
        {isLoading ? (
          <Ionicons
            name="hourglass-outline"
            size={20}
            color={isMyMessage ? '#FFFFFF' : theme.colors.primary}
          />
        ) : (
          <Ionicons
            name={isPlaying ? 'pause' : 'play'}
            size={20}
            color={isMyMessage ? '#FFFFFF' : theme.colors.primary}
          />
        )}
      </TouchableOpacity>

      <View style={styles.waveformContainer}>
        {/* Progress Bar Background */}
        <View
          style={[
            styles.progressBarBackground,
            {
              backgroundColor: isMyMessage ? 'rgba(255, 255, 255, 0.3)' : theme.colors.border,
            },
          ]}
        />

        {/* Progress Bar */}
        <Animated.View
          style={[
            styles.progressBar,
            {
              backgroundColor: isMyMessage ? '#FFFFFF' : theme.colors.primary,
              width: progressAnimation.interpolate({
                inputRange: [0, 1],
                outputRange: ['0%', '100%'],
              }),
            },
          ]}
        />

        {/* Waveform Visualization */}
        <View style={styles.waveform}>
          {Array.from({ length: 20 }).map((_, index) => (
            <View
              key={index}
              style={[
                styles.waveformBar,
                {
                  backgroundColor: isMyMessage
                    ? 'rgba(255, 255, 255, 0.6)'
                    : theme.colors.textSecondary,
                  height: Math.random() * 20 + 10,
                },
              ]}
            />
          ))}
        </View>
      </View>

      <Text
        style={[
          styles.duration,
          {
            color: isMyMessage ? 'rgba(255, 255, 255, 0.8)' : theme.colors.textSecondary,
          },
        ]}
      >
        {formatDuration(currentTime)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 20,
    minWidth: 200,
    maxWidth: '75%',
  },
  playButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  waveformContainer: {
    flex: 1,
    height: 32,
    marginRight: 12,
    position: 'relative',
  },
  progressBarBackground: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 4,
    borderRadius: 2,
    top: 14,
  },
  progressBar: {
    position: 'absolute',
    left: 0,
    height: 4,
    borderRadius: 2,
    top: 14,
  },
  waveform: {
    flexDirection: 'row',
    alignItems: 'center',
    height: '100%',
    gap: 2,
  },
  waveformBar: {
    width: 2,
    borderRadius: 1,
  },
  duration: {
    fontSize: 12,
    fontWeight: '600',
    minWidth: 35,
  },
});
