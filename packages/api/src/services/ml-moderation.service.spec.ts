import { describe, test, expect, vi, beforeEach } from 'vitest';
import { MLModerationService } from './ml-moderation.service';
import axios from 'axios';

vi.mock('axios');
vi.mock('@aws-sdk/client-rekognition');

describe('MLModerationService', () => {
  let service: MLModerationService;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(axios.get).mockResolvedValue({ data: Buffer.from('fake-image') });
  });

  describe('analyzePhoto', () => {
    test('analyzes photo with AWS Rekognition provider', async () => {
      service = new MLModerationService({ provider: 'aws-rekognition' });

      const mockRekognitionResponse = {
        ModerationLabels: [
          { Name: 'Suggestive', Confidence: 75 },
          { Name: 'Violence', Confidence: 20 },
        ],
      };

      const mockFaceResponse = {
        FaceDetails: [{ Confidence: 99.5 }],
      };

      const mockLabelsResponse = {
        Labels: [
          { Name: 'Person', Confidence: 95 },
          { Name: 'Selfie', Confidence: 88 },
        ],
      };

      // Mock Rekognition client
      const mockSend = vi
        .fn()
        .mockResolvedValueOnce(mockRekognitionResponse)
        .mockResolvedValueOnce(mockFaceResponse)
        .mockResolvedValueOnce(mockLabelsResponse);

      service['rekognitionClient'] = { send: mockSend } as any;

      const result = await service.analyzePhoto('https://example.com/photo.jpg');

      expect(result.provider).toBe('aws-rekognition');
      expect(result.faceCount).toBe(1);
      expect(result.labels).toContain('Person');
      expect(result.labels).toContain('Selfie');
      expect(result.moderationLabels).toHaveLength(2);
    });

    test('analyzes photo with Google Vision provider', async () => {
      service = new MLModerationService({
        provider: 'google-vision',
        apiKey: 'test-key',
      });

      const mockGoogleResponse = {
        data: {
          responses: [
            {
              safeSearchAnnotation: {
                adult: 'UNLIKELY',
                violence: 'VERY_UNLIKELY',
                racy: 'POSSIBLE',
              },
              faceAnnotations: [{ detectionConfidence: 0.95 }],
              labelAnnotations: [{ description: 'person' }, { description: 'indoor' }],
            },
          ],
        },
      };

      vi.mocked(axios.post).mockResolvedValue(mockGoogleResponse);

      const result = await service.analyzePhoto('https://example.com/photo.jpg');

      expect(result.provider).toBe('google-vision');
      expect(result.nudityScore).toBeLessThan(0.5);
      expect(result.violenceScore).toBeLessThan(0.2);
      expect(result.faceCount).toBe(1);
      expect(result.labels).toContain('person');
    });

    test('falls back to custom API when configured', async () => {
      service = new MLModerationService({
        provider: 'custom',
        apiEndpoint: 'https://custom-api.com/moderate',
      });

      const mockCustomResponse = {
        data: {
          nudityScore: 0.15,
          violenceScore: 0.05,
          explicitScore: 0.1,
          faceCount: 2,
          labels: ['portrait', 'group'],
        },
      };

      vi.mocked(axios.post).mockResolvedValue(mockCustomResponse);

      const result = await service.analyzePhoto('https://example.com/photo.jpg');

      expect(result.provider).toBe('custom');
      expect(result.nudityScore).toBe(0.15);
      expect(result.violenceScore).toBe(0.05);
      expect(result.faceCount).toBe(2);
    });
  });

  describe('isPhotoSafe', () => {
    beforeEach(() => {
      service = new MLModerationService({
        thresholds: {
          nudity: 0.8,
          violence: 0.8,
          explicit: 0.8,
        },
      });
    });

    test('returns true for safe photo', () => {
      const analysis = {
        provider: 'test',
        nudityScore: 0.2,
        violenceScore: 0.1,
        explicitScore: 0.3,
        faceCount: 1,
        labels: [],
      };

      expect(service.isPhotoSafe(analysis)).toBe(true);
    });

    test('returns false when nudity score exceeds threshold', () => {
      const analysis = {
        provider: 'test',
        nudityScore: 0.85,
        violenceScore: 0.1,
        explicitScore: 0.3,
        faceCount: 1,
        labels: [],
      };

      expect(service.isPhotoSafe(analysis)).toBe(false);
    });

    test('returns false when no face is detected', () => {
      const analysis = {
        provider: 'test',
        nudityScore: 0.2,
        violenceScore: 0.1,
        explicitScore: 0.3,
        faceCount: 0,
        labels: [],
      };

      expect(service.isPhotoSafe(analysis)).toBe(false);
    });
  });

  describe('batchAnalyzePhotos', () => {
    test('processes photos in batches', async () => {
      service = new MLModerationService({ provider: 'custom', apiEndpoint: 'test' });

      const mockResponse = {
        data: {
          nudityScore: 0.1,
          violenceScore: 0.1,
          explicitScore: 0.1,
          faceCount: 1,
          labels: [],
        },
      };

      vi.mocked(axios.post).mockResolvedValue(mockResponse);

      const photoUrls = Array(12).fill('https://example.com/photo.jpg');
      const results = await service.batchAnalyzePhotos(photoUrls);

      expect(results).toHaveLength(12);
      // Should have been called 12 times (once per photo)
      expect(axios.post).toHaveBeenCalledTimes(12);
    });
  });
});
