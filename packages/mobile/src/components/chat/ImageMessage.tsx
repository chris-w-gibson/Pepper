import React, { useState } from 'react';
import {
  View,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/ThemeContext';
import { haptic } from '@/services/haptics';

interface ImageMessageProps {
  uri: string;
  width?: number;
  height?: number;
  isMyMessage: boolean;
}

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
const MAX_WIDTH = screenWidth * 0.7;
const MAX_HEIGHT = 300;

export function ImageMessage({ uri, width = 300, height = 400, isMyMessage }: ImageMessageProps) {
  const { theme } = useTheme();
  const [isLoading, setIsLoading] = useState(true);
  const [fullScreenVisible, setFullScreenVisible] = useState(false);
  const [error, setError] = useState(false);

  // Calculate display dimensions while maintaining aspect ratio
  const aspectRatio = width / height;
  let displayWidth = MAX_WIDTH;
  let displayHeight = displayWidth / aspectRatio;

  if (displayHeight > MAX_HEIGHT) {
    displayHeight = MAX_HEIGHT;
    displayWidth = displayHeight * aspectRatio;
  }

  const handlePress = () => {
    haptic.light();
    setFullScreenVisible(true);
  };

  const handleClose = () => {
    haptic.light();
    setFullScreenVisible(false);
  };

  const handleLoadEnd = () => {
    setIsLoading(false);
  };

  const handleError = () => {
    setIsLoading(false);
    setError(true);
  };

  if (error) {
    return (
      <View
        style={[
          styles.errorContainer,
          {
            backgroundColor: isMyMessage ? theme.colors.primary : theme.colors.surface,
            width: displayWidth,
            height: displayHeight,
          },
        ]}
      >
        <Ionicons name="image-outline" size={40} color={theme.colors.textSecondary} />
      </View>
    );
  }

  return (
    <>
      <TouchableOpacity
        style={[
          styles.container,
          {
            width: displayWidth,
            height: displayHeight,
          },
        ]}
        onPress={handlePress}
        activeOpacity={0.9}
      >
        <Image
          source={{ uri }}
          style={styles.image}
          onLoadEnd={handleLoadEnd}
          onError={handleError}
          resizeMode="cover"
        />

        {isLoading && (
          <View style={[styles.loadingOverlay, { backgroundColor: theme.colors.surface }]}>
            <ActivityIndicator size="small" color={theme.colors.primary} />
          </View>
        )}

        <View style={styles.overlayGradient}>
          <Ionicons name="expand-outline" size={20} color="#FFFFFF" />
        </View>
      </TouchableOpacity>

      {/* Full Screen Modal */}
      <Modal
        visible={fullScreenVisible}
        transparent
        animationType="fade"
        onRequestClose={handleClose}
      >
        <View style={styles.fullScreenContainer}>
          <TouchableOpacity style={styles.closeButton} onPress={handleClose}>
            <Ionicons name="close" size={30} color="#FFFFFF" />
          </TouchableOpacity>

          <Image source={{ uri }} style={styles.fullScreenImage} resizeMode="contain" />
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  overlayGradient: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  errorContainer: {
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullScreenContainer: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  fullScreenImage: {
    width: screenWidth,
    height: screenHeight,
  },
  closeButton: {
    position: 'absolute',
    top: 50,
    right: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
});
