import * as FileSystem from 'expo-file-system';
import * as Crypto from 'expo-crypto';
import { Image } from 'react-native';

const CACHE_DIR = `${FileSystem.cacheDirectory}images/`;
const MAX_CACHE_SIZE = 100 * 1024 * 1024; // 100MB
const CACHE_EXPIRY = 7 * 24 * 60 * 60 * 1000; // 7 days

interface CacheEntry {
  uri: string;
  size: number;
  timestamp: number;
}

export const imageCacheService = {
  async ensureCacheDirectory(): Promise<void> {
    const dirInfo = await FileSystem.getInfoAsync(CACHE_DIR);
    if (!dirInfo.exists) {
      await FileSystem.makeDirectoryAsync(CACHE_DIR, { intermediates: true });
    }
  },

  async getCacheKey(uri: string): Promise<string> {
    const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, uri);
    return hash;
  },

  async getCachedImagePath(uri: string): Promise<string | null> {
    try {
      await this.ensureCacheDirectory();

      const cacheKey = await this.getCacheKey(uri);
      const cachedPath = `${CACHE_DIR}${cacheKey}`;

      const fileInfo = await FileSystem.getInfoAsync(cachedPath);

      if (fileInfo.exists && fileInfo.size) {
        // Check if cache is expired
        const modificationTime = fileInfo.modificationTime || 0;
        const now = Date.now();

        if (now - modificationTime > CACHE_EXPIRY) {
          // Cache expired, delete it
          await FileSystem.deleteAsync(cachedPath, { idempotent: true });
          return null;
        }

        return cachedPath;
      }

      return null;
    } catch (error) {
      console.error('Error getting cached image:', error);
      return null;
    }
  },

  async cacheImage(uri: string): Promise<string | null> {
    try {
      await this.ensureCacheDirectory();

      const cacheKey = await this.getCacheKey(uri);
      const cachedPath = `${CACHE_DIR}${cacheKey}`;

      // Check if already cached
      const existingPath = await this.getCachedImagePath(uri);
      if (existingPath) {
        return existingPath;
      }

      // Download and cache the image
      const downloadResult = await FileSystem.downloadAsync(uri, cachedPath);

      if (downloadResult.status === 200) {
        // Clean up old cache if needed
        await this.cleanupCacheIfNeeded();

        return cachedPath;
      }

      return null;
    } catch (error) {
      console.error('Error caching image:', error);
      return null;
    }
  },

  async getCacheSize(): Promise<number> {
    try {
      const files = await FileSystem.readDirectoryAsync(CACHE_DIR);
      let totalSize = 0;

      for (const file of files) {
        const fileInfo = await FileSystem.getInfoAsync(`${CACHE_DIR}${file}`);
        if (fileInfo.exists && fileInfo.size) {
          totalSize += fileInfo.size;
        }
      }

      return totalSize;
    } catch (error) {
      console.error('Error getting cache size:', error);
      return 0;
    }
  },

  async cleanupCacheIfNeeded(): Promise<void> {
    try {
      const cacheSize = await this.getCacheSize();

      if (cacheSize > MAX_CACHE_SIZE) {
        // Get all cache entries with metadata
        const files = await FileSystem.readDirectoryAsync(CACHE_DIR);
        const cacheEntries: CacheEntry[] = [];

        for (const file of files) {
          const filePath = `${CACHE_DIR}${file}`;
          const fileInfo = await FileSystem.getInfoAsync(filePath);

          if (fileInfo.exists && fileInfo.size) {
            cacheEntries.push({
              uri: filePath,
              size: fileInfo.size,
              timestamp: fileInfo.modificationTime || 0,
            });
          }
        }

        // Sort by timestamp (oldest first)
        cacheEntries.sort((a, b) => a.timestamp - b.timestamp);

        // Remove oldest files until we're under the limit
        let currentSize = cacheSize;
        for (const entry of cacheEntries) {
          if (currentSize <= MAX_CACHE_SIZE * 0.8) {
            break; // Keep 80% of max size
          }

          await FileSystem.deleteAsync(entry.uri, { idempotent: true });
          currentSize -= entry.size;
        }
      }
    } catch (error) {
      console.error('Error cleaning up cache:', error);
    }
  },

  async clearCache(): Promise<void> {
    try {
      await FileSystem.deleteAsync(CACHE_DIR, { idempotent: true });
      await this.ensureCacheDirectory();
    } catch (error) {
      console.error('Error clearing cache:', error);
    }
  },

  async preloadImages(uris: string[]): Promise<void> {
    const promises = uris.map(async (uri) => {
      try {
        // Check if already cached
        const cachedPath = await this.getCachedImagePath(uri);
        if (cachedPath) {
          return;
        }

        // Cache the image
        await this.cacheImage(uri);
      } catch (error) {
        console.error(`Error preloading image ${uri}:`, error);
      }
    });

    await Promise.all(promises);
  },

  async getCachedOrRemoteUri(uri: string): Promise<string> {
    if (!uri) return '';

    // Check if it's already a local file
    if (uri.startsWith('file://')) {
      return uri;
    }

    // Try to get cached version
    const cachedPath = await this.getCachedImagePath(uri);
    if (cachedPath) {
      return cachedPath;
    }

    // Return original URI (will be cached on first load)
    return uri;
  },

  // React Native Image prefetch wrapper with caching
  async prefetchImage(uri: string): Promise<void> {
    try {
      // First try to cache it locally
      const cachedPath = await this.cacheImage(uri);

      if (cachedPath) {
        // Also prefetch using React Native's Image.prefetch
        await Image.prefetch(cachedPath);
      } else {
        // Fallback to React Native's prefetch
        await Image.prefetch(uri);
      }
    } catch (error) {
      console.error('Error prefetching image:', error);
    }
  },
};
