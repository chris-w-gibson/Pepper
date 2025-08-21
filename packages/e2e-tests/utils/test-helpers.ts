import { Page, expect } from '@playwright/test';

export class PepperTestHelpers {
  constructor(private page: Page) {}

  // Authentication helpers
  async enterPhoneNumber(phoneNumber: string) {
    await this.page.locator('[data-testid="phone-input"]').fill(phoneNumber);
  }

  async submitPhoneAuth() {
    await this.page.locator('[data-testid="submit-phone"]').click();
  }

  async enterOTP(otp: string) {
    await this.page.locator('[data-testid="otp-input"]').fill(otp);
  }

  async submitOTP() {
    await this.page.locator('[data-testid="submit-otp"]').click();
  }

  async retryOTPSubmission() {
    await this.page.locator('[data-testid="retry-otp"]').click();
    await this.page.waitForTimeout(1000);
    await this.submitOTP();
  }

  // Profile setup helpers
  async fillBasicProfile(profile: {
    firstName: string;
    age: number;
    bio?: string;
    pronouns?: string;
  }) {
    await this.page.locator('[data-testid="first-name-input"]').fill(profile.firstName);
    await this.page.locator('[data-testid="age-input"]').fill(profile.age.toString());
    
    if (profile.bio) {
      await this.page.locator('[data-testid="bio-input"]').fill(profile.bio);
    }
    
    if (profile.pronouns) {
      await this.page.locator('[data-testid="pronouns-select"]').selectOption(profile.pronouns);
    }
  }

  async uploadProfilePhoto(filePath: string) {
    await this.page.locator('[data-testid="photo-upload"]').setInputFiles(filePath);
    await this.page.waitForSelector('[data-testid="photo-preview"]');
  }

  async uploadProfilePhotoMobile(filePath: string) {
    await this.page.locator('[data-testid="mobile-photo-upload"]').setInputFiles(filePath);
    await this.page.waitForSelector('[data-testid="mobile-photo-preview"]');
  }

  async submitBasicProfile() {
    await this.page.locator('[data-testid="submit-profile"]').click();
  }

  // Questionnaire helpers
  async answerQuestionnaireQuestion(question: string, answer: string) {
    // Find question by text and select answer
    const questionLocator = this.page.locator('[data-testid="questionnaire-question"]', {
      hasText: question
    });
    
    const answerButton = questionLocator.locator('[data-testid="answer-option"]', {
      hasText: answer
    });
    
    await answerButton.click();
    await this.page.locator('[data-testid="next-question"]').click();
  }

  async submitQuestionnaire() {
    await this.page.locator('[data-testid="submit-questionnaire"]').click();
  }

  // Interest selection helpers
  async selectInterests(interests: string[]) {
    for (const interest of interests) {
      await this.page.locator('[data-testid="interest-option"]', {
        hasText: interest
      }).click();
    }
  }

  async submitInterests() {
    await this.page.locator('[data-testid="submit-interests"]').click();
  }

  // Location helpers
  async enableLocationServices() {
    await this.page.locator('[data-testid="enable-location"]').click();
    // Mock geolocation
    await this.page.context().grantPermissions(['geolocation']);
  }

  async setSearchRadius(miles: number) {
    await this.page.locator('[data-testid="radius-slider"]').fill(miles.toString());
  }

  async submitLocationSettings() {
    await this.page.locator('[data-testid="submit-location"]').click();
  }

  // Onboarding completion
  async completeOnboarding() {
    await this.page.locator('[data-testid="complete-onboarding"]').click();
  }

  async completeBasicOnboarding(userData: {
    phone: string;
    firstName: string;
    age: number;
    bio: string;
    pronouns?: string;
  }) {
    await this.enterPhoneNumber(userData.phone);
    await this.submitPhoneAuth();
    await this.enterOTP('123456');
    await this.submitOTP();
    
    await this.fillBasicProfile({
      firstName: userData.firstName,
      age: userData.age,
      bio: userData.bio,
      pronouns: userData.pronouns || 'they/them'
    });
    await this.submitBasicProfile();
  }

  // ID Verification helpers
  async uploadIDDocument(filePath: string) {
    await this.page.locator('[data-testid="id-upload"]').setInputFiles(filePath);
  }

  async takeSelfieForVerification() {
    // Mock camera functionality
    await this.page.locator('[data-testid="take-selfie"]').click();
    await this.page.waitForTimeout(2000); // Simulate camera delay
    await this.page.locator('[data-testid="confirm-selfie"]').click();
  }

  async submitIDVerification() {
    await this.page.locator('[data-testid="submit-verification"]').click();
  }

  // Login helpers
  async loginAsExistingUser(email: string) {
    await this.page.goto('/login');
    await this.page.locator('[data-testid="email-input"]').fill(email);
    await this.page.locator('[data-testid="login-submit"]').click();
    await this.enterOTP('123456');
    await this.submitOTP();
  }

  async loginAsUser(page: Page, email: string) {
    await page.goto('/login');
    await page.locator('[data-testid="email-input"]').fill(email);
    await page.locator('[data-testid="login-submit"]').click();
    await page.locator('[data-testid="otp-input"]').fill('123456');
    await page.locator('[data-testid="submit-otp"]').click();
  }

  // Pepper economy helpers
  async getPepperBalance(page?: Page): Promise<number> {
    const targetPage = page || this.page;
    const balanceText = await targetPage.locator('[data-testid="pepper-balance"]').textContent();
    return parseInt(balanceText || '0');
  }

  async setPepperBalance(balance: number, page?: Page) {
    const targetPage = page || this.page;
    // Mock API call to set pepper balance
    await targetPage.evaluate((bal) => {
      window.localStorage.setItem('mock-pepper-balance', bal.toString());
    }, balance);
    await targetPage.reload();
  }

  async setUserTaskProgress(completedTasks: number) {
    await this.page.evaluate((tasks) => {
      window.localStorage.setItem('mock-task-progress', tasks.toString());
    }, completedTasks);
  }

  async completeTask(taskType: string, count: number) {
    // Simulate task completion
    for (let i = 0; i < count; i++) {
      await this.page.locator(`[data-testid="${taskType}-action"]`).click();
      await this.page.waitForTimeout(500);
    }
  }

  async mockSpiceUpWithNoResponse(scenario: {
    matchId: string;
    sentAt: Date;
    pepperSpent: number;
  }) {
    await this.page.evaluate((data) => {
      window.localStorage.setItem('mock-spice-up-no-response', JSON.stringify(data));
    }, scenario);
  }

  async mockSpiceUpWithResponse(scenario: {
    matchId: string;
    sentAt: Date;
    respondedAt: Date;
    pepperSpent: number;
  }) {
    await this.page.evaluate((data) => {
      window.localStorage.setItem('mock-spice-up-with-response', JSON.stringify(data));
    }, scenario);
  }

  async mockSpiceUpScenario(scenario: any) {
    await this.page.evaluate((data) => {
      window.localStorage.setItem('mock-spice-up-scenario', JSON.stringify(data));
    }, scenario);
  }

  async triggerRefundCheck() {
    // Mock triggering the refund check job
    await this.page.evaluate(() => {
      return fetch('/api/admin/trigger-refund-check', { method: 'POST' });
    });
  }

  async updatePepperBalanceExternally(newBalance: number) {
    // Simulate balance update from another session
    await this.page.evaluate((balance) => {
      window.dispatchEvent(new CustomEvent('pepper-balance-updated', {
        detail: { balance }
      }));
    }, newBalance);
  }

  // Messaging helpers
  async createMatch(user1Email: string, user2Email: string) {
    // Mock creating a match between two users
    await this.page.evaluate((users) => {
      window.localStorage.setItem('mock-match', JSON.stringify({
        user1: users.user1,
        user2: users.user2,
        matchedAt: new Date().toISOString()
      }));
    }, { user1: user1Email, user2: user2Email });
  }

  async simulateNextDay() {
    // Mock advancing time by one day
    await this.page.evaluate(() => {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      window.localStorage.setItem('mock-current-date', tomorrow.toISOString());
    });
  }

  async mockCurrentTime(date: Date) {
    await this.page.evaluate((dateStr) => {
      window.localStorage.setItem('mock-current-date', dateStr);
    }, date.toISOString());
  }

  // Discovery helpers
  async swipeRight(profileIndex: number = 0) {
    const profile = this.page.locator('[data-testid="profile-card"]').nth(profileIndex);
    await profile.hover();
    await this.page.locator('[data-testid="like-button"]').click();
  }

  async swipeLeft(profileIndex: number = 0) {
    const profile = this.page.locator('[data-testid="profile-card"]').nth(profileIndex);
    await profile.hover();
    await this.page.locator('[data-testid="pass-button"]').click();
  }

  async superLike(profileIndex: number = 0) {
    const profile = this.page.locator('[data-testid="profile-card"]').nth(profileIndex);
    await profile.hover();
    await this.page.locator('[data-testid="super-like-button"]').click();
  }

  // Mobile-specific helpers
  async swipeToNextOnboardingStep() {
    // Simulate mobile swipe gesture
    await this.page.touchscreen.tap(200, 400);
    await this.page.touchscreen.tap(300, 400);
  }

  async performSwipeGesture(direction: 'left' | 'right', element?: string) {
    const target = element ? this.page.locator(element) : this.page.locator('body');
    const box = await target.boundingBox();
    
    if (box) {
      const startX = direction === 'right' ? box.x + 50 : box.x + box.width - 50;
      const endX = direction === 'right' ? box.x + box.width - 50 : box.x + 50;
      const y = box.y + box.height / 2;
      
      await this.page.mouse.move(startX, y);
      await this.page.mouse.down();
      await this.page.mouse.move(endX, y);
      await this.page.mouse.up();
    }
  }

  // Utility helpers
  async waitForElement(selector: string, timeout: number = 5000) {
    await this.page.waitForSelector(selector, { timeout });
  }

  async scrollToBottom() {
    await this.page.evaluate(() => {
      window.scrollTo(0, document.body.scrollHeight);
    });
  }

  async takeScreenshot(name: string) {
    await this.page.screenshot({ path: `screenshots/${name}.png` });
  }

  async mockGeolocation(latitude: number, longitude: number) {
    await this.page.context().setGeolocation({ latitude, longitude });
  }

  async mockNetworkCondition(condition: 'fast' | 'slow' | 'offline') {
    const conditions = {
      fast: { downloadThroughput: 1000000, uploadThroughput: 1000000, latency: 10 },
      slow: { downloadThroughput: 50000, uploadThroughput: 20000, latency: 500 },
      offline: { downloadThroughput: 0, uploadThroughput: 0, latency: 0 }
    };
    
    if (condition === 'offline') {
      await this.page.context().setOffline(true);
    } else {
      await this.page.context().setOffline(false);
      // Note: Playwright doesn't support network throttling directly
      // This would need to be implemented with CDP or similar
    }
  }

  // Validation helpers
  async expectToast(message: string) {
    await expect(this.page.locator('[data-testid="toast"]')).toContainText(message);
  }

  async expectError(errorSelector: string, message?: string) {
    await expect(this.page.locator(errorSelector)).toBeVisible();
    if (message) {
      await expect(this.page.locator(errorSelector)).toContainText(message);
    }
  }

  async expectRedirect(urlPattern: string | RegExp) {
    await expect(this.page).toHaveURL(urlPattern);
  }

  // Performance helpers
  async measurePageLoad(): Promise<number> {
    const startTime = Date.now();
    await this.page.waitForLoadState('networkidle');
    return Date.now() - startTime;
  }

  async measureActionTime(action: () => Promise<void>): Promise<number> {
    const startTime = Date.now();
    await action();
    return Date.now() - startTime;
  }
}