import { test, expect } from '@playwright/test';
import { PepperTestHelpers } from '../utils/test-helpers';

test.describe('Pepper Economy System', () => {
  let helpers: PepperTestHelpers;
  
  test.beforeEach(async ({ page }) => {
    helpers = new PepperTestHelpers(page);
    await helpers.loginAsExistingUser('test@pepper.com');
  });

  test('should display daily tasks and track progress @pepper', async ({ page }) => {
    await page.goto('/tasks');
    
    // Should show 3 daily tasks
    await expect(page.locator('[data-testid="daily-task"]')).toHaveCount(3);
    
    // Should show task progress (0/15 to start)
    await expect(page.locator('[data-testid="task-progress"]')).toContainText('0/15');
    
    // Complete first task
    await helpers.completeTask('view-profiles', 3); // View 3 profiles
    
    // Should update progress
    await expect(page.locator('[data-testid="task-progress"]')).toContainText('1/15');
    
    // Task should be marked complete
    await expect(page.locator('[data-testid="task-view-profiles"]')).toHaveClass(/completed/);
  });

  test('should earn pepper after completing 15 tasks @pepper', async ({ page }) => {
    // Mock user with 14 completed tasks
    await helpers.setUserTaskProgress(14);
    
    await page.goto('/tasks');
    
    // Complete final task
    await helpers.completeTask('send-message', 1);
    
    // Should show pepper earned animation
    await expect(page.locator('[data-testid="pepper-earned-modal"]')).toBeVisible();
    await expect(page.locator('[data-testid="pepper-earned-amount"]')).toContainText('1');
    
    // Close modal
    await page.locator('[data-testid="pepper-earned-close"]').click();
    
    // Should reset task progress
    await expect(page.locator('[data-testid="task-progress"]')).toContainText('0/15');
    
    // Should update pepper balance
    const newBalance = await helpers.getPepperBalance();
    expect(newBalance).toBeGreaterThan(0);
  });

  test('should spend pepper on Spice Up messages @pepper', async ({ page }) => {
    // Ensure user has peppers
    await helpers.setPepperBalance(5);
    
    // Go to a match conversation
    await page.goto('/chat/match-123');
    
    // Click Spice Up button
    await page.locator('[data-testid="spice-up-button"]').click();
    
    // Should show confirmation modal
    await expect(page.locator('[data-testid="spice-up-modal"]')).toBeVisible();
    await expect(page.locator('[data-testid="pepper-cost"]')).toContainText('1 pepper');
    
    // Confirm spending
    await page.locator('[data-testid="confirm-spice-up"]').click();
    
    // Should deduct pepper from balance
    const newBalance = await helpers.getPepperBalance();
    expect(newBalance).toBe(4);
    
    // Should enable special message features
    await expect(page.locator('[data-testid="spice-up-active"]')).toBeVisible();
    
    // Should start 72-hour refund timer
    await expect(page.locator('[data-testid="refund-timer"]')).toBeVisible();
  });

  test('should refund pepper if no response within 72 hours @pepper', async ({ page }) => {
    // Mock scenario: user sent Spice Up message 73 hours ago with no response
    await helpers.mockSpiceUpWithNoResponse({
      matchId: 'match-456',
      sentAt: new Date(Date.now() - 73 * 60 * 60 * 1000), // 73 hours ago
      pepperSpent: 1
    });
    
    const initialBalance = await helpers.getPepperBalance();
    
    // Trigger refund check (normally done by background job)
    await helpers.triggerRefundCheck();
    
    // Should refund pepper
    const newBalance = await helpers.getPepperBalance();
    expect(newBalance).toBe(initialBalance + 1);
    
    // Should show refund notification
    await page.goto('/notifications');
    await expect(page.locator('[data-testid="refund-notification"]')).toBeVisible();
    await expect(page.locator('[data-testid="refund-notification"]')).toContainText('1 pepper refunded');
  });

  test('should not refund pepper if match responds @pepper', async ({ page }) => {
    // Mock scenario: user sent Spice Up message and match responded
    await helpers.mockSpiceUpWithResponse({
      matchId: 'match-789',
      sentAt: new Date(Date.now() - 24 * 60 * 60 * 1000), // 24 hours ago
      respondedAt: new Date(Date.now() - 12 * 60 * 60 * 1000), // 12 hours ago
      pepperSpent: 1
    });
    
    const initialBalance = await helpers.getPepperBalance();
    
    // Trigger refund check
    await helpers.triggerRefundCheck();
    
    // Should not refund pepper
    const newBalance = await helpers.getPepperBalance();
    expect(newBalance).toBe(initialBalance);
    
    // Should not show refund notification
    await page.goto('/notifications');
    await expect(page.locator('[data-testid="refund-notification"]')).not.toBeVisible();
  });

  test('should handle insufficient pepper balance gracefully @pepper', async ({ page }) => {
    // Set user to have no peppers
    await helpers.setPepperBalance(0);
    
    await page.goto('/chat/match-999');
    
    // Spice Up button should be disabled
    await expect(page.locator('[data-testid="spice-up-button"]')).toBeDisabled();
    
    // Should show tooltip explaining need for peppers
    await page.locator('[data-testid="spice-up-button"]').hover();
    await expect(page.locator('[data-testid="insufficient-peppers-tooltip"]')).toBeVisible();
    
    // Should link to task page
    await page.locator('[data-testid="earn-peppers-link"]').click();
    await expect(page).toHaveURL('/tasks');
  });

  test('should track pepper transaction history @pepper', async ({ page }) => {
    await page.goto('/profile/pepper-history');
    
    // Should show transaction history
    await expect(page.locator('[data-testid="pepper-transaction"]')).toHaveCount.toBeGreaterThanOrEqual(1);
    
    // Check transaction details
    const firstTransaction = page.locator('[data-testid="pepper-transaction"]').first();
    await expect(firstTransaction.locator('[data-testid="transaction-type"]')).toBeVisible();
    await expect(firstTransaction.locator('[data-testid="transaction-amount"]')).toBeVisible();
    await expect(firstTransaction.locator('[data-testid="transaction-date"]')).toBeVisible();
    
    // Should show different transaction types
    const transactionTypes = ['Earned from tasks', 'Spent on Spice Up', 'Refund received'];
    for (const type of transactionTypes) {
      await expect(page.locator(`[data-testid="transaction-type"]:has-text("${type}")`)).toBeVisible();
    }
  });

  test('should handle daily task reset at midnight @pepper', async ({ page }) => {
    // Mock time to be 11:59 PM
    await helpers.mockCurrentTime(new Date('2024-01-15T23:59:00'));
    
    await page.goto('/tasks');
    
    // Complete some tasks
    await helpers.completeTask('view-profiles', 3);
    await helpers.completeTask('send-like', 2);
    
    await expect(page.locator('[data-testid="completed-tasks"]')).toHaveCount(2);
    
    // Advance time to next day (12:01 AM)
    await helpers.mockCurrentTime(new Date('2024-01-16T00:01:00'));
    
    // Refresh page to trigger daily reset
    await page.reload();
    
    // Should show new daily tasks
    await expect(page.locator('[data-testid="completed-tasks"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="daily-task"]')).toHaveCount(3);
    
    // Should maintain overall task progress toward pepper
    await expect(page.locator('[data-testid="task-progress"]')).toContainText('2/15');
  });

  test('should show pepper earning tips for new users @pepper', async ({ page }) => {
    // Mock new user with no completed tasks
    await helpers.setUserTaskProgress(0);
    
    await page.goto('/tasks');
    
    // Should show onboarding tips
    await expect(page.locator('[data-testid="pepper-tips"]')).toBeVisible();
    await expect(page.locator('[data-testid="pepper-tips"]')).toContainText('Complete 15 tasks to earn your first pepper');
    
    // Should show task explanations
    const taskTips = page.locator('[data-testid="task-tip"]');
    await expect(taskTips).toHaveCount(3);
    
    // Dismiss tips
    await page.locator('[data-testid="dismiss-tips"]').click();
    await expect(page.locator('[data-testid="pepper-tips"]')).not.toBeVisible();
  });
});

test.describe('Pepper Economy Edge Cases', () => {
  let helpers: PepperTestHelpers;
  
  test.beforeEach(async ({ page }) => {
    helpers = new PepperTestHelpers(page);
    await helpers.loginAsExistingUser('power-user@pepper.com');
  });

  test('should handle concurrent pepper spending @pepper', async ({ page }) => {
    // Set user to have exactly 1 pepper
    await helpers.setPepperBalance(1);
    
    // Open two chat windows (simulate tabs)
    const page2 = await page.context().newPage();
    await page2.goto('/chat/match-001');
    await page.goto('/chat/match-002');
    
    // Try to spend pepper in both chats simultaneously
    const spendPromise1 = page.locator('[data-testid="spice-up-button"]').click();
    const spendPromise2 = page2.locator('[data-testid="spice-up-button"]').click();
    
    await Promise.all([spendPromise1, spendPromise2]);
    
    // Only one should succeed
    const balanceAfter = await helpers.getPepperBalance();
    expect(balanceAfter).toBe(0); // Should have spent exactly 1 pepper
    
    // One page should show success, other should show insufficient balance
    const successCount = await page.locator('[data-testid="spice-up-active"]').count() +
                        await page2.locator('[data-testid="spice-up-active"]').count();
    expect(successCount).toBe(1);
    
    await page2.close();
  });

  test('should handle pepper refund edge cases @pepper', async ({ page }) => {
    // Case 1: Match responds exactly at 72 hour mark
    await helpers.mockSpiceUpScenario({
      matchId: 'edge-case-1',
      sentAt: new Date(Date.now() - 72 * 60 * 60 * 1000), // Exactly 72 hours
      respondedAt: new Date(Date.now() - 1000), // Just responded
      pepperSpent: 1
    });
    
    // Should not refund (response came in time)
    await helpers.triggerRefundCheck();
    const balance1 = await helpers.getPepperBalance();
    
    // Case 2: User deleted before refund period
    await helpers.mockSpiceUpScenario({
      matchId: 'edge-case-2',
      sentAt: new Date(Date.now() - 48 * 60 * 60 * 1000),
      deletedAt: new Date(Date.now() - 24 * 60 * 60 * 1000),
      pepperSpent: 1
    });
    
    // Should not refund (conversation deleted)
    await helpers.triggerRefundCheck();
    const balance2 = await helpers.getPepperBalance();
    
    expect(balance2).toBe(balance1); // No change in balance
  });

  test('should handle task completion validation @pepper', async ({ page }) => {
    await page.goto('/tasks');
    
    // Try to game the system by rapidly clicking
    const likeButton = page.locator('[data-testid="like-profiles-task"]');
    
    // Click multiple times rapidly
    for (let i = 0; i < 10; i++) {
      await likeButton.click();
    }
    
    // Should only count legitimate task completion
    const progress = await page.locator('[data-testid="like-task-progress"]').textContent();
    expect(progress).not.toContain('10/5'); // Should not exceed task requirement
    
    // Should implement rate limiting
    await expect(page.locator('[data-testid="task-rate-limit"]')).toBeVisible();
  });

  test('should handle pepper balance synchronization @pepper', async ({ page }) => {
    const initialBalance = await helpers.getPepperBalance();
    
    // Simulate balance change from another session/device
    await helpers.updatePepperBalanceExternally(initialBalance + 2);
    
    // Current page should sync balance
    await page.locator('[data-testid="sync-balance"]').click();
    
    const syncedBalance = await helpers.getPepperBalance();
    expect(syncedBalance).toBe(initialBalance + 2);
    
    // Should show sync notification
    await expect(page.locator('[data-testid="balance-synced"]')).toBeVisible();
  });
});