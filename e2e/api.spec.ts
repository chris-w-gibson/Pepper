import { test, expect } from '@playwright/test';

test.describe('Pepper API Integration Tests', () => {
  const API_BASE = 'http://localhost:3000';

  test('Health endpoint returns OK', async ({ request }) => {
    const response = await request.get(`${API_BASE}/health`);
    expect(response.ok()).toBeTruthy();
    
    const body = await response.json();
    expect(body).toHaveProperty('status', 'ok');
    expect(body).toHaveProperty('timestamp');
  });

  test('API returns proper error for unauthenticated requests', async ({ request }) => {
    const response = await request.get(`${API_BASE}/api/v1/profile`);
    expect(response.status()).toBe(401);
  });

  test('Quiz questions endpoint exists', async ({ request }) => {
    const response = await request.get(`${API_BASE}/api/v1/quiz/questions`);
    // Should return 401 without auth, but that's expected
    expect([401, 200]).toContain(response.status());
  });

  test('Auth endpoints exist', async ({ request }) => {
    const endpoints = [
      '/api/v1/auth/register',
      '/api/v1/auth/login',
      '/api/v1/auth/refresh'
    ];

    for (const endpoint of endpoints) {
      const response = await request.post(`${API_BASE}${endpoint}`, {
        data: {}
      });
      // Should return 400 for bad request or 401 for unauthorized
      expect([400, 401, 422]).toContain(response.status());
    }
  });
});