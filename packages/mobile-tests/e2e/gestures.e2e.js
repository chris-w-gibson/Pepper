describe('Mobile Gesture Testing', () => {
  beforeAll(async () => {
    await device.launchApp();
    // Complete login to get to discovery screen
    await element(by.id('get-started-button')).tap();
    await element(by.id('phone-input')).typeText('+15551234567');
    await element(by.id('continue-button')).tap();
    await element(by.id('otp-input')).typeText('123456');
    await element(by.id('verify-button')).tap();
    // Assume user already has profile setup
  });

  beforeEach(async () => {
    await device.reloadReactNative();
  });

  describe('Swipe Gestures for Discovery', () => {
    it('should handle swipe right to like', async () => {
      await expect(element(by.id('discovery-screen'))).toBeVisible();
      await expect(element(by.id('profile-card'))).toBeVisible();
      
      // Get initial profile ID
      const initialProfileId = await element(by.id('profile-card')).getAttributes();
      
      // Swipe right on profile card
      await element(by.id('profile-card')).swipe('right', 'fast', 0.8);
      
      // Should show like animation
      await expect(element(by.id('like-animation'))).toBeVisible();
      
      // Should load next profile
      await waitFor(element(by.id('profile-card'))).toBeVisible().withTimeout(3000);
      
      // Profile should have changed
      const newProfileId = await element(by.id('profile-card')).getAttributes();
      expect(newProfileId).not.toEqual(initialProfileId);
    });

    it('should handle swipe left to pass', async () => {
      await expect(element(by.id('profile-card'))).toBeVisible();
      
      // Swipe left on profile card
      await element(by.id('profile-card')).swipe('left', 'fast', 0.8);
      
      // Should show pass animation
      await expect(element(by.id('pass-animation'))).toBeVisible();
      
      // Should load next profile
      await waitFor(element(by.id('profile-card'))).toBeVisible().withTimeout(3000);
    });

    it('should handle swipe up for super like', async () => {
      await expect(element(by.id('profile-card'))).toBeVisible();
      
      // Swipe up on profile card
      await element(by.id('profile-card')).swipe('up', 'fast', 0.8);
      
      // Should show super like animation
      await expect(element(by.id('super-like-animation'))).toBeVisible();
      
      // Should show super like confirmation
      await expect(element(by.id('super-like-sent'))).toBeVisible();
      
      // Should load next profile
      await waitFor(element(by.id('profile-card'))).toBeVisible().withTimeout(3000);
    });

    it('should handle multi-touch gestures', async () => {
      await expect(element(by.id('profile-card'))).toBeVisible();
      
      // Pinch to zoom on photo
      await element(by.id('profile-photo')).pinchWithAngle('outward', 'slow', 0);
      
      // Should show enlarged photo view
      await expect(element(by.id('photo-zoom-view'))).toBeVisible();
      
      // Tap to close zoom
      await element(by.id('photo-zoom-view')).tap();
      await expect(element(by.id('photo-zoom-view'))).not.toBeVisible();
    });

    it('should handle gesture conflicts and interruptions', async () => {
      await expect(element(by.id('profile-card'))).toBeVisible();
      
      // Start swipe but don't complete (simulate finger lifting early)
      await element(by.id('profile-card')).swipe('right', 'slow', 0.3);
      
      // Card should return to center position
      await expect(element(by.id('profile-card'))).toBeVisible();
      
      // Should not trigger like action
      await expect(element(by.id('like-animation'))).not.toBeVisible();
    });
  });

  describe('Pull-to-Refresh Gestures', () => {
    it('should handle pull to refresh on discovery feed', async () => {
      await expect(element(by.id('discovery-screen'))).toBeVisible();
      
      // Pull down to refresh
      await element(by.id('discovery-screen')).swipe('down', 'fast', 0.8, 0.1, 0.5);
      
      // Should show refresh indicator
      await expect(element(by.id('refresh-indicator'))).toBeVisible();
      
      // Should reload profiles
      await waitFor(element(by.id('refresh-indicator'))).not.toBeVisible().withTimeout(5000);
      await expect(element(by.id('profile-card'))).toBeVisible();
    });

    it('should handle pull to refresh on matches list', async () => {
      await element(by.id('matches-tab')).tap();
      await expect(element(by.id('matches-screen'))).toBeVisible();
      
      // Pull down to refresh matches
      await element(by.id('matches-list')).swipe('down', 'fast', 0.8, 0.1, 0.5);
      
      await expect(element(by.id('refresh-indicator'))).toBeVisible();
      await waitFor(element(by.id('refresh-indicator'))).not.toBeVisible().withTimeout(5000);
    });
  });

  describe('Long Press Gestures', () => {
    it('should handle long press on profile for more options', async () => {
      await expect(element(by.id('profile-card'))).toBeVisible();
      
      // Long press on profile card
      await element(by.id('profile-card')).longPress(1500);
      
      // Should show context menu
      await expect(element(by.id('profile-context-menu'))).toBeVisible();
      
      // Should have options like report, block
      await expect(element(by.id('report-option'))).toBeVisible();
      await expect(element(by.id('block-option'))).toBeVisible();
      
      // Tap outside to dismiss
      await element(by.id('discovery-screen')).tap();
      await expect(element(by.id('profile-context-menu'))).not.toBeVisible();
    });

    it('should handle long press on message for message options', async () => {
      // Navigate to a chat
      await element(by.id('matches-tab')).tap();
      await element(by.id('match-item')).atIndex(0).tap();
      
      await expect(element(by.id('chat-screen'))).toBeVisible();
      
      // Send a message first if no messages exist
      await element(by.id('message-input')).typeText('Test message for long press');
      await element(by.id('send-button')).tap();
      
      // Long press on sent message
      await element(by.id('message-bubble')).atIndex(0).longPress(1000);
      
      // Should show message options
      await expect(element(by.id('message-options-menu'))).toBeVisible();
      await expect(element(by.id('delete-message'))).toBeVisible();
      await expect(element(by.id('react-to-message'))).toBeVisible();
      
      // Dismiss menu
      await element(by.id('chat-screen')).tap();
      await expect(element(by.id('message-options-menu'))).not.toBeVisible();
    });
  });

  describe('Scroll Gestures', () => {
    it('should handle vertical scrolling in profile details', async () => {
      await expect(element(by.id('profile-card'))).toBeVisible();
      
      // Tap on profile to view details
      await element(by.id('profile-info-button')).tap();
      
      await expect(element(by.id('profile-details-screen'))).toBeVisible();
      
      // Scroll down to see more profile content
      await element(by.id('profile-details-scroll')).scroll(300, 'down');
      
      // Should see additional profile sections
      await expect(element(by.id('interests-section'))).toBeVisible();
      
      // Scroll up
      await element(by.id('profile-details-scroll')).scroll(300, 'up');
      
      // Should see top of profile again
      await expect(element(by.id('profile-header'))).toBeVisible();
    });

    it('should handle horizontal scrolling for photo gallery', async () => {
      await element(by.id('profile-info-button')).tap();
      
      // Should see photo gallery
      await expect(element(by.id('photo-gallery'))).toBeVisible();
      
      // Swipe horizontally to see next photo
      await element(by.id('photo-gallery')).swipe('left', 'fast');
      
      // Should show photo indicator change
      await expect(element(by.id('photo-indicator-2'))).toBeVisible();
      
      // Swipe back
      await element(by.id('photo-gallery')).swipe('right', 'fast');
      
      await expect(element(by.id('photo-indicator-1'))).toBeVisible();
    });
  });

  describe('Complex Gesture Combinations', () => {
    it('should handle rapid successive swipes', async () => {
      await expect(element(by.id('profile-card'))).toBeVisible();
      
      // Perform rapid swipes
      await element(by.id('profile-card')).swipe('right', 'fast');
      await waitFor(element(by.id('profile-card'))).toBeVisible().withTimeout(2000);
      
      await element(by.id('profile-card')).swipe('left', 'fast');
      await waitFor(element(by.id('profile-card'))).toBeVisible().withTimeout(2000);
      
      await element(by.id('profile-card')).swipe('right', 'fast');
      await waitFor(element(by.id('profile-card'))).toBeVisible().withTimeout(2000);
      
      // Should handle all swipes correctly without UI glitches
    });

    it('should handle gesture while app is in background', async () => {
      await expect(element(by.id('profile-card'))).toBeVisible();
      
      // Send app to background
      await device.sendToHome();
      await device.launchApp();
      
      // Should restore to same state
      await expect(element(by.id('discovery-screen'))).toBeVisible();
      
      // Gestures should still work after background
      await element(by.id('profile-card')).swipe('right', 'fast');
      await expect(element(by.id('like-animation'))).toBeVisible();
    });
  });

  describe('Gesture Accessibility', () => {
    it('should support accessibility gestures', async () => {
      // Enable accessibility
      await device.launchApp({permissions: {accessibility: 'YES'}});
      
      await expect(element(by.id('profile-card'))).toBeVisible();
      
      // Test accessibility double-tap (equivalent to regular tap)
      await element(by.id('like-button')).tap();
      await expect(element(by.id('like-animation'))).toBeVisible();
      
      // Test accessibility swipe navigation
      await element(by.id('discovery-screen')).swipe('right', 'slow'); // Next element
      await element(by.id('discovery-screen')).swipe('left', 'slow');  // Previous element
    });

    it('should provide haptic feedback for gestures', async () => {
      await expect(element(by.id('profile-card'))).toBeVisible();
      
      // Note: Detox cannot directly test haptic feedback,
      // but we can verify the gesture triggers the expected UI changes
      // that would typically be accompanied by haptic feedback
      
      await element(by.id('profile-card')).swipe('right', 'fast');
      await expect(element(by.id('like-animation'))).toBeVisible();
      
      // Super like should trigger stronger haptic feedback
      await element(by.id('profile-card')).swipe('up', 'fast');
      await expect(element(by.id('super-like-animation'))).toBeVisible();
    });
  });
});