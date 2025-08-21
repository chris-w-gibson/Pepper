import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { TSchema } from '@sinclair/typebox';

export class APITestClient {
  private client: AxiosInstance;
  private ajv: Ajv;
  private authToken?: string;

  constructor(baseURL: string) {
    this.client = axios.create({
      baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Pepper-API-Tests/1.0.0'
      }
    });

    // Setup JSON schema validator
    this.ajv = new Ajv({ strict: false, allErrors: true });
    addFormats(this.ajv);

    // Add request interceptor for auth
    this.client.interceptors.request.use((config) => {
      if (this.authToken) {
        config.headers.Authorization = `Bearer ${this.authToken}`;
      }
      return config;
    });

    // Add response interceptor for logging
    this.client.interceptors.response.use(
      (response) => {
        this.logRequest(response.config, response);
        return response;
      },
      (error) => {
        if (error.response) {
          this.logRequest(error.config, error.response);
        }
        return Promise.reject(error);
      }
    );
  }

  // Authentication methods
  setAuthToken(token: string) {
    this.authToken = token;
  }

  clearAuthToken() {
    this.authToken = undefined;
  }

  // HTTP methods
  async get(url: string, config?: AxiosRequestConfig): Promise<AxiosResponse> {
    try {
      return await this.client.get(url, config);
    } catch (error: any) {
      if (config?.validateStatus && config.validateStatus(error.response?.status)) {
        return error.response;
      }
      throw error;
    }
  }

  async post(url: string, data?: any, config?: AxiosRequestConfig): Promise<AxiosResponse> {
    try {
      return await this.client.post(url, data, config);
    } catch (error: any) {
      if (config?.validateStatus && config.validateStatus(error.response?.status)) {
        return error.response;
      }
      throw error;
    }
  }

  async put(url: string, data?: any, config?: AxiosRequestConfig): Promise<AxiosResponse> {
    try {
      return await this.client.put(url, data, config);
    } catch (error: any) {
      if (config?.validateStatus && config.validateStatus(error.response?.status)) {
        return error.response;
      }
      throw error;
    }
  }

  async patch(url: string, data?: any, config?: AxiosRequestConfig): Promise<AxiosResponse> {
    try {
      return await this.client.patch(url, data, config);
    } catch (error: any) {
      if (config?.validateStatus && config.validateStatus(error.response?.status)) {
        return error.response;
      }
      throw error;
    }
  }

  async delete(url: string, config?: AxiosRequestConfig): Promise<AxiosResponse> {
    try {
      return await this.client.delete(url, config);
    } catch (error: any) {
      if (config?.validateStatus && config.validateStatus(error.response?.status)) {
        return error.response;
      }
      throw error;
    }
  }

  // Schema validation
  validateSchema(schema: TSchema, data: any): boolean {
    const validate = this.ajv.compile(schema);
    const valid = validate(data);
    
    if (!valid) {
      const errors = validate.errors || [];
      throw new Error(`Schema validation failed: ${JSON.stringify(errors, null, 2)}`);
    }
    
    return true;
  }

  // Test helpers
  async authenticateAsTestUser(phoneNumber?: string): Promise<{
    accessToken: string;
    refreshToken: string;
    user: any;
  }> {
    const testPhone = phoneNumber || '+15551234567';
    
    // Send OTP
    await this.post('/api/auth/send-otp', {
      phoneNumber: testPhone,
      type: 'sms'
    });
    
    // Verify with test OTP
    const authResponse = await this.post('/api/auth/verify-otp', {
      phoneNumber: testPhone,
      code: '123456' // Test OTP
    });
    
    // Set auth token for subsequent requests
    this.setAuthToken(authResponse.data.accessToken);
    
    return authResponse.data;
  }

  async createTestMatch(user1Id: string, user2Id: string): Promise<any> {
    return this.post('/api/admin/create-match', {
      user1Id,
      user2Id
    });
  }

  async setPepperBalance(userId: string, balance: number): Promise<any> {
    return this.post('/api/admin/set-pepper-balance', {
      userId,
      balance
    });
  }

  async triggerTaskCompletion(userId: string, taskType: string, count: number = 1): Promise<any> {
    return this.post('/api/admin/complete-task', {
      userId,
      taskType,
      count
    });
  }

  // Utility methods
  private logRequest(config: any, response: AxiosResponse) {
    if (process.env.NODE_ENV === 'test' && process.env.LOG_API_REQUESTS) {
      console.log(`${config.method?.toUpperCase()} ${config.url} -> ${response.status}`);
      
      if (response.status >= 400) {
        console.log('Error response:', response.data);
      }
    }
  }

  // Performance testing helpers
  async measureResponseTime(request: () => Promise<AxiosResponse>): Promise<{
    response: AxiosResponse;
    duration: number;
  }> {
    const startTime = Date.now();
    const response = await request();
    const duration = Date.now() - startTime;
    
    return { response, duration };
  }

  async loadTest(request: () => Promise<AxiosResponse>, options: {
    concurrent: number;
    duration: number;
  }): Promise<{
    totalRequests: number;
    successfulRequests: number;
    failedRequests: number;
    averageResponseTime: number;
    errors: any[];
  }> {
    const startTime = Date.now();
    const endTime = startTime + options.duration;
    const results: Array<{ success: boolean; duration: number; error?: any }> = [];
    const workers: Promise<void>[] = [];

    // Create concurrent workers
    for (let i = 0; i < options.concurrent; i++) {
      const worker = async () => {
        while (Date.now() < endTime) {
          try {
            const { duration } = await this.measureResponseTime(request);
            results.push({ success: true, duration });
          } catch (error) {
            results.push({ success: false, duration: 0, error });
          }
        }
      };
      
      workers.push(worker());
    }

    // Wait for all workers to complete
    await Promise.all(workers);

    // Calculate statistics
    const successful = results.filter(r => r.success);
    const failed = results.filter(r => !r.success);
    const averageResponseTime = successful.length > 0 
      ? successful.reduce((sum, r) => sum + r.duration, 0) / successful.length
      : 0;

    return {
      totalRequests: results.length,
      successfulRequests: successful.length,
      failedRequests: failed.length,
      averageResponseTime,
      errors: failed.map(r => r.error)
    };
  }

  // Mock data helpers
  generateTestUser(overrides: Partial<any> = {}): any {
    return {
      firstName: 'Test',
      age: 25,
      bio: 'Test user for API testing',
      pronouns: 'they/them',
      interests: ['hiking', 'coffee', 'reading'],
      ...overrides
    };
  }

  generateTestMessage(overrides: Partial<any> = {}): any {
    return {
      content: 'Test message content',
      type: 'text',
      timestamp: new Date().toISOString(),
      ...overrides
    };
  }

  // Cleanup helpers
  async cleanup() {
    // Clear auth token
    this.clearAuthToken();
    
    // Any other cleanup needed
  }
}