import { test, expect } from '@playwright/test';
import { PepperTestHelpers } from '../utils/test-helpers';

test.describe('User Onboarding Flow', () => {
  let helpers: PepperTestHelpers;
  
  test.beforeEach(async ({ page }) => {
    helpers = new PepperTestHelpers(page);
    await page.goto('/');
  });

  test('should complete full onboarding flow for new user @onboarding', async ({ page }) => {
    // Step 1: Phone number authentication
    await test.step('Phone authentication', async () => {
      await helpers.enterPhoneNumber('+1234567890');
      await helpers.submitPhoneAuth();
      
      // Mock OTP verification
      await helpers.enterOTP('123456');
      await helpers.submitOTP();
      
      await expect(page.locator('[data-testid="onboarding-welcome"]')).toBeVisible();
    });

    // Step 2: Basic profile setup
    await test.step('Basic profile setup', async () => {
      await helpers.fillBasicProfile({
        firstName: 'Alex',
        age: 25,
        bio: 'Love hiking and good coffee!',
        pronouns: 'they/them'
      });
      
      await helpers.uploadProfilePhoto('./test-data/profile-photo.jpg');
      await helpers.submitBasicProfile();
      
      await expect(page.locator('[data-testid="profile-preview"]')).toBeVisible();
    });

    // Step 3: Dating intent questionnaire (8 questions)
    await test.step('Dating intent questionnaire', async () => {
      const questionnaire = [
        { question: 'What are you looking for?', answer: 'Serious relationship' },
        { question: 'How important is physical chemistry?', answer: 'Very important' },
        { question: 'What\'s your ideal first date?', answer: 'Coffee and conversation' },
        { question: 'How do you handle conflict?', answer: 'Open communication' },
        { question: 'What\'s your love language?', answer: 'Quality time' },
        { question: 'How important is financial stability?', answer: 'Somewhat important' },
        { question: 'What role does family play?', answer: 'Very important' },
        { question: 'How do you show affection?', answer: 'Acts of service' }
      ];

      for (const qa of questionnaire) {
        await helpers.answerQuestionnaireQuestion(qa.question, qa.answer);
      }
      
      await helpers.submitQuestionnaire();
      await expect(page.locator('[data-testid="questionnaire-complete"]')).toBeVisible();
    });

    // Step 4: Interests and preferences
    await test.step('Interests selection', async () => {
      const interests = [
        'Hiking', 'Coffee', 'Reading', 'Music', 'Travel', 
        'Cooking', 'Photography', 'Art'
      ];
      
      await helpers.selectInterests(interests);
      await helpers.submitInterests();
      
      await expect(page.locator('[data-testid="interests-selected"]')).toHaveCount(8);
    });

    // Step 5: Location setup
    await test.step('Location setup', async () => {
      await helpers.enableLocationServices();
      await helpers.setSearchRadius(25); // 25 miles
      await helpers.submitLocationSettings();
      
      await expect(page.locator('[data-testid="location-confirmed"]')).toBeVisible();
    });

    // Step 6: Onboarding completion
    await test.step('Complete onboarding', async () => {
      await helpers.completeOnboarding();
      
      // Should see welcome to Pepper message
      await expect(page.locator('[data-testid="onboarding-success"]')).toBeVisible();
      
      // Should have starting pepper balance
      await expect(page.locator('[data-testid="pepper-balance"]')).toContainText('3'); // Starting peppers
      
      // Should redirect to discovery feed
      await expect(page).toHaveURL(/\/discover/);
    });
  });

  test('should handle incomplete onboarding gracefully @onboarding', async ({ page }) => {
    // Start onboarding
    await helpers.enterPhoneNumber('+1234567891');
    await helpers.submitPhoneAuth();
    await helpers.enterOTP('123456');
    await helpers.submitOTP();
    
    // Fill partial profile
    await helpers.fillBasicProfile({
      firstName: 'Sam',
      age: 28
      // Missing bio and pronouns
    });
    
    // Try to continue without completing required fields
    await helpers.submitBasicProfile();
    
    // Should show validation errors
    await expect(page.locator('[data-testid="bio-error"]')).toBeVisible();
    await expect(page.locator('[data-testid="pronouns-error"]')).toBeVisible();
    
    // Should not advance to next step
    await expect(page.locator('[data-testid="questionnaire-start"]')).not.toBeVisible();
  });

  test('should save onboarding progress @onboarding', async ({ page }) => {
    // Start onboarding
    await helpers.enterPhoneNumber('+1234567892');
    await helpers.submitPhoneAuth();
    await helpers.enterOTP('123456');
    await helpers.submitOTP();
    
    // Complete basic profile
    await helpers.fillBasicProfile({
      firstName: 'Jordan',
      age: 30,
      bio: 'Adventure seeker',
      pronouns: 'she/her'
    });
    await helpers.submitBasicProfile();
    
    // Refresh page to simulate app restart
    await page.reload();
    
    // Should resume from questionnaire step
    await expect(page.locator('[data-testid="questionnaire-start"]')).toBeVisible();
    
    // Profile data should be preserved
    await page.goBack();
    await expect(page.locator('[data-testid="first-name-input"]')).toHaveValue('Jordan');
  });

  test('should handle ID verification flow @onboarding', async ({ page }) => {
    // Complete basic onboarding first
    await helpers.completeBasicOnboarding({
      phone: '+1234567893',
      firstName: 'Riley',
      age: 27,
      bio: 'Verified user test'
    });
    
    // Navigate to profile verification
    await page.goto('/profile/verify');
    
    // Upload ID document
    await helpers.uploadIDDocument('./test-data/drivers-license.jpg');
    
    // Take selfie for verification
    await helpers.takeSelfieForVerification();
    
    // Submit verification
    await helpers.submitIDVerification();
    
    // Should show verification pending
    await expect(page.locator('[data-testid="verification-pending"]')).toBeVisible();
  });

  test('should display appropriate error messages @onboarding', async ({ page }) => {
    // Test invalid phone number
    await helpers.enterPhoneNumber('invalid-phone');
    await helpers.submitPhoneAuth();
    
    await expect(page.locator('[data-testid="phone-error"]')).toBeVisible();
    await expect(page.locator('[data-testid="phone-error"]')).toContainText('valid phone number');
    
    // Test invalid OTP
    await helpers.enterPhoneNumber('+1234567894');
    await helpers.submitPhoneAuth();
    await helpers.enterOTP('000000'); // Invalid OTP
    await helpers.submitOTP();
    
    await expect(page.locator('[data-testid="otp-error"]')).toBeVisible();
    await expect(page.locator('[data-testid="otp-error"]')).toContainText('Invalid verification code');
  });

  test('should handle mobile onboarding flow @onboarding @mobile', async ({ page }) => {
    // Mobile-specific test
    await page.setViewportSize({ width: 375, height: 667 }); // iPhone SE size
    
    // Test mobile-optimized flow
    await helpers.completeBasicOnboarding({
      phone: '+1234567895',
      firstName: 'Morgan',
      age: 24,
      bio: 'Mobile user'
    });
    
    // Test photo upload on mobile
    await helpers.uploadProfilePhotoMobile('./test-data/mobile-photo.jpg');
    
    // Test swipe gestures during onboarding
    await helpers.swipeToNextOnboardingStep();
    
    await expect(page.locator('[data-testid="onboarding-progress"]')).toHaveAttribute('data-step', '2');
  });
});

test.describe('Onboarding Edge Cases', () => {
  let helpers: PepperTestHelpers;
  
  test.beforeEach(async ({ page }) => {
    helpers = new PepperTestHelpers(page);
    await page.goto('/');
  });

  test('should handle rate limiting on phone verification @onboarding', async ({ page }) => {
    const phoneNumber = '+1234567896';
    
    // Attempt multiple OTP requests
    for (let i = 0; i < 6; i++) {
      await helpers.enterPhoneNumber(phoneNumber);
      await helpers.submitPhoneAuth();
      
      if (i >= 5) {
        // Should be rate limited after 5 attempts
        await expect(page.locator('[data-testid="rate-limit-error"]')).toBeVisible();
        break;
      }
      
      // Clear form for next attempt
      await page.locator('[data-testid="phone-input"]').fill('');
    }
  });

  test('should handle network interruptions during onboarding @onboarding', async ({ page }) => {
    // Start onboarding
    await helpers.enterPhoneNumber('+1234567897');
    await helpers.submitPhoneAuth();
    
    // Simulate network failure
    await page.route('**/api/**', route => route.abort());
    
    await helpers.enterOTP('123456');
    await helpers.submitOTP();
    
    // Should show network error
    await expect(page.locator('[data-testid="network-error"]')).toBeVisible();
    
    // Restore network
    await page.unroute('**/api/**');
    
    // Retry should work
    await helpers.retryOTPSubmission();
    await expect(page.locator('[data-testid="onboarding-welcome"]')).toBeVisible();
  });

  test('should handle age restrictions @onboarding', async ({ page }) => {
    await helpers.enterPhoneNumber('+1234567898');
    await helpers.submitPhoneAuth();
    await helpers.enterOTP('123456');
    await helpers.submitOTP();
    
    // Try to register underage user
    await helpers.fillBasicProfile({
      firstName: 'Young',
      age: 17, // Under 18
      bio: 'Too young',
      pronouns: 'they/them'
    });
    
    await helpers.submitBasicProfile();
    
    // Should show age restriction error
    await expect(page.locator('[data-testid="age-restriction-error"]')).toBeVisible();
    await expect(page.locator('[data-testid="age-restriction-error"]')).toContainText('18 or older');
  });
});