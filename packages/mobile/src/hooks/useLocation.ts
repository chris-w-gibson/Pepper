import { useState, useEffect, useRef } from 'react';
import * as Location from 'expo-location';
import { locationService, LocationData, GeocodeResult } from '@/services/location';
import { useAuth } from '@/contexts/AuthContext';

interface UseLocationOptions {
  enableHighAccuracy?: boolean;
  updateInterval?: number;
  autoUpdate?: boolean;
}

export function useLocation(options: UseLocationOptions = {}) {
  const { user } = useAuth();
  const [location, setLocation] = useState<LocationData | null>(null);
  const [address, setAddress] = useState<GeocodeResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const locationSubscription = useRef<Location.LocationSubscription | null>(null);

  useEffect(() => {
    checkPermission();

    return () => {
      // Cleanup subscription on unmount
      if (locationSubscription.current) {
        locationSubscription.current.remove();
      }
    };
  }, []);

  useEffect(() => {
    if (options.autoUpdate && hasPermission && user) {
      startWatching();
    }

    return () => {
      stopWatching();
    };
  }, [options.autoUpdate, hasPermission, user]);

  async function checkPermission() {
    const granted = await locationService.checkPermission();
    setHasPermission(granted);
  }

  async function requestPermission(): Promise<boolean> {
    setLoading(true);
    setError(null);

    try {
      const granted = await locationService.requestPermission();
      setHasPermission(granted);

      if (!granted) {
        setError('Location permission denied');
      }

      return granted;
    } catch (err) {
      setError('Failed to request location permission');
      return false;
    } finally {
      setLoading(false);
    }
  }

  async function getCurrentLocation(): Promise<LocationData | null> {
    setLoading(true);
    setError(null);

    try {
      const locationData = await locationService.getCurrentLocation({
        accuracy: options.enableHighAccuracy ? Location.Accuracy.High : Location.Accuracy.Balanced,
      });

      if (locationData) {
        setLocation(locationData);

        // Update user location on backend
        if (user) {
          locationService.updateUserLocation(locationData).catch(console.error);
        }

        // Get address if location is available
        const geocodeResult = await locationService.reverseGeocode(
          locationData.latitude,
          locationData.longitude,
        );

        if (geocodeResult) {
          setAddress(geocodeResult);
        }
      } else {
        setError('Failed to get location');
      }

      return locationData;
    } catch (err) {
      setError('Error getting location');
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function startWatching() {
    if (locationSubscription.current) {
      return; // Already watching
    }

    const subscription = await locationService.watchPosition(
      (locationData) => {
        setLocation(locationData);

        // Update user location on backend
        if (user) {
          locationService.updateUserLocation(locationData).catch(console.error);
        }

        // Get address
        locationService
          .reverseGeocode(locationData.latitude, locationData.longitude)
          .then((geocodeResult) => {
            if (geocodeResult) {
              setAddress(geocodeResult);
            }
          })
          .catch(console.error);
      },
      {
        accuracy: options.enableHighAccuracy ? Location.Accuracy.High : Location.Accuracy.Balanced,
        timeInterval: options.updateInterval || 10000,
      },
    );

    locationSubscription.current = subscription;
  }

  function stopWatching() {
    if (locationSubscription.current) {
      locationSubscription.current.remove();
      locationSubscription.current = null;
    }
  }

  function calculateDistanceFrom(lat: number, lon: number): number | null {
    if (!location) return null;

    return locationService.calculateDistance(location.latitude, location.longitude, lat, lon);
  }

  function formatDistance(distanceKm: number): string {
    return locationService.formatDistance(distanceKm);
  }

  return {
    location,
    address,
    loading,
    error,
    hasPermission,
    requestPermission,
    getCurrentLocation,
    startWatching,
    stopWatching,
    calculateDistanceFrom,
    formatDistance,
  };
}
