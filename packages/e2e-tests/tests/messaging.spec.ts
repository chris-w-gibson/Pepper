import { test, expect } from '@playwright/test';
import { PepperTestHelpers } from '../utils/test-helpers';

test.describe('Real-time Messaging System', () => {
  let helpers: PepperTestHelpers;
  let user1Page: any;
  let user2Page: any;
  
  test.beforeEach(async ({ browser }) => {
    // Create two browser contexts for real-time testing
    const context1 = await browser.newContext();
    const context2 = await browser.newContext();
    
    user1Page = await context1.newPage();
    user2Page = await context2.newPage();
    
    helpers = new PepperTestHelpers(user1Page);
    
    // Login as matched users
    await helpers.loginAsUser(user1Page, 'user1@pepper.com');
    await helpers.loginAsUser(user2Page, 'user2@pepper.com');
    
    // Ensure they are matched
    await helpers.createMatch('user1@pepper.com', 'user2@pepper.com');
  });

  test.afterEach(async () => {
    await user1Page.close();
    await user2Page.close();
  });

  test('should send and receive messages in real-time @messaging', async () => {
    // Navigate both users to the chat
    await user1Page.goto('/chat/match-test-123');
    await user2Page.goto('/chat/match-test-123');
    
    // User 1 sends a message
    await user1Page.locator('[data-testid="message-input"]').fill('Hey there! How\'s your day going?');
    await user1Page.locator('[data-testid="send-button"]').click();
    
    // Message should appear for User 1 immediately
    await expect(user1Page.locator('[data-testid="message"]').last()).toContainText('Hey there! How\'s your day going?');
    await expect(user1Page.locator('[data-testid="message-status"]').last()).toContainText('Sent');
    
    // Message should appear for User 2 in real-time
    await expect(user2Page.locator('[data-testid="message"]').last()).toContainText('Hey there! How\'s your day going?');
    
    // User 2 responds
    await user2Page.locator('[data-testid="message-input"]').fill('Great! Just finished a hike 🥾');
    await user2Page.locator('[data-testid="send-button"]').click();
    
    // Both users should see the response
    await expect(user1Page.locator('[data-testid="message"]').last()).toContainText('Great! Just finished a hike 🥾');
    await expect(user2Page.locator('[data-testid="message"]').last()).toContainText('Great! Just finished a hike 🥾');
  });

  test('should show typing indicators @messaging', async () => {
    await user1Page.goto('/chat/match-test-456');
    await user2Page.goto('/chat/match-test-456');
    
    // User 1 starts typing
    await user1Page.locator('[data-testid="message-input"]').focus();
    await user1Page.locator('[data-testid="message-input"]').type('This is a long message...');
    
    // User 2 should see typing indicator
    await expect(user2Page.locator('[data-testid="typing-indicator"]')).toBeVisible();
    await expect(user2Page.locator('[data-testid="typing-indicator"]')).toContainText('Alex is typing...');
    
    // Stop typing for 3 seconds
    await user1Page.waitForTimeout(3000);
    
    // Typing indicator should disappear
    await expect(user2Page.locator('[data-testid="typing-indicator"]')).not.toBeVisible();
  });

  test('should handle message delivery status @messaging', async () => {
    await user1Page.goto('/chat/match-test-789');
    await user2Page.goto('/chat/match-test-789');
    
    // Send message
    await user1Page.locator('[data-testid="message-input"]').fill('Testing delivery status');
    await user1Page.locator('[data-testid="send-button"]').click();
    
    // Should show "Sent" status
    await expect(user1Page.locator('[data-testid="message-status"]').last()).toContainText('Sent');
    
    // Should show "Delivered" once received by User 2
    await expect(user1Page.locator('[data-testid="message-status"]').last()).toContainText('Delivered');
    
    // User 2 views the message
    await user2Page.locator('[data-testid="message"]').last().scrollIntoViewIfNeeded();
    
    // Should show "Read" status
    await expect(user1Page.locator('[data-testid="message-status"]').last()).toContainText('Read');
  });

  test('should handle Spice Up messages differently @messaging @pepper', async () => {
    // User 1 has peppers
    await helpers.setPepperBalance(user1Page, 3);
    
    await user1Page.goto('/chat/match-spice-123');
    await user2Page.goto('/chat/match-spice-123');
    
    // Send a Spice Up message
    await user1Page.locator('[data-testid="spice-up-button"]').click();
    await user1Page.locator('[data-testid="confirm-spice-up"]').click();
    
    // Should activate Spice Up mode
    await expect(user1Page.locator('[data-testid="spice-up-active"]')).toBeVisible();
    
    // Send enhanced message
    await user1Page.locator('[data-testid="message-input"]').fill('This is a Spice Up message! ✨');
    await user1Page.locator('[data-testid="send-button"]').click();
    
    // Message should have special styling
    await expect(user1Page.locator('[data-testid="message"]').last()).toHaveClass(/spiced-up/);
    await expect(user2Page.locator('[data-testid="message"]').last()).toHaveClass(/spiced-up/);
    
    // Should show pepper icon
    await expect(user1Page.locator('[data-testid="pepper-icon"]').last()).toBeVisible();
    await expect(user2Page.locator('[data-testid="pepper-icon"]').last()).toBeVisible();
    
    // Should show 72-hour timer
    await expect(user1Page.locator('[data-testid="refund-timer"]')).toBeVisible();
    
    // Pepper balance should be reduced
    const newBalance = await helpers.getPepperBalance(user1Page);
    expect(newBalance).toBe(2);
  });

  test('should track conversation streaks @messaging', async () => {
    await user1Page.goto('/chat/match-streak-123');
    await user2Page.goto('/chat/match-streak-123');
    
    // Start new conversation
    await user1Page.locator('[data-testid="message-input"]').fill('Starting our streak!');
    await user1Page.locator('[data-testid="send-button"]').click();
    
    // User 2 responds same day
    await user2Page.locator('[data-testid="message-input"]').fill('Let\'s build this streak!');
    await user2Page.locator('[data-testid="send-button"]').click();
    
    // Should show streak started
    await expect(user1Page.locator('[data-testid="streak-indicator"]')).toContainText('🔥 1 day');
    await expect(user2Page.locator('[data-testid="streak-indicator"]')).toContainText('🔥 1 day');
    
    // Simulate next day - User 1 messages
    await helpers.simulateNextDay();
    await user1Page.locator('[data-testid="message-input"]').fill('Day 2 of our streak!');
    await user1Page.locator('[data-testid="send-button"]').click();
    
    // User 2 responds
    await user2Page.locator('[data-testid="message-input"]').fill('Keeping it going!');
    await user2Page.locator('[data-testid="send-button"]').click();
    
    // Streak should increment
    await expect(user1Page.locator('[data-testid="streak-indicator"]')).toContainText('🔥 2 days');
  });

  test('should handle message reactions @messaging', async () => {
    await user1Page.goto('/chat/match-react-123');
    await user2Page.goto('/chat/match-react-123');
    
    // User 1 sends a message
    await user1Page.locator('[data-testid="message-input"]').fill('Check out this funny meme!');
    await user1Page.locator('[data-testid="send-button"]').click();
    
    // User 2 adds reaction
    await user2Page.locator('[data-testid="message"]').last().hover();
    await user2Page.locator('[data-testid="add-reaction"]').click();
    await user2Page.locator('[data-testid="reaction-😂"]').click();
    
    // Both users should see the reaction
    await expect(user1Page.locator('[data-testid="reaction-count"]').last()).toContainText('😂 1');
    await expect(user2Page.locator('[data-testid="reaction-count"]').last()).toContainText('😂 1');
    
    // User 1 adds different reaction
    await user1Page.locator('[data-testid="message"]').last().hover();
    await user1Page.locator('[data-testid="add-reaction"]').click();
    await user1Page.locator('[data-testid="reaction-❤️"]').click();
    
    // Should show both reactions
    await expect(user1Page.locator('[data-testid="reaction-count"]')).toHaveCount(2);
    await expect(user2Page.locator('[data-testid="reaction-count"]')).toHaveCount(2);
  });

  test('should handle connection interruptions @messaging', async () => {
    await user1Page.goto('/chat/match-offline-123');
    await user2Page.goto('/chat/match-offline-123');
    
    // Simulate User 1 going offline
    await user1Page.context().setOffline(true);
    
    // User 1 tries to send message while offline
    await user1Page.locator('[data-testid="message-input"]').fill('Sending while offline');
    await user1Page.locator('[data-testid="send-button"]').click();
    
    // Should show offline indicator
    await expect(user1Page.locator('[data-testid="offline-indicator"]')).toBeVisible();
    
    // Message should be queued
    await expect(user1Page.locator('[data-testid="message-status"]').last()).toContainText('Queued');
    
    // User 1 comes back online
    await user1Page.context().setOffline(false);
    
    // Message should be sent automatically
    await expect(user1Page.locator('[data-testid="message-status"]').last()).toContainText('Sent');
    
    // User 2 should receive the message
    await expect(user2Page.locator('[data-testid="message"]').last()).toContainText('Sending while offline');
  });

  test('should handle message limits and rate limiting @messaging', async () => {
    await user1Page.goto('/chat/match-limit-123');
    
    // Send messages rapidly
    for (let i = 0; i < 10; i++) {
      await user1Page.locator('[data-testid="message-input"]').fill(`Rapid message ${i}`);
      await user1Page.locator('[data-testid="send-button"]').click();
    }
    
    // Should trigger rate limit
    await expect(user1Page.locator('[data-testid="rate-limit-warning"]')).toBeVisible();
    await expect(user1Page.locator('[data-testid="send-button"]')).toBeDisabled();
    
    // Should show cooldown timer
    await expect(user1Page.locator('[data-testid="cooldown-timer"]')).toBeVisible();
  });

  test('should handle message encryption and privacy @messaging', async () => {
    await user1Page.goto('/chat/match-privacy-123');
    await user2Page.goto('/chat/match-privacy-123');
    
    // Send sensitive message
    const sensitiveMessage = 'My phone number is 555-123-4567';
    await user1Page.locator('[data-testid="message-input"]').fill(sensitiveMessage);
    await user1Page.locator('[data-testid="send-button"]').click();
    
    // Message should be encrypted in storage (check network tab)
    const response = await user1Page.waitForResponse('**/api/chat/send');
    const responseBody = await response.json();
    
    // Should not contain plain text in API response
    expect(JSON.stringify(responseBody)).not.toContain('555-123-4567');
    
    // But should display correctly in UI
    await expect(user1Page.locator('[data-testid="message"]').last()).toContainText(sensitiveMessage);
    await expect(user2Page.locator('[data-testid="message"]').last()).toContainText(sensitiveMessage);
  });
});

test.describe('Messaging Edge Cases', () => {
  let helpers: PepperTestHelpers;
  
  test.beforeEach(async ({ page }) => {
    helpers = new PepperTestHelpers(page);
    await helpers.loginAsExistingUser('test-user@pepper.com');
  });

  test('should handle unmatched users trying to message @messaging', async ({ page }) => {
    // Try to access chat with unmatched user
    await page.goto('/chat/unmatched-user-456');
    
    // Should redirect or show error
    await expect(page.locator('[data-testid="no-match-error"]')).toBeVisible();
    await expect(page.locator('[data-testid="message-input"]')).not.toBeVisible();
  });

  test('should handle blocked users @messaging', async ({ page }) => {
    // Navigate to chat with user that gets blocked
    await page.goto('/chat/match-block-123');
    
    // Block the user
    await page.locator('[data-testid="chat-menu"]').click();
    await page.locator('[data-testid="block-user"]').click();
    await page.locator('[data-testid="confirm-block"]').click();
    
    // Should show blocked state
    await expect(page.locator('[data-testid="user-blocked-message"]')).toBeVisible();
    await expect(page.locator('[data-testid="message-input"]')).not.toBeVisible();
    
    // Should offer unblock option
    await expect(page.locator('[data-testid="unblock-user"]')).toBeVisible();
  });

  test('should handle message deletion @messaging', async ({ page }) => {
    await page.goto('/chat/match-delete-123');
    
    // Send a message
    await page.locator('[data-testid="message-input"]').fill('Message to be deleted');
    await page.locator('[data-testid="send-button"]').click();
    
    // Delete the message
    await page.locator('[data-testid="message"]').last().hover();
    await page.locator('[data-testid="delete-message"]').click();
    await page.locator('[data-testid="confirm-delete"]').click();
    
    // Message should show as deleted
    await expect(page.locator('[data-testid="deleted-message"]').last()).toBeVisible();
    await expect(page.locator('[data-testid="deleted-message"]').last()).toContainText('Message deleted');
  });

  test('should handle very long messages @messaging', async ({ page }) => {
    await page.goto('/chat/match-long-123');
    
    // Try to send message exceeding character limit
    const longMessage = 'A'.repeat(1001); // Assuming 1000 char limit
    await page.locator('[data-testid="message-input"]').fill(longMessage);
    
    // Should show character count warning
    await expect(page.locator('[data-testid="char-count-warning"]')).toBeVisible();
    await expect(page.locator('[data-testid="send-button"]')).toBeDisabled();
    
    // Trim to valid length
    const validMessage = 'A'.repeat(999);
    await page.locator('[data-testid="message-input"]').fill(validMessage);
    
    // Should allow sending
    await expect(page.locator('[data-testid="send-button"]')).toBeEnabled();
    await page.locator('[data-testid="send-button"]').click();
    
    await expect(page.locator('[data-testid="message"]').last()).toContainText(validMessage);
  });

  test('should handle emoji and media messages @messaging', async ({ page }) => {
    await page.goto('/chat/match-media-123');
    
    // Send emoji-only message
    await page.locator('[data-testid="message-input"]').fill('😍🔥💕');
    await page.locator('[data-testid="send-button"]').click();
    
    // Should render emojis correctly
    await expect(page.locator('[data-testid="message"]').last()).toContainText('😍🔥💕');
    
    // Send GIF (if supported)
    await page.locator('[data-testid="gif-button"]').click();
    await page.locator('[data-testid="gif-picker"]').first().click();
    
    // Should send GIF message
    await expect(page.locator('[data-testid="gif-message"]').last()).toBeVisible();
  });
});