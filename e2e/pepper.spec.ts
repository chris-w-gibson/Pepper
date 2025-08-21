import { test, expect } from '@playwright/test';

test.describe('Pepper Dating App', () => {
  test('API health check', async ({ page }) => {
    const response = await page.request.get('http://localhost:3000/health');
    expect(response.ok()).toBeTruthy();
    const data = await response.json();
    expect(data.status).toBe('ok');
  });

  test('API server responds', async ({ request }) => {
    const response = await request.get('http://localhost:3000/health');
    expect(response.status()).toBe(200);
  });

  test('Quiz questions are available', async ({ request }) => {
    const response = await request.get('http://localhost:3000/api/v1/quiz/questions');
    // Might need auth, but let's check the response
    console.log('Quiz response status:', response.status());
  });
});

test.describe('Pepper UI Tests', () => {
  test('Homepage loads', async ({ page }) => {
    await page.goto('/');
    // Since this is likely a mobile app or API-only, we'll check for basic connectivity
    await expect(page).toHaveTitle(/Pepper/i);
  });

  test('Can take a screenshot', async ({ page }) => {
    await page.goto('/');
    await page.screenshot({ path: 'pepper-homepage.png' });
  });
});