import React, { useState, useEffect } from 'react';
import { Image, ImageProps, ActivityIndicator, View, StyleSheet } from 'react-native';
import { imageCacheService } from '@/services/imageCache';
import { useTheme } from '@/contexts/ThemeContext';

interface CachedImageProps extends Omit<ImageProps, 'source'> {
  uri: string;
  placeholder?: React.ReactNode;
  showLoading?: boolean;
  cacheEnabled?: boolean;
}

export function CachedImage({
  uri,
  placeholder,
  showLoading = true,
  cacheEnabled = true,
  style,
  ...props
}: CachedImageProps) {
  const { theme } = useTheme();
  const [imageUri, setImageUri] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    loadImage();
  }, [uri, cacheEnabled]);

  async function loadImage() {
    if (!uri) {
      setLoading(false);
      setError(true);
      return;
    }

    setLoading(true);
    setError(false);

    try {
      if (cacheEnabled) {
        // Try to get cached image
        const cachedUri = await imageCacheService.getCachedOrRemoteUri(uri);
        setImageUri(cachedUri);

        // If not cached, cache it in the background
        if (cachedUri === uri) {
          imageCacheService.cacheImage(uri).then((cachedPath) => {
            if (cachedPath) {
              setImageUri(cachedPath);
            }
          });
        }
      } else {
        setImageUri(uri);
      }
    } catch (err) {
      console.error('Error loading image:', err);
      setError(true);
    }
  }

  const handleLoadEnd = () => {
    setLoading(false);
  };

  const handleError = () => {
    setLoading(false);
    setError(true);
  };

  if (error && placeholder) {
    return <>{placeholder}</>;
  }

  return (
    <View style={[styles.container, style]}>
      {loading && showLoading && (
        <View style={[StyleSheet.absoluteFillObject, styles.loadingContainer]}>
          <ActivityIndicator size="small" color={theme.colors.primary} />
        </View>
      )}

      {imageUri ? (
        <Image
          {...props}
          source={{ uri: imageUri }}
          style={[styles.image, style]}
          onLoadEnd={handleLoadEnd}
          onError={handleError}
          accessible={true}
          accessibilityRole="image"
          testID={loading ? 'cached-image-loading' : 'cached-image'}
        />
      ) : (
        placeholder && <>{placeholder}</>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  loadingContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
  },
});
