describe('Mobile Onboarding Flow', () => {
  beforeAll(async () => {
    await device.launchApp();
  });

  beforeEach(async () => {
    await device.reloadReactNative();
  });

  it('should complete onboarding flow on mobile device', async () => {
    // Welcome screen
    await expect(element(by.id('welcome-screen'))).toBeVisible();
    await element(by.id('get-started-button')).tap();

    // Phone number input
    await expect(element(by.id('phone-input'))).toBeVisible();
    await element(by.id('phone-input')).typeText('+15551234567');
    await element(by.id('continue-button')).tap();

    // OTP verification
    await expect(element(by.id('otp-screen'))).toBeVisible();
    await element(by.id('otp-input')).typeText('123456');
    await element(by.id('verify-button')).tap();

    // Profile setup
    await expect(element(by.id('profile-setup'))).toBeVisible();
    await element(by.id('first-name-input')).typeText('Taylor');
    await element(by.id('age-input')).typeText('25');
    await element(by.id('bio-input')).typeText('Love hiking and good coffee!');
    
    // Pronouns selection
    await element(by.id('pronouns-picker')).tap();
    await element(by.text('they/them')).tap();
    
    // Photo upload
    await element(by.id('add-photo-button')).tap();
    await element(by.text('Choose from Library')).tap();
    // Detox will handle the photo picker mock
    
    await element(by.id('continue-profile')).tap();

    // Dating questionnaire
    await expect(element(by.id('questionnaire-screen'))).toBeVisible();
    
    // Answer first question
    await element(by.id('question-1-option-2')).tap(); // Serious relationship
    await element(by.id('next-question')).tap();
    
    // Answer remaining questions (simplified for test)
    for (let i = 2; i <= 8; i++) {
      await element(by.id(`question-${i}-option-1`)).tap();
      if (i < 8) {
        await element(by.id('next-question')).tap();
      }
    }
    
    await element(by.id('submit-questionnaire')).tap();

    // Interests selection
    await expect(element(by.id('interests-screen'))).toBeVisible();
    
    const interests = ['hiking', 'coffee', 'music', 'travel', 'cooking'];
    for (const interest of interests) {
      await element(by.id(`interest-${interest}`)).tap();
    }
    
    await element(by.id('continue-interests')).tap();

    // Location permission
    await expect(element(by.id('location-screen'))).toBeVisible();
    await element(by.id('enable-location')).tap();
    
    // Handle system permission dialog
    await device.launchApp({permissions: {location: 'always'}});
    
    // Set search radius
    await element(by.id('radius-slider')).adjustSliderToPosition(0.5); // 25 miles
    await element(by.id('continue-location')).tap();

    // Onboarding complete
    await expect(element(by.id('onboarding-complete'))).toBeVisible();
    await element(by.id('start-dating')).tap();

    // Should navigate to discovery feed
    await expect(element(by.id('discovery-screen'))).toBeVisible();
    await expect(element(by.id('pepper-balance'))).toBeVisible();
  });

  it('should handle mobile keyboard interactions', async () => {
    await element(by.id('get-started-button')).tap();
    
    // Phone input should open numeric keyboard
    await element(by.id('phone-input')).tap();
    await expect(element(by.id('phone-input'))).toHaveToggle(true); // Keyboard is open
    
    // Test keyboard dismiss
    await element(by.id('phone-input')).typeText('+15551234567');
    await element(by.id('dismiss-keyboard')).tap();
    
    // Bio input should open text keyboard
    await element(by.id('continue-button')).tap();
    await element(by.id('otp-input')).typeText('123456');
    await element(by.id('verify-button')).tap();
    
    await element(by.id('bio-input')).tap();
    await element(by.id('bio-input')).typeText('Testing mobile keyboard behavior!');
    
    // Should handle auto-correction and suggestions
    await expect(element(by.id('bio-input'))).toHaveText('Testing mobile keyboard behavior!');
  });

  it('should handle device orientation changes', async () => {
    await element(by.id('get-started-button')).tap();
    
    // Start in portrait
    await expect(element(by.id('phone-input'))).toBeVisible();
    
    // Rotate to landscape
    await device.setOrientation('landscape');
    
    // UI should adapt to landscape
    await expect(element(by.id('phone-input'))).toBeVisible();
    await expect(element(by.id('landscape-layout'))).toBeVisible();
    
    // Rotate back to portrait
    await device.setOrientation('portrait');
    
    // Should return to portrait layout
    await expect(element(by.id('portrait-layout'))).toBeVisible();
  });

  it('should handle network interruptions during onboarding', async () => {
    await element(by.id('get-started-button')).tap();
    await element(by.id('phone-input')).typeText('+15551234567');
    
    // Simulate network disconnection
    await device.setURLBlacklist(['*']);
    
    await element(by.id('continue-button')).tap();
    
    // Should show network error
    await expect(element(by.id('network-error'))).toBeVisible();
    await expect(element(by.text('No internet connection'))).toBeVisible();
    
    // Restore network
    await device.setURLBlacklist([]);
    
    // Retry should work
    await element(by.id('retry-button')).tap();
    await expect(element(by.id('otp-screen'))).toBeVisible();
  });

  it('should support accessibility features', async () => {
    // Enable accessibility
    await device.launchApp({permissions: {accessibility: 'YES'}});
    
    await element(by.id('get-started-button')).tap();
    
    // Check accessibility labels
    await expect(element(by.id('phone-input'))).toHaveLabel('Phone number input field');
    await expect(element(by.id('continue-button'))).toHaveLabel('Continue to verification');
    
    // Test VoiceOver navigation
    await element(by.id('phone-input')).typeText('+15551234567');
    
    // Accessibility should announce field completion
    await expect(element(by.id('phone-input'))).toHaveValue('+15551234567');
  });
});