import { renderHook, act, waitFor } from '@testing-library/react-native';
import { useLocation } from './useLocation';
import { locationService } from '@/services/location';

jest.mock('@/services/location');
jest.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'test-user' } }),
}));

describe('useLocation', () => {
  const mockLocation = {
    latitude: 37.7749,
    longitude: -122.4194,
    accuracy: 10,
    timestamp: Date.now(),
  };

  const mockAddress = {
    city: 'San Francisco',
    country: 'United States',
    region: 'California',
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('checks permission on mount', async () => {
    (locationService.checkPermission as jest.Mock).mockResolvedValue(true);

    const { result } = renderHook(() => useLocation());

    await waitFor(() => {
      expect(locationService.checkPermission).toHaveBeenCalled();
      expect(result.current.hasPermission).toBe(true);
    });
  });

  test('requests permission and updates state', async () => {
    (locationService.checkPermission as jest.Mock).mockResolvedValue(false);
    (locationService.requestPermission as jest.Mock).mockResolvedValue(true);

    const { result } = renderHook(() => useLocation());

    await act(async () => {
      const granted = await result.current.requestPermission();
      expect(granted).toBe(true);
    });

    expect(result.current.hasPermission).toBe(true);
    expect(result.current.error).toBeNull();
  });

  test('handles permission denial', async () => {
    (locationService.requestPermission as jest.Mock).mockResolvedValue(false);

    const { result } = renderHook(() => useLocation());

    await act(async () => {
      const granted = await result.current.requestPermission();
      expect(granted).toBe(false);
    });

    expect(result.current.hasPermission).toBe(false);
    expect(result.current.error).toBe('Location permission denied');
  });

  test('gets current location successfully', async () => {
    (locationService.getCurrentLocation as jest.Mock).mockResolvedValue(mockLocation);
    (locationService.reverseGeocode as jest.Mock).mockResolvedValue(mockAddress);

    const { result } = renderHook(() => useLocation());

    await act(async () => {
      const location = await result.current.getCurrentLocation();
      expect(location).toEqual(mockLocation);
    });

    expect(result.current.location).toEqual(mockLocation);
    expect(result.current.address).toEqual(mockAddress);
    expect(locationService.updateUserLocation).toHaveBeenCalledWith(mockLocation);
  });

  test('calculates distance from location', () => {
    (locationService.calculateDistance as jest.Mock).mockReturnValue(5.2);

    const { result } = renderHook(() => useLocation());

    act(() => {
      result.current.location = mockLocation;
    });

    const distance = result.current.calculateDistanceFrom(37.7849, -122.4094);
    expect(distance).toBe(5.2);
    expect(locationService.calculateDistance).toHaveBeenCalledWith(
      mockLocation.latitude,
      mockLocation.longitude,
      37.7849,
      -122.4094,
    );
  });

  test('formats distance correctly', () => {
    (locationService.formatDistance as jest.Mock).mockReturnValue('5.2km');

    const { result } = renderHook(() => useLocation());

    const formatted = result.current.formatDistance(5.2);
    expect(formatted).toBe('5.2km');
  });
});
