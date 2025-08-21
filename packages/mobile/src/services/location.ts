import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { apiClient } from './api';

export interface LocationData {
  latitude: number;
  longitude: number;
  accuracy?: number;
  altitude?: number;
  altitudeAccuracy?: number;
  heading?: number;
  speed?: number;
  timestamp: number;
}

export interface GeocodeResult {
  city?: string;
  country?: string;
  district?: string;
  isoCountryCode?: string;
  name?: string;
  postalCode?: string;
  region?: string;
  street?: string;
  streetNumber?: string;
  subregion?: string;
  timezone?: string;
}

export const locationService = {
  async requestPermission(): Promise<boolean> {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      return status === 'granted';
    } catch (error) {
      console.error('Error requesting location permission:', error);
      return false;
    }
  },

  async requestBackgroundPermission(): Promise<boolean> {
    try {
      if (Platform.OS === 'android') {
        const { status } = await Location.requestBackgroundPermissionsAsync();
        return status === 'granted';
      }
      // iOS handles background permissions differently
      return true;
    } catch (error) {
      console.error('Error requesting background location permission:', error);
      return false;
    }
  },

  async getCurrentLocation(options?: Location.LocationOptions): Promise<LocationData | null> {
    try {
      const hasPermission = await this.checkPermission();
      if (!hasPermission) {
        const granted = await this.requestPermission();
        if (!granted) {
          return null;
        }
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
        ...options,
      });

      return {
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy || undefined,
        altitude: location.coords.altitude || undefined,
        altitudeAccuracy: location.coords.altitudeAccuracy || undefined,
        heading: location.coords.heading || undefined,
        speed: location.coords.speed || undefined,
        timestamp: location.timestamp,
      };
    } catch (error) {
      console.error('Error getting current location:', error);
      return null;
    }
  },

  async checkPermission(): Promise<boolean> {
    try {
      const { status } = await Location.getForegroundPermissionsAsync();
      return status === 'granted';
    } catch (error) {
      console.error('Error checking location permission:', error);
      return false;
    }
  },

  async watchPosition(
    callback: (location: LocationData) => void,
    options?: Location.LocationOptions,
  ): Promise<Location.LocationSubscription | null> {
    try {
      const hasPermission = await this.checkPermission();
      if (!hasPermission) {
        return null;
      }

      return await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 10000, // Update every 10 seconds
          distanceInterval: 50, // Update every 50 meters
          ...options,
        },
        (location) => {
          callback({
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
            accuracy: location.coords.accuracy || undefined,
            altitude: location.coords.altitude || undefined,
            altitudeAccuracy: location.coords.altitudeAccuracy || undefined,
            heading: location.coords.heading || undefined,
            speed: location.coords.speed || undefined,
            timestamp: location.timestamp,
          });
        },
      );
    } catch (error) {
      console.error('Error watching position:', error);
      return null;
    }
  },

  async reverseGeocode(latitude: number, longitude: number): Promise<GeocodeResult | null> {
    try {
      const results = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });

      if (results.length > 0) {
        const result = results[0];
        return {
          city: result.city || undefined,
          country: result.country || undefined,
          district: result.district || undefined,
          isoCountryCode: result.isoCountryCode || undefined,
          name: result.name || undefined,
          postalCode: result.postalCode || undefined,
          region: result.region || undefined,
          street: result.street || undefined,
          streetNumber: result.streetNumber || undefined,
          subregion: result.subregion || undefined,
          timezone: result.timezone || undefined,
        };
      }

      return null;
    } catch (error) {
      console.error('Error reverse geocoding:', error);
      return null;
    }
  },

  async geocode(address: string): Promise<LocationData | null> {
    try {
      const results = await Location.geocodeAsync(address);

      if (results.length > 0) {
        const result = results[0];
        return {
          latitude: result.latitude,
          longitude: result.longitude,
          timestamp: Date.now(),
        };
      }

      return null;
    } catch (error) {
      console.error('Error geocoding address:', error);
      return null;
    }
  },

  calculateDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Radius of the Earth in kilometers
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) *
        Math.cos(this.toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    return distance;
  },

  toRad(value: number): number {
    return (value * Math.PI) / 180;
  },

  formatDistance(distanceKm: number): string {
    if (distanceKm < 1) {
      return `${Math.round(distanceKm * 1000)}m`;
    } else if (distanceKm < 10) {
      return `${distanceKm.toFixed(1)}km`;
    } else {
      return `${Math.round(distanceKm)}km`;
    }
  },

  async updateUserLocation(location: LocationData): Promise<void> {
    try {
      await apiClient.request({
        method: 'PUT',
        url: '/user/location',
        data: {
          latitude: location.latitude,
          longitude: location.longitude,
          accuracy: location.accuracy,
        },
      });
    } catch (error) {
      console.error('Error updating user location:', error);
      throw error;
    }
  },

  async getNearbyUsers(latitude: number, longitude: number, radiusKm: number = 50): Promise<any[]> {
    try {
      const response = await apiClient.request({
        method: 'GET',
        url: '/users/nearby',
        params: {
          latitude,
          longitude,
          radius: radiusKm,
        },
      });

      return response.data;
    } catch (error) {
      console.error('Error getting nearby users:', error);
      throw error;
    }
  },

  // Background location tracking for Pepper+ users
  async startBackgroundLocationTracking(): Promise<Location.LocationTaskOptions | null> {
    try {
      const hasPermission = await this.requestBackgroundPermission();
      if (!hasPermission) {
        return null;
      }

      // Define the background location task
      const taskOptions: Location.LocationTaskOptions = {
        accuracy: Location.Accuracy.Balanced,
        timeInterval: 300000, // Update every 5 minutes
        distanceInterval: 500, // Update every 500 meters
        deferredUpdatesInterval: 300000, // Batch updates every 5 minutes
        deferredUpdatesDistance: 500,
        showsBackgroundLocationIndicator: true,
        foregroundService: {
          notificationTitle: 'Pepper Location',
          notificationBody: 'Pepper is using your location to show nearby matches',
          notificationColor: '#FF6B6B',
        },
      };

      return taskOptions;
    } catch (error) {
      console.error('Error starting background location tracking:', error);
      return null;
    }
  },
};
