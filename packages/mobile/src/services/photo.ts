import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import { apiClient } from './api';

export interface PhotoUploadOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  compress?: boolean;
}

export interface PhotoUploadResult {
  url: string;
  id: string;
  width: number;
  height: number;
  size: number;
}

const DEFAULT_OPTIONS: PhotoUploadOptions = {
  maxWidth: 1080,
  maxHeight: 1080,
  quality: 0.8,
  compress: true,
};

export const photoService = {
  async requestCameraPermission(): Promise<boolean> {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    return status === 'granted';
  },

  async requestMediaLibraryPermission(): Promise<boolean> {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    return status === 'granted';
  },

  async pickFromLibrary(
    options?: PhotoUploadOptions,
  ): Promise<ImagePicker.ImagePickerAsset | null> {
    const hasPermission = await this.requestMediaLibraryPermission();
    if (!hasPermission) {
      throw new Error('Media library permission denied');
    }

    const mergedOptions = { ...DEFAULT_OPTIONS, ...options };

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: mergedOptions.quality,
    });

    if (!result.canceled && result.assets[0]) {
      return result.assets[0];
    }

    return null;
  },

  async takePhoto(options?: PhotoUploadOptions): Promise<ImagePicker.ImagePickerAsset | null> {
    const hasPermission = await this.requestCameraPermission();
    if (!hasPermission) {
      throw new Error('Camera permission denied');
    }

    const mergedOptions = { ...DEFAULT_OPTIONS, ...options };

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: mergedOptions.quality,
    });

    if (!result.canceled && result.assets[0]) {
      return result.assets[0];
    }

    return null;
  },

  async uploadPhoto(uri: string, options?: PhotoUploadOptions): Promise<PhotoUploadResult> {
    try {
      // Get file info
      const fileInfo = await FileSystem.getInfoAsync(uri);
      if (!fileInfo.exists) {
        throw new Error('File does not exist');
      }

      // Create form data
      const formData = new FormData();

      // Append the file
      const file = {
        uri: Platform.OS === 'ios' ? uri.replace('file://', '') : uri,
        type: 'image/jpeg',
        name: `photo_${Date.now()}.jpg`,
      } as any;

      formData.append('photo', file);

      // Add options
      if (options) {
        formData.append('options', JSON.stringify(options));
      }

      // Upload to server
      const response = await apiClient.request({
        method: 'POST',
        url: '/photos/upload',
        data: formData,
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      return response.data;
    } catch (error) {
      console.error('Photo upload error:', error);
      throw new Error('Failed to upload photo');
    }
  },

  async deletePhoto(photoId: string): Promise<void> {
    try {
      await apiClient.request({
        method: 'DELETE',
        url: `/photos/${photoId}`,
      });
    } catch (error) {
      console.error('Photo delete error:', error);
      throw new Error('Failed to delete photo');
    }
  },

  async reorderPhotos(photoIds: string[]): Promise<void> {
    try {
      await apiClient.request({
        method: 'PUT',
        url: '/photos/reorder',
        data: { photoIds },
      });
    } catch (error) {
      console.error('Photo reorder error:', error);
      throw new Error('Failed to reorder photos');
    }
  },

  getPhotoUrl(photoPath: string, size?: 'thumb' | 'medium' | 'large'): string {
    if (!photoPath) return '';

    // If it's already a full URL, return it
    if (photoPath.startsWith('http://') || photoPath.startsWith('https://')) {
      return photoPath;
    }

    // Construct URL based on environment
    const baseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://api.pepper.app';
    const sizeParam = size ? `?size=${size}` : '';

    return `${baseUrl}/photos/${photoPath}${sizeParam}`;
  },

  async compressImage(uri: string, options?: PhotoUploadOptions): Promise<string> {
    const mergedOptions = { ...DEFAULT_OPTIONS, ...options };

    try {
      // Use expo-image-manipulator for compression
      const { manipulateAsync, SaveFormat } = await import('expo-image-manipulator');

      const actions = [];

      // Resize if needed
      if (mergedOptions.maxWidth || mergedOptions.maxHeight) {
        actions.push({
          resize: {
            width: mergedOptions.maxWidth,
            height: mergedOptions.maxHeight,
          },
        });
      }

      const result = await manipulateAsync(uri, actions, {
        compress: mergedOptions.quality,
        format: SaveFormat.JPEG,
      });

      return result.uri;
    } catch (error) {
      console.error('Image compression error:', error);
      // Return original URI if compression fails
      return uri;
    }
  },
};
