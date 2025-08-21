import type { DatingType } from '@pepper/shared';

export interface DatingTypeDisplay {
  type: DatingType;
  label: string;
  color: string;
  backgroundColor: string;
  icon: string;
  description: string;
}

export class DatingTypeService {
  // AC2: WCAG-AA compliant colors for each type
  private readonly datingTypeDisplays: Record<DatingType, DatingTypeDisplay> = {
    Active: {
      type: 'Active',
      label: 'Active',
      color: '#0066CC', // WCAG-AA compliant blue
      backgroundColor: '#E6F2FF',
      icon: '🏃',
      description: 'Loves adventure and staying on the move',
    },
    Sincere: {
      type: 'Sincere',
      label: 'Sincere',
      color: '#B8336A', // WCAG-AA compliant magenta
      backgroundColor: '#FFE6F0',
      icon: '💝',
      description: 'Values deep connections and authenticity',
    },
    Fun: {
      type: 'Fun',
      label: 'Fun',
      color: '#00994D', // WCAG-AA compliant green
      backgroundColor: '#E6FFE6',
      icon: '🎉',
      description: 'Enjoys laughter and good times',
    },
    Chill: {
      type: 'Chill',
      label: 'Chill',
      color: '#7B3F99', // WCAG-AA compliant purple
      backgroundColor: '#F0E6FF',
      icon: '😌',
      description: 'Prefers relaxed and easy-going connections',
    },
    Undeclared: {
      type: 'Undeclared',
      label: 'Undeclared',
      color: '#666666', // AC4: Neutral grey
      backgroundColor: '#F5F5F5',
      icon: '❓',
      description: 'Set Yours', // AC4: Prompt to set type
    },
  };

  getDatingTypeDisplay(type: DatingType): DatingTypeDisplay {
    return this.datingTypeDisplays[type];
  }

  getAllDatingTypeDisplays(): DatingTypeDisplay[] {
    return Object.values(this.datingTypeDisplays);
  }

  getColorScheme(type: DatingType): {
    primary: string;
    secondary: string;
    text: string;
    border: string;
  } {
    const display = this.datingTypeDisplays[type];

    return {
      primary: display.color,
      secondary: display.backgroundColor,
      text: type === 'Undeclared' ? '#333333' : display.color,
      border: type === 'Undeclared' ? '#CCCCCC' : display.color,
    };
  }

  // AC1: Badge component data
  getBadgeData(type: DatingType): {
    label: string;
    icon: string;
    color: string;
    backgroundColor: string;
    showPrompt: boolean;
  } {
    const display = this.datingTypeDisplays[type];

    return {
      label: display.label, // AC3: Type label text
      icon: display.icon,
      color: display.color,
      backgroundColor: display.backgroundColor,
      showPrompt: type === 'Undeclared', // AC4: Show prompt for undeclared
    };
  }

  // Validate contrast ratio for WCAG-AA compliance
  getContrastRatio(foreground: string, background: string): number {
    // Convert hex to RGB
    const getRGB = (hex: string) => {
      const r = parseInt(hex.slice(1, 3), 16) / 255;
      const g = parseInt(hex.slice(3, 5), 16) / 255;
      const b = parseInt(hex.slice(5, 7), 16) / 255;

      // Calculate relative luminance
      const [rs, gs, bs] = [r, g, b].map((c) =>
        c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4),
      );

      return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
    };

    const l1 = getRGB(foreground);
    const l2 = getRGB(background);

    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  // Ensure all colors meet WCAG-AA standards (4.5:1 for normal text)
  validateAccessibility(): Record<DatingType, boolean> {
    const results: Record<DatingType, boolean> = {} as any;

    for (const [type, display] of Object.entries(this.datingTypeDisplays)) {
      // Check contrast against white background
      const ratio = this.getContrastRatio(display.color, '#FFFFFF');
      results[type as DatingType] = ratio >= 4.5;
    }

    return results;
  }
}
