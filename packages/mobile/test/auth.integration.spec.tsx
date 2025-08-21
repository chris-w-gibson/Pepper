import React from 'react';
import { renderHook, act } from '@testing-library/react-native';
import { useAuth, AuthProvider } from '@/contexts/AuthContext';
import { apiClient } from '@/services/api';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

jest.mock('expo-secure-store');
jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(),
  getItem: jest.fn(),
  removeItem: jest.fn(),
}));

describe('Auth Integration', () => {
  const mockTokens = {
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
  };

  const mockUser = {
    id: 'user-123',
    username: 'testuser',
    email: 'test@example.com',
    isPepperPlus: false,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('login flow stores tokens and updates user state', async () => {
    const loginSpy = jest.spyOn(apiClient, 'request').mockResolvedValue({
      data: {
        user: mockUser,
        tokens: mockTokens,
      },
    });

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });

    await act(async () => {
      await result.current.login({ phone: '+1234567890', otp: '123456' });
    });

    expect(loginSpy).toHaveBeenCalledWith({
      method: 'POST',
      url: '/auth/verify-otp',
      data: { phone: '+1234567890', otp: '123456' },
    });

    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('accessToken', mockTokens.accessToken);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('refreshToken', mockTokens.refreshToken);
    expect(result.current.user).toEqual(mockUser);
    expect(result.current.isAuthenticated).toBe(true);
  });

  test('logout clears tokens and user state', async () => {
    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });

    // Set initial authenticated state
    act(() => {
      result.current.user = mockUser;
      result.current.isAuthenticated = true;
    });

    await act(async () => {
      await result.current.logout();
    });

    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('accessToken');
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith('refreshToken');
    expect(AsyncStorage.removeItem).toHaveBeenCalledWith('user');
    expect(result.current.user).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
  });

  test('token refresh updates tokens', async () => {
    (SecureStore.getItemAsync as jest.Mock).mockResolvedValue(mockTokens.refreshToken);

    const refreshSpy = jest.spyOn(apiClient, 'request').mockResolvedValue({
      data: {
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
      },
    });

    const { result } = renderHook(() => useAuth(), {
      wrapper: ({ children }) => <AuthProvider>{children}</AuthProvider>,
    });

    await act(async () => {
      await result.current.refreshToken();
    });

    expect(refreshSpy).toHaveBeenCalledWith({
      method: 'POST',
      url: '/auth/refresh',
      data: { refreshToken: mockTokens.refreshToken },
    });

    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('accessToken', 'new-access-token');
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith('refreshToken', 'new-refresh-token');
  });
});
