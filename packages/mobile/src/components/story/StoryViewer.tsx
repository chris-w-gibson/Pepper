import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  Dimensions,
  TouchableWithoutFeedback,
  Animated,
  StatusBar,
  Platform,
  SafeAreaView,
  Text,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { Avatar } from '../common/Avatar';
import { CachedImage } from '../common/CachedImage';
import type { Story, StoryItem } from '@pepper/shared/types/story';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface Props {
  stories: Story[];
  initialStoryIndex?: number;
  onClose: () => void;
  onStoryViewed?: (storyId: string, itemId: string) => void;
}

export function StoryViewer({
  stories,
  initialStoryIndex = 0,
  onClose,
  onStoryViewed,
}: Props) {
  const { theme } = useTheme();
  const [currentStoryIndex, setCurrentStoryIndex] = useState(initialStoryIndex);
  const [currentItemIndex, setCurrentItemIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  
  const progressAnimation = useRef(new Animated.Value(0)).current;
  const currentStory = stories[currentStoryIndex];
  const currentItem = currentStory?.items[currentItemIndex];
  
  const videoRef = useRef<Video>(null);
  const progressAnimationRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    StatusBar.setHidden(true);
    return () => StatusBar.setHidden(false);
  }, []);

  useEffect(() => {
    if (currentItem) {
      startProgress();
      markAsViewed();
    }
  }, [currentStoryIndex, currentItemIndex]);

  const startProgress = useCallback(() => {
    progressAnimation.setValue(0);
    
    const duration = currentItem?.type === 'video' ? 15000 : 5000;
    
    progressAnimationRef.current = Animated.timing(progressAnimation, {
      toValue: 1,
      duration,
      useNativeDriver: false,
    });

    progressAnimationRef.current.start(({ finished }) => {
      if (finished && !isPaused) {
        goToNext();
      }
    });
  }, [currentItem, isPaused]);

  const pauseProgress = useCallback(() => {
    if (progressAnimationRef.current) {
      progressAnimationRef.current.stop();
    }
    setIsPaused(true);
  }, []);

  const resumeProgress = useCallback(() => {
    setIsPaused(false);
    startProgress();
  }, [startProgress]);

  const markAsViewed = useCallback(() => {
    if (currentItem && onStoryViewed) {
      onStoryViewed(currentStory.id, currentItem.id);
    }
  }, [currentStory, currentItem, onStoryViewed]);

  const goToNext = useCallback(() => {
    if (currentItemIndex < currentStory.items.length - 1) {
      setCurrentItemIndex(currentItemIndex + 1);
      setIsLoading(true);
    } else if (currentStoryIndex < stories.length - 1) {
      setCurrentStoryIndex(currentStoryIndex + 1);
      setCurrentItemIndex(0);
      setIsLoading(true);
    } else {
      onClose();
    }
  }, [currentItemIndex, currentStoryIndex, currentStory, stories.length, onClose]);

  const goToPrevious = useCallback(() => {
    if (currentItemIndex > 0) {
      setCurrentItemIndex(currentItemIndex - 1);
      setIsLoading(true);
    } else if (currentStoryIndex > 0) {
      setCurrentStoryIndex(currentStoryIndex - 1);
      const prevStory = stories[currentStoryIndex - 1];
      setCurrentItemIndex(prevStory.items.length - 1);
      setIsLoading(true);
    }
  }, [currentItemIndex, currentStoryIndex, stories]);

  const handleScreenPress = useCallback((event: any) => {
    const { locationX } = event.nativeEvent;
    if (locationX < SCREEN_WIDTH / 2) {
      goToPrevious();
    } else {
      goToNext();
    }
  }, [goToNext, goToPrevious]);

  const handleLongPress = useCallback(() => {
    pauseProgress();
  }, [pauseProgress]);

  const handlePressOut = useCallback(() => {
    resumeProgress();
  }, [resumeProgress]);

  const renderProgressBars = () => {
    return (
      <View style={styles.progressContainer}>
        {currentStory.items.map((_, index) => (
          <View key={index} style={styles.progressBarContainer}>
            <View style={[styles.progressBarBackground, { backgroundColor: 'rgba(255,255,255,0.3)' }]} />
            {index < currentItemIndex && (
              <View style={[styles.progressBarFill, { backgroundColor: 'white' }]} />
            )}
            {index === currentItemIndex && (
              <Animated.View
                style={[
                  styles.progressBarFill,
                  {
                    backgroundColor: 'white',
                    width: progressAnimation.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0%', '100%'],
                    }),
                  },
                ]}
              />
            )}
          </View>
        ))}
      </View>
    );
  };

  const renderContent = () => {
    if (!currentItem) return null;

    if (currentItem.type === 'photo') {
      return (
        <CachedImage
          source={{ uri: currentItem.url }}
          style={styles.media}
          onLoadEnd={() => setIsLoading(false)}
        />
      );
    } else if (currentItem.type === 'video') {
      return (
        <Video
          ref={videoRef}
          source={{ uri: currentItem.url }}
          style={styles.media}
          shouldPlay={!isPaused}
          isLooping={false}
          resizeMode={ResizeMode.COVER}
          onLoad={() => setIsLoading(false)}
          onPlaybackStatusUpdate={(status) => {
            if (status.isLoaded && status.didJustFinish) {
              goToNext();
            }
          }}
        />
      );
    }
  };

  if (!currentStory || !currentItem) return null;

  return (
    <View style={styles.container}>
      <TouchableWithoutFeedback
        onPress={handleScreenPress}
        onLongPress={handleLongPress}
        onPressOut={handlePressOut}
      >
        <View style={styles.content}>
          {renderContent()}
          
          {isLoading && (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="white" />
            </View>
          )}

          <LinearGradient
            colors={['rgba(0,0,0,0.6)', 'transparent', 'transparent', 'rgba(0,0,0,0.4)']}
            style={styles.overlay}
          >
            <SafeAreaView style={styles.safeArea}>
              {/* Progress Bars */}
              {renderProgressBars()}

              {/* Header */}
              <View style={styles.header}>
                <TouchableOpacity 
                  style={styles.userInfo}
                  activeOpacity={0.8}
                >
                  <Avatar size={40} uri={currentStory.user.photoUrl} />
                  <View style={styles.userText}>
                    <Text style={styles.username}>{currentStory.user.name}</Text>
                    <Text style={styles.timestamp}>
                      {getRelativeTime(currentItem.createdAt)}
                    </Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                  <Ionicons name="close" size={28} color="white" />
                </TouchableOpacity>
              </View>

              {/* Caption */}
              {currentItem.caption && (
                <View style={styles.captionContainer}>
                  <Text style={styles.caption}>{currentItem.caption}</Text>
                </View>
              )}
            </SafeAreaView>
          </LinearGradient>
        </View>
      </TouchableWithoutFeedback>
    </View>
  );
}

function getRelativeTime(date: Date): string {
  const now = new Date();
  const diff = now.getTime() - new Date(date).getTime();
  const hours = Math.floor(diff / (1000 * 60 * 60));
  
  if (hours < 1) return 'Just now';
  if (hours < 24) return `${hours}h ago`;
  
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'black',
  },
  content: {
    flex: 1,
  },
  media: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
  },
  safeArea: {
    flex: 1,
  },
  progressContainer: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingTop: 8,
    gap: 4,
  },
  progressBarContainer: {
    flex: 1,
    height: 2,
    position: 'relative',
  },
  progressBarBackground: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    borderRadius: 1,
  },
  progressBarFill: {
    position: 'absolute',
    top: 0,
    left: 0,
    height: 2,
    borderRadius: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  userText: {
    marginLeft: 12,
  },
  username: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  timestamp: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    marginTop: 2,
  },
  closeButton: {
    padding: 8,
  },
  captionContainer: {
    position: 'absolute',
    bottom: 20,
    left: 16,
    right: 16,
    backgroundColor: 'rgba(0,0,0,0.7)',
    padding: 12,
    borderRadius: 8,
  },
  caption: {
    color: 'white',
    fontSize: 14,
    lineHeight: 20,
  },
  loadingContainer: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.8)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});