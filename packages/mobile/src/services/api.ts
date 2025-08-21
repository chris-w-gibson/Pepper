import axios, { AxiosInstance, AxiosError } from 'axios';
import * as SecureStore from 'expo-secure-store';
import { API_BASE_URL } from '@/constants';
import type { AuthTokens } from '@/types';

class ApiClient {
  private client: AxiosInstance;
  private refreshPromise: Promise<string> | null = null;

  constructor() {
    this.client = axios.create({
      baseURL: API_BASE_URL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors() {
    // Request interceptor to add auth token
    this.client.interceptors.request.use(
      async (config) => {
        const token = await SecureStore.getItemAsync('accessToken');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => Promise.reject(error),
    );

    // Response interceptor to handle token refresh
    this.client.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        const originalRequest = error.config as any;

        if (error.response?.status === 401 && !originalRequest._retry) {
          originalRequest._retry = true;

          try {
            const newToken = await this.refreshAccessToken();
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
            return this.client(originalRequest);
          } catch (refreshError) {
            // Refresh failed, redirect to login
            await this.clearTokens();
            throw refreshError;
          }
        }

        return Promise.reject(error);
      },
    );
  }

  private async refreshAccessToken(): Promise<string> {
    if (this.refreshPromise) {
      return this.refreshPromise;
    }

    this.refreshPromise = (async () => {
      try {
        const refreshToken = await SecureStore.getItemAsync('refreshToken');
        if (!refreshToken) {
          throw new Error('No refresh token available');
        }

        const response = await axios.post<AuthTokens>(`${API_BASE_URL}/auth/refresh`, {
          refreshToken,
        });

        const { accessToken, refreshToken: newRefreshToken } = response.data;

        await SecureStore.setItemAsync('accessToken', accessToken);
        await SecureStore.setItemAsync('refreshToken', newRefreshToken);

        return accessToken;
      } finally {
        this.refreshPromise = null;
      }
    })();

    return this.refreshPromise;
  }

  private async clearTokens() {
    await SecureStore.deleteItemAsync('accessToken');
    await SecureStore.deleteItemAsync('refreshToken');
  }

  // Auth endpoints
  async sendOtp(recipient: string, channel: 'phone' | 'email') {
    return this.client.post('/auth/otp/send', { recipient, channel });
  }

  async verifyOtp(sessionId: string, code: string) {
    const response = await this.client.post<AuthTokens & { user: any }>('/auth/otp/verify', {
      sessionId,
      code,
    });

    // Store tokens
    await SecureStore.setItemAsync('accessToken', response.data.accessToken);
    await SecureStore.setItemAsync('refreshToken', response.data.refreshToken);

    return response.data;
  }

  async logout() {
    await this.client.post('/auth/logout');
    await this.clearTokens();
  }

  // Profile endpoints
  async getProfile() {
    return this.client.get('/profile');
  }

  async updateProfile(data: any) {
    return this.client.put('/profile', data);
  }

  async uploadPhoto(photoUri: string) {
    const formData = new FormData();
    formData.append('photo', {
      uri: photoUri,
      type: 'image/jpeg',
      name: 'photo.jpg',
    } as any);

    return this.client.post('/photos/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  }

  // Discovery endpoints
  async getDiscoveryFeed(params?: any) {
    return this.client.get('/discovery', { params });
  }

  async followUser(userId: string) {
    return this.client.post(`/social/follow/${userId}`);
  }

  async unfollowUser(userId: string) {
    return this.client.delete(`/social/follow/${userId}`);
  }

  // Messaging endpoints
  async getMatches() {
    return this.client.get('/social/matches');
  }

  async getMessages(conversationId: string, params?: any) {
    return this.client.get(`/messages/${conversationId}`, { params });
  }

  async sendMessage(conversationId: string, content: string) {
    return this.client.post(`/messages/${conversationId}`, { content });
  }

  async sendVoiceMessage(conversationId: string, audioUri: string, duration: number) {
    const formData = new FormData();
    formData.append('audio', {
      uri: audioUri,
      type: 'audio/m4a',
      name: 'voice.m4a',
    } as any);
    formData.append('duration', duration.toString());
    formData.append('type', 'voice');

    return this.client.post(`/messages/${conversationId}/voice`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  }

  async sendImageMessage(conversationId: string, imageUri: string) {
    const formData = new FormData();
    formData.append('image', {
      uri: imageUri,
      type: 'image/jpeg',
      name: 'photo.jpg',
    } as any);
    formData.append('type', 'image');

    return this.client.post(`/messages/${conversationId}/image`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  }

  async sendSpiceMessage(userId: string, content: string) {
    return this.client.post('/pepper/spice', { userId, content });
  }

  // Pepper endpoints
  async getDailyTasks() {
    return this.client.get('/tasks/daily');
  }

  async completeTask(taskType: string) {
    return this.client.post('/tasks/complete', { taskType });
  }

  async getPepperBalance() {
    return this.client.get('/pepper/balance');
  }

  async getPepperTransactions() {
    return this.client.get('/pepper/transactions');
  }

  // Block/Report endpoints
  async blockUser(userId: string) {
    return this.client.post(`/users/${userId}/block`);
  }

  async unblockUser(userId: string) {
    return this.client.delete(`/users/${userId}/block`);
  }

  async reportUser(userId: string, reason: string, details?: string) {
    return this.client.post(`/users/${userId}/report`, { reason, details });
  }

  async getBlockedUsers() {
    return this.client.get('/users/blocked');
  }

  // Generic request method
  async request(config: any) {
    return this.client.request(config);
  }
}

export const apiClient = new ApiClient();
