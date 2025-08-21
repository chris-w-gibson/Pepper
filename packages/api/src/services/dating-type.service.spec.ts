import { describe, it, expect, beforeEach } from 'vitest';
import { DatingTypeService } from './dating-type.service';
import type { DatingType } from '@pepper/shared';

describe('DatingTypeService', () => {
  let service: DatingTypeService;

  beforeEach(() => {
    service = new DatingTypeService();
  });

  describe('getDatingTypeDisplay', () => {
    it('returns correct display info for each dating type', () => {
      const types: DatingType[] = ['Active', 'Sincere', 'Fun', 'Chill', 'Undeclared'];

      types.forEach((type) => {
        const display = service.getDatingTypeDisplay(type);

        expect(display.type).toBe(type);
        expect(display.label).toBe(type);
        expect(display.color).toBeTruthy();
        expect(display.backgroundColor).toBeTruthy();
        expect(display.icon).toBeTruthy();
        expect(display.description).toBeTruthy();
      });
    });

    it('returns neutral grey for Undeclared type', () => {
      const display = service.getDatingTypeDisplay('Undeclared');

      expect(display.color).toBe('#666666');
      expect(display.description).toBe('Set Yours');
    });
  });

  describe('getAllDatingTypeDisplays', () => {
    it('returns all dating type displays', () => {
      const displays = service.getAllDatingTypeDisplays();

      expect(displays).toHaveLength(5);
      expect(displays.map((d) => d.type)).toEqual([
        'Active',
        'Sincere',
        'Fun',
        'Chill',
        'Undeclared',
      ]);
    });
  });

  describe('getColorScheme', () => {
    it('returns appropriate color scheme for declared types', () => {
      const scheme = service.getColorScheme('Active');

      expect(scheme.primary).toBe('#0066CC');
      expect(scheme.secondary).toBe('#E6F2FF');
      expect(scheme.text).toBe('#0066CC');
      expect(scheme.border).toBe('#0066CC');
    });

    it('returns neutral colors for Undeclared type', () => {
      const scheme = service.getColorScheme('Undeclared');

      expect(scheme.primary).toBe('#666666');
      expect(scheme.text).toBe('#333333');
      expect(scheme.border).toBe('#CCCCCC');
    });
  });

  describe('getBadgeData', () => {
    it('returns badge data with label and icon', () => {
      const badge = service.getBadgeData('Fun');

      expect(badge.label).toBe('Fun');
      expect(badge.icon).toBe('🎉');
      expect(badge.color).toBe('#00994D');
      expect(badge.showPrompt).toBe(false);
    });

    it('shows prompt for Undeclared type', () => {
      const badge = service.getBadgeData('Undeclared');

      expect(badge.showPrompt).toBe(true);
    });
  });

  describe('getContrastRatio', () => {
    it('calculates correct contrast ratio', () => {
      // Black on white should have maximum contrast (21:1)
      const ratio = service.getContrastRatio('#000000', '#FFFFFF');
      expect(ratio).toBeCloseTo(21, 0);
    });

    it('returns 1 for identical colors', () => {
      const ratio = service.getContrastRatio('#666666', '#666666');
      expect(ratio).toBeCloseTo(1, 0);
    });
  });

  describe('validateAccessibility', () => {
    it('validates all dating type colors meet WCAG-AA standards', () => {
      const results = service.validateAccessibility();

      // All colors should meet 4.5:1 contrast ratio
      expect(results.Active).toBe(true);
      expect(results.Sincere).toBe(true);
      expect(results.Fun).toBe(true);
      expect(results.Chill).toBe(true);
      expect(results.Undeclared).toBe(true);
    });
  });
});
