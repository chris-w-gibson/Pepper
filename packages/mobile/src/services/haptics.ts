import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Haptic feedback service for iOS and Android
 * Provides consistent haptic feedback across the app
 */
class HapticService {
  private enabled = true;

  /**
   * Light impact - use for subtle interactions like tab switches
   */
  async light() {
    if (!this.enabled || Platform.OS === 'web') return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (error) {
      console.log('Haptic feedback not available');
    }
  }

  /**
   * Medium impact - use for button presses and selections
   */
  async medium() {
    if (!this.enabled || Platform.OS === 'web') return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (error) {
      console.log('Haptic feedback not available');
    }
  }

  /**
   * Heavy impact - use for significant actions like swipes
   */
  async heavy() {
    if (!this.enabled || Platform.OS === 'web') return;
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch (error) {
      console.log('Haptic feedback not available');
    }
  }

  /**
   * Success notification - use for successful actions
   */
  async success() {
    if (!this.enabled || Platform.OS === 'web') return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      console.log('Haptic feedback not available');
    }
  }

  /**
   * Warning notification - use for warnings or limits reached
   */
  async warning() {
    if (!this.enabled || Platform.OS === 'web') return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    } catch (error) {
      console.log('Haptic feedback not available');
    }
  }

  /**
   * Error notification - use for errors or failed actions
   */
  async error() {
    if (!this.enabled || Platform.OS === 'web') return;
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } catch (error) {
      console.log('Haptic feedback not available');
    }
  }

  /**
   * Selection changed - use for picker selections
   */
  async selection() {
    if (!this.enabled || Platform.OS === 'web') return;
    try {
      await Haptics.selectionAsync();
    } catch (error) {
      console.log('Haptic feedback not available');
    }
  }

  /**
   * Enable or disable haptic feedback
   */
  setEnabled(enabled: boolean) {
    this.enabled = enabled;
  }

  /**
   * Check if haptic feedback is enabled
   */
  isEnabled() {
    return this.enabled && Platform.OS !== 'web';
  }
}

export const haptic = new HapticService();