import { Platform, AccessibilityInfo } from 'react-native';

export const a11y = {
  // Generate accessibility label for user profiles
  userLabel(username: string, age?: number, location?: string): string {
    let label = username;
    if (age) label += `, ${age} years old`;
    if (location) label += `, from ${location}`;
    return label;
  },

  // Generate accessibility hint for interactive elements
  swipeHint(): string {
    return Platform.OS === 'ios'
      ? 'Double tap to view profile, swipe left to pass, swipe right to like'
      : 'Double tap to view profile, swipe to navigate';
  },

  messageHint(isOwn: boolean): string {
    return isOwn ? 'Your message. Double tap to edit' : 'Received message. Double tap to reply';
  },

  // Format numbers for screen readers
  formatNumber(num: number, singular: string, plural: string): string {
    if (num === 0) return `No ${plural}`;
    if (num === 1) return `1 ${singular}`;
    return `${num} ${plural}`;
  },

  // Format relative time for screen readers
  formatRelativeTime(date: Date | string): string {
    const now = new Date();
    const then = new Date(date);
    const diffMs = now.getTime() - then.getTime();
    const diffMins = Math.floor(diffMs / 60000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} minutes ago`;

    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours} hours ago`;

    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays} days ago`;

    return then.toLocaleDateString();
  },

  // Announce message to screen reader
  async announce(message: string): Promise<void> {
    try {
      await AccessibilityInfo.announceForAccessibility(message);
    } catch (error) {
      console.log('Accessibility announcement failed:', error);
    }
  },

  // Check if screen reader is active
  async isScreenReaderEnabled(): Promise<boolean> {
    try {
      return await AccessibilityInfo.isScreenReaderEnabled();
    } catch (error) {
      console.log('Failed to check screen reader status:', error);
      return false;
    }
  },

  // Check if reduce motion is enabled
  async isReduceMotionEnabled(): Promise<boolean> {
    try {
      return await AccessibilityInfo.isReduceMotionEnabled();
    } catch (error) {
      console.log('Failed to check reduce motion status:', error);
      return false;
    }
  },

  // Get proper heading level for semantic structure
  headingProps(level: 1 | 2 | 3 | 4 | 5 | 6) {
    return {
      accessible: true,
      accessibilityRole: 'header' as const,
      ['aria-level' as any]: level,
    };
  },

  // Button accessibility props
  buttonProps(label: string, hint?: string, disabled = false) {
    return {
      accessible: true,
      accessibilityRole: 'button' as const,
      accessibilityLabel: label,
      accessibilityHint: hint,
      accessibilityState: { disabled },
    };
  },

  // Image accessibility props
  imageProps(label: string, isDecorative = false) {
    if (isDecorative) {
      return {
        accessible: false,
        accessibilityElementsHidden: true,
        importantForAccessibility: 'no' as const,
      };
    }

    return {
      accessible: true,
      accessibilityRole: 'image' as const,
      accessibilityLabel: label,
    };
  },

  // Form field accessibility props
  fieldProps(label: string, value: string, error?: string, multiline = false) {
    return {
      accessible: true,
      accessibilityLabel: label,
      accessibilityValue: { text: value },
      accessibilityHint: error || undefined,
      accessibilityState: {
        disabled: false,
        selected: false,
        checked: false,
        busy: false,
        expanded: false,
      },
      accessibilityRole: multiline ? ('none' as const) : ('text' as const),
    };
  },

  // Loading state announcement
  loadingProps(isLoading: boolean, loadingText = 'Loading') {
    return {
      accessible: isLoading,
      accessibilityLabel: isLoading ? loadingText : undefined,
      accessibilityLiveRegion: 'polite' as const,
      ['aria-busy' as any]: isLoading,
    };
  },

  // List accessibility props
  listProps(itemCount: number, itemType: string) {
    return {
      accessible: true,
      accessibilityRole: 'list' as const,
      accessibilityLabel: this.formatNumber(itemCount, itemType, `${itemType}s`),
    };
  },

  // List item accessibility props
  listItemProps(index: number, total: number) {
    return {
      accessible: true,
      accessibilityRole: 'button' as const,
      ['aria-posinset' as any]: index + 1,
      ['aria-setsize' as any]: total,
    };
  },
};
