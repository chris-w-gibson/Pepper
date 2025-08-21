import { describe, test, expect, vi, beforeEach } from 'vitest';
import { OCRService } from './ocr.service';
import axios from 'axios';
import type { UserId } from '@pepper/shared';

vi.mock('axios');
vi.mock('@aws-sdk/client-textract');

describe('OCRService', () => {
  let service: OCRService;
  const mockUserId = 'user123' as UserId;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(axios.get).mockResolvedValue({ data: Buffer.from('fake-image') });
  });

  describe('extractIDInformation', () => {
    test('extracts ID information with AWS Textract', async () => {
      service = new OCRService({ provider: 'aws-textract' });

      const mockTextractResponse = {
        Blocks: [
          { BlockType: 'LINE', Text: 'DRIVERS LICENSE', Confidence: 95 },
          { BlockType: 'LINE', Text: 'Name: John Doe', Confidence: 98 },
          { BlockType: 'LINE', Text: 'DOB: 01/15/1990', Confidence: 97 },
          { BlockType: 'LINE', Text: 'License #: D123456789', Confidence: 96 },
          { BlockType: 'LINE', Text: 'Expires: 01/15/2025', Confidence: 95 },
        ],
      };

      const mockSend = vi.fn().mockResolvedValue(mockTextractResponse);
      service['textractClient'] = { send: mockSend } as any;

      const result = await service.extractIDInformation('https://example.com/id.jpg');

      expect(result.documentType).toBe('drivers_license');
      expect(result.rawText).toContain('DRIVERS LICENSE');
      expect(result.confidence).toBeGreaterThan(0.9);
    });

    test('extracts ID information with Google Vision', async () => {
      service = new OCRService({
        provider: 'google-vision',
        apiKey: 'test-key',
      });

      const mockGoogleResponse = {
        data: {
          responses: [
            {
              fullTextAnnotation: {
                text: 'PASSPORT\nUnited States of America\nName: Jane Smith\nDate of Birth: 05/20/1985\nPassport No: 123456789\nExpiration: 12/31/2030',
              },
            },
          ],
        },
      };

      vi.mocked(axios.post).mockResolvedValue(mockGoogleResponse);

      const result = await service.extractIDInformation('https://example.com/passport.jpg');

      expect(result.documentType).toBe('passport');
      expect(result.rawText).toContain('PASSPORT');
      expect(result.rawText).toContain('Jane Smith');
    });

    test('handles Azure Form Recognizer response', async () => {
      service = new OCRService({
        provider: 'azure-form-recognizer',
        apiKey: 'test-key',
        apiEndpoint: 'https://test.cognitiveservices.azure.com',
      });

      // Mock initial analyze request
      vi.mocked(axios.post).mockResolvedValueOnce({
        headers: { 'operation-location': 'https://test.com/operation/123' },
      });

      // Mock polling result
      vi.mocked(axios.get).mockResolvedValueOnce({
        data: {
          status: 'succeeded',
          analyzeResult: {
            documents: [
              {
                docType: 'driver.license',
                confidence: 0.95,
                fields: {
                  Name: { content: 'Robert Johnson' },
                  DateOfBirth: { content: '1988-03-15' },
                  DocumentNumber: { content: 'DL987654321' },
                  DateOfExpiration: { content: '2026-03-15' },
                },
              },
            ],
            content: 'Full document text here',
          },
        },
      });

      const result = await service.extractIDInformation('https://example.com/dl.jpg');

      expect(result.documentType).toBe('drivers_license');
      expect(result.fullName).toBe('Robert Johnson');
      expect(result.dateOfBirth).toEqual(new Date('1988-03-15'));
      expect(result.documentNumber).toBe('DL987654321');
      expect(result.confidence).toBe(0.95);
    });
  });

  describe('verifyID', () => {
    test('successfully verifies matching ID', async () => {
      service = new OCRService({ provider: 'aws-textract' });

      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        innerJoin: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({
          date_of_birth: new Date('1990-01-15'),
          full_name: 'John Doe',
        }),
        insertInto: vi.fn().mockReturnThis(),
        values: vi.fn().mockReturnThis(),
        returning: vi.fn().mockReturnThis(),
        executeTakeFirstOrThrow: vi.fn().mockResolvedValue({
          id: 'verification123',
          created_at: new Date(),
        }),
      };

      // Mock extraction result
      const mockTextractResponse = {
        Blocks: [
          { BlockType: 'LINE', Text: 'Name: John Doe', Confidence: 98 },
          { BlockType: 'LINE', Text: 'DOB: 01/15/1990', Confidence: 97 },
          { BlockType: 'LINE', Text: 'Expires: 01/15/2025', Confidence: 95 },
        ],
      };

      const mockSend = vi.fn().mockResolvedValue(mockTextractResponse);
      service['textractClient'] = { send: mockSend } as any;

      const result = await service.verifyID(
        mockUserId,
        'https://example.com/id.jpg',
        mockDb as any,
      );

      expect(result.status).toBe('verified');
      expect(result.matchesProfile).toBe(true);
      expect(result.issues).toHaveLength(0);
    });

    test('fails verification for mismatched data', async () => {
      service = new OCRService({ provider: 'aws-textract' });

      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        innerJoin: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({
          date_of_birth: new Date('1985-05-20'),
          full_name: 'Jane Smith',
        }),
        insertInto: vi.fn().mockReturnThis(),
        values: vi.fn().mockReturnThis(),
        returning: vi.fn().mockReturnThis(),
        executeTakeFirstOrThrow: vi.fn().mockResolvedValue({
          id: 'verification456',
          created_at: new Date(),
        }),
      };

      // Mock extraction result with different data
      const mockTextractResponse = {
        Blocks: [
          { BlockType: 'LINE', Text: 'Name: John Doe', Confidence: 98 },
          { BlockType: 'LINE', Text: 'DOB: 01/15/1990', Confidence: 97 },
        ],
      };

      const mockSend = vi.fn().mockResolvedValue(mockTextractResponse);
      service['textractClient'] = { send: mockSend } as any;

      const result = await service.verifyID(
        mockUserId,
        'https://example.com/id.jpg',
        mockDb as any,
      );

      expect(result.status).toBe('failed');
      expect(result.matchesProfile).toBe(false);
      expect(result.issues).toContain('Name does not match profile');
      expect(result.issues).toContain('Date of birth does not match profile');
    });

    test('requires manual review for low confidence', async () => {
      service = new OCRService({ provider: 'aws-textract' });

      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        innerJoin: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({
          date_of_birth: new Date('1990-01-15'),
          full_name: 'John Doe',
        }),
        insertInto: vi.fn().mockReturnThis(),
        values: vi.fn().mockReturnThis(),
        returning: vi.fn().mockReturnThis(),
        executeTakeFirstOrThrow: vi.fn().mockResolvedValue({
          id: 'verification789',
          created_at: new Date(),
        }),
      };

      // Mock extraction result with low confidence
      const mockTextractResponse = {
        Blocks: [
          { BlockType: 'LINE', Text: 'Name: John Doe', Confidence: 65 },
          { BlockType: 'LINE', Text: 'DOB: 01/15/1990', Confidence: 60 },
        ],
      };

      const mockSend = vi.fn().mockResolvedValue(mockTextractResponse);
      service['textractClient'] = { send: mockSend } as any;

      const result = await service.verifyID(
        mockUserId,
        'https://example.com/id.jpg',
        mockDb as any,
      );

      expect(result.status).toBe('manual_review');
      expect(result.issues).toContain('Low confidence score');
    });
  });

  describe('string similarity', () => {
    test('calculates string similarity correctly', () => {
      service = new OCRService();

      const similarity1 = service['calculateStringSimilarity']('john doe', 'john doe');
      expect(similarity1).toBe(1.0);

      const similarity2 = service['calculateStringSimilarity']('john doe', 'jane doe');
      expect(similarity2).toBeGreaterThan(0.5);
      expect(similarity2).toBeLessThan(1.0);

      const similarity3 = service['calculateStringSimilarity']('abc', 'xyz');
      expect(similarity3).toBeLessThan(0.5);
    });
  });
});
