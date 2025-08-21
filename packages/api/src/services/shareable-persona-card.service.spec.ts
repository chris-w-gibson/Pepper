import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { ShareablePersonaCardService } from './shareable-persona-card.service';
import type { PersonaType } from '../db/types';

describe('ShareablePersonaCardService', () => {
  describe('generateShareCode', () => {
    test('generates codes of correct length', () => {
      const code = ShareablePersonaCardService.generateShareCode();
      expect(code).toHaveLength(8);
    });

    test('generates unique codes', () => {
      const codes = new Set();
      for (let i = 0; i < 1000; i++) {
        codes.add(ShareablePersonaCardService.generateShareCode());
      }
      expect(codes.size).toBeGreaterThan(990); // Should be very high uniqueness
    });

    test('uses only valid characters', () => {
      const validChars = /^[A-Z0-9]+$/;
      for (let i = 0; i < 100; i++) {
        const code = ShareablePersonaCardService.generateShareCode();
        expect(code).toMatch(validChars);
      }
    });
  });

  describe('generateQRData', () => {
    test('generates valid URL format', () => {
      const qrData = ShareablePersonaCardService.generateQRData('ABC123', 'thrill_chaser');

      expect(qrData).toContain('/persona/ABC123');
      expect(qrData).toContain('type=thrill_chaser');
      expect(() => new URL(qrData)).not.toThrow();
    });

    test('includes share code and persona type', () => {
      const shareCode = 'TEST1234';
      const personaType = 'focus_flame';
      const qrData = ShareablePersonaCardService.generateQRData(shareCode, personaType);

      expect(qrData).toContain(shareCode);
      expect(qrData).toContain(personaType);
    });

    test('uses environment base URL when available', () => {
      const originalEnv = process.env.APP_BASE_URL;
      process.env.APP_BASE_URL = 'https://custom.pepper.com';

      const qrData = ShareablePersonaCardService.generateQRData('TEST', 'spark_connector');

      expect(qrData).toContain('https://custom.pepper.com');

      process.env.APP_BASE_URL = originalEnv;
    });
  });

  describe('getPersonaColors', () => {
    const personas: PersonaType[] = [
      'thrill_chaser',
      'focus_flame',
      'spark_connector',
      'easy_breezy',
      'steady_anchor',
      'plan_flare',
      'undeclared',
    ];

    test.each(personas)('returns colors for %s', (persona) => {
      const colors = ShareablePersonaCardService.getPersonaColors(persona);

      expect(colors).toHaveProperty('primary');
      expect(colors).toHaveProperty('secondary');
      expect(colors.primary).toMatch(/^#[0-9A-F]{6}$/i);
      expect(colors.secondary).toMatch(/^#[0-9A-F]{6}$/i);
    });

    test('different personas have different colors', () => {
      const colorSets = new Set();

      personas.forEach((persona) => {
        const colors = ShareablePersonaCardService.getPersonaColors(persona);
        colorSets.add(`${colors.primary}-${colors.secondary}`);
      });

      expect(colorSets.size).toBe(personas.length);
    });

    test('primary and secondary colors are different', () => {
      personas.forEach((persona) => {
        const colors = ShareablePersonaCardService.getPersonaColors(persona);
        expect(colors.primary).not.toBe(colors.secondary);
      });
    });
  });

  describe('generateCardImage', () => {
    test('returns valid URL format', async () => {
      const cardData = {
        persona_type: 'thrill_chaser',
        card_theme: 'default',
      };

      const imageUrl = await ShareablePersonaCardService.generateCardImage(cardData);

      expect(imageUrl).toContain('https://');
      expect(imageUrl).toContain('persona-cards');
      expect(imageUrl).toContain('.png');
    });

    test('includes persona type in URL', async () => {
      const cardData = {
        persona_type: 'focus_flame',
        card_theme: 'neon',
      };

      const imageUrl = await ShareablePersonaCardService.generateCardImage(cardData);

      expect(imageUrl).toContain('focus_flame');
    });

    test('includes theme in URL', async () => {
      const cardData = {
        persona_type: 'spark_connector',
        card_theme: 'vintage',
      };

      const imageUrl = await ShareablePersonaCardService.generateCardImage(cardData);

      expect(imageUrl).toContain('vintage');
    });

    test('generates unique URLs for different calls', async () => {
      const cardData = {
        persona_type: 'easy_breezy',
        card_theme: 'default',
      };

      const url1 = await ShareablePersonaCardService.generateCardImage(cardData);
      // Small delay to ensure different timestamp
      await new Promise((resolve) => setTimeout(resolve, 1));
      const url2 = await ShareablePersonaCardService.generateCardImage(cardData);

      expect(url1).not.toBe(url2);
    });
  });

  describe('properties', () => {
    test('share code generation always produces valid format', () => {
      fc.assert(
        fc.property(fc.constant(null), () => {
          const code = ShareablePersonaCardService.generateShareCode();
          expect(code).toHaveLength(8);
          expect(code).toMatch(/^[A-Z0-9]+$/);
        }),
      );
    });

    test('QR data generation always produces valid URLs', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 20 }).filter((s) => /^[A-Z0-9]+$/.test(s)),
          fc.constantFrom(
            'thrill_chaser',
            'focus_flame',
            'spark_connector',
            'easy_breezy',
            'steady_anchor',
            'plan_flare',
            'undeclared',
          ) as fc.Arbitrary<PersonaType>,
          (shareCode, personaType) => {
            const qrData = ShareablePersonaCardService.generateQRData(shareCode, personaType);
            expect(() => new URL(qrData)).not.toThrow();
            expect(qrData).toContain(shareCode);
            expect(qrData).toContain(personaType);
          },
        ),
      );
    });

    test('color generation always returns valid hex colors', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(
            'thrill_chaser',
            'focus_flame',
            'spark_connector',
            'easy_breezy',
            'steady_anchor',
            'plan_flare',
            'undeclared',
          ) as fc.Arbitrary<PersonaType>,
          (personaType) => {
            const colors = ShareablePersonaCardService.getPersonaColors(personaType);
            expect(colors.primary).toMatch(/^#[0-9A-F]{6}$/i);
            expect(colors.secondary).toMatch(/^#[0-9A-F]{6}$/i);
            expect(colors.primary).not.toBe(colors.secondary);
          },
        ),
      );
    });

    test('image URL generation produces consistent format', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(
            'thrill_chaser',
            'focus_flame',
            'spark_connector',
            'easy_breezy',
            'steady_anchor',
            'plan_flare',
            'undeclared',
          ) as fc.Arbitrary<PersonaType>,
          fc.string({ minLength: 1, maxLength: 20 }),
          async (personaType, theme) => {
            const cardData = {
              persona_type: personaType,
              card_theme: theme,
            };

            const imageUrl = await ShareablePersonaCardService.generateCardImage(cardData);

            expect(imageUrl).toContain('https://');
            expect(imageUrl).toContain('persona-cards');
            expect(imageUrl).toContain('.png');
            expect(imageUrl).toContain(personaType);
          },
        ),
      );
    });

    test('share code uniqueness over multiple generations', () => {
      const codes = new Set<string>();
      const iterations = 1000;

      for (let i = 0; i < iterations; i++) {
        const code = ShareablePersonaCardService.generateShareCode();
        expect(codes.has(code)).toBe(false);
        codes.add(code);
      }

      expect(codes.size).toBe(iterations);
    });

    test('QR data is deterministic for same inputs', () => {
      fc.assert(
        fc.property(
          fc.string({ minLength: 1, maxLength: 20 }),
          fc.constantFrom(
            'thrill_chaser',
            'focus_flame',
            'spark_connector',
            'easy_breezy',
            'steady_anchor',
            'plan_flare',
            'undeclared',
          ) as fc.Arbitrary<PersonaType>,
          (shareCode, personaType) => {
            const qrData1 = ShareablePersonaCardService.generateQRData(shareCode, personaType);
            const qrData2 = ShareablePersonaCardService.generateQRData(shareCode, personaType);
            expect(qrData1).toBe(qrData2);
          },
        ),
      );
    });

    test('persona colors are deterministic', () => {
      fc.assert(
        fc.property(
          fc.constantFrom(
            'thrill_chaser',
            'focus_flame',
            'spark_connector',
            'easy_breezy',
            'steady_anchor',
            'plan_flare',
            'undeclared',
          ) as fc.Arbitrary<PersonaType>,
          (personaType) => {
            const colors1 = ShareablePersonaCardService.getPersonaColors(personaType);
            const colors2 = ShareablePersonaCardService.getPersonaColors(personaType);
            expect(colors1).toEqual(colors2);
          },
        ),
      );
    });
  });
});
