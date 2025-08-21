import axios from 'axios';
import {
  RekognitionClient,
  DetectModerationLabelsCommand,
  DetectFacesCommand,
  DetectLabelsCommand,
  type ModerationLabel,
} from '@aws-sdk/client-rekognition';
import type { PhotoAnalysisResult } from './photo-moderation.service';

export interface MLModerationConfig {
  provider: 'aws-rekognition' | 'google-vision' | 'azure-content-moderator' | 'custom';
  apiKey?: string;
  apiEndpoint?: string;
  region?: string;
  thresholds?: {
    nudity: number;
    violence: number;
    explicit: number;
  };
}

export class MLModerationService {
  private config: MLModerationConfig;
  private rekognitionClient?: RekognitionClient;

  constructor(config?: Partial<MLModerationConfig>) {
    this.config = {
      provider: (process.env.ML_MODERATION_PROVIDER as any) || 'aws-rekognition',
      region: process.env.AWS_REGION || 'us-east-1',
      thresholds: {
        nudity: 0.8,
        violence: 0.8,
        explicit: 0.8,
      },
      ...config,
    };

    if (this.config.provider === 'aws-rekognition') {
      this.rekognitionClient = new RekognitionClient({
        region: this.config.region,
        credentials: {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
        },
      });
    }
  }

  async analyzePhoto(photoUrl: string): Promise<PhotoAnalysisResult> {
    switch (this.config.provider) {
      case 'aws-rekognition':
        return this.analyzeWithRekognition(photoUrl);
      case 'google-vision':
        return this.analyzeWithGoogleVision(photoUrl);
      case 'azure-content-moderator':
        return this.analyzeWithAzure(photoUrl);
      case 'custom':
        return this.analyzeWithCustomAPI(photoUrl);
      default:
        throw new Error(`Unsupported ML provider: ${this.config.provider}`);
    }
  }

  private async analyzeWithRekognition(photoUrl: string): Promise<PhotoAnalysisResult> {
    if (!this.rekognitionClient) {
      throw new Error('Rekognition client not initialized');
    }

    // Fetch image bytes from URL
    const imageBytes = await this.fetchImageBytes(photoUrl);

    // Run moderation labels detection
    const moderationCommand = new DetectModerationLabelsCommand({
      Image: { Bytes: imageBytes },
      MinConfidence: 50,
    });

    // Run face detection
    const faceCommand = new DetectFacesCommand({
      Image: { Bytes: imageBytes },
    });

    // Run general labels detection
    const labelsCommand = new DetectLabelsCommand({
      Image: { Bytes: imageBytes },
      MaxLabels: 10,
      MinConfidence: 70,
    });

    const [moderationResult, faceResult, labelsResult] = await Promise.all([
      this.rekognitionClient.send(moderationCommand),
      this.rekognitionClient.send(faceCommand),
      this.rekognitionClient.send(labelsCommand),
    ]);

    // Calculate scores from moderation labels
    const scores = this.calculateScoresFromLabels(moderationResult.ModerationLabels || []);

    return {
      provider: 'aws-rekognition',
      nudityScore: scores.nudity,
      violenceScore: scores.violence,
      explicitScore: scores.explicit,
      faceCount: faceResult.FaceDetails?.length || 0,
      labels: labelsResult.Labels?.map((l) => l.Name || '').filter(Boolean) || [],
      moderationLabels:
        moderationResult.ModerationLabels?.map((label) => ({
          name: label.Name || '',
          confidence: label.Confidence || 0,
        })) || [],
    };
  }

  private async analyzeWithGoogleVision(photoUrl: string): Promise<PhotoAnalysisResult> {
    if (!this.config.apiKey) {
      throw new Error('Google Vision API key not configured');
    }

    const response = await axios.post(
      `https://vision.googleapis.com/v1/images:annotate?key=${this.config.apiKey}`,
      {
        requests: [
          {
            image: { source: { imageUri: photoUrl } },
            features: [
              { type: 'SAFE_SEARCH_DETECTION' },
              { type: 'FACE_DETECTION', maxResults: 10 },
              { type: 'LABEL_DETECTION', maxResults: 10 },
            ],
          },
        ],
      },
    );

    const result = response.data.responses[0];
    const safeSearch = result.safeSearchAnnotation || {};
    const faces = result.faceAnnotations || [];
    const labels = result.labelAnnotations || [];

    return {
      provider: 'google-vision',
      nudityScore: this.convertGoogleLikelihood(safeSearch.adult),
      violenceScore: this.convertGoogleLikelihood(safeSearch.violence),
      explicitScore: Math.max(
        this.convertGoogleLikelihood(safeSearch.racy),
        this.convertGoogleLikelihood(safeSearch.adult),
      ),
      faceCount: faces.length,
      labels: labels.map((l: any) => l.description),
      moderationLabels: Object.entries(safeSearch).map(([key, value]) => ({
        name: key,
        confidence: this.convertGoogleLikelihood(value as string) * 100,
      })),
    };
  }

  private async analyzeWithAzure(photoUrl: string): Promise<PhotoAnalysisResult> {
    if (!this.config.apiKey || !this.config.apiEndpoint) {
      throw new Error('Azure Content Moderator not configured');
    }

    const response = await axios.post(
      `${this.config.apiEndpoint}/contentmoderator/moderate/v1.0/ProcessImage/Evaluate`,
      { DataRepresentation: 'URL', Value: photoUrl },
      {
        headers: {
          'Ocp-Apim-Subscription-Key': this.config.apiKey,
          'Content-Type': 'application/json',
        },
      },
    );

    const result = response.data;

    return {
      provider: 'azure-content-moderator',
      nudityScore: result.IsImageAdultClassified ? result.AdultClassificationScore : 0,
      violenceScore: 0, // Azure doesn't provide violence scores
      explicitScore: result.IsImageRacyClassified ? result.RacyClassificationScore : 0,
      faceCount: 0, // Would need separate Face API call
      labels: [],
      moderationLabels: [
        { name: 'adult', confidence: result.AdultClassificationScore * 100 },
        { name: 'racy', confidence: result.RacyClassificationScore * 100 },
      ],
    };
  }

  private async analyzeWithCustomAPI(photoUrl: string): Promise<PhotoAnalysisResult> {
    if (!this.config.apiEndpoint) {
      throw new Error('Custom API endpoint not configured');
    }

    const response = await axios.post(
      this.config.apiEndpoint,
      { imageUrl: photoUrl },
      {
        headers: this.config.apiKey
          ? {
              Authorization: `Bearer ${this.config.apiKey}`,
            }
          : undefined,
      },
    );

    // Assume custom API returns a compatible format
    return {
      provider: 'custom',
      ...response.data,
    };
  }

  private async fetchImageBytes(photoUrl: string): Promise<Uint8Array> {
    const response = await axios.get(photoUrl, {
      responseType: 'arraybuffer',
    });
    return new Uint8Array(response.data);
  }

  private calculateScoresFromLabels(labels: ModerationLabel[]): {
    nudity: number;
    violence: number;
    explicit: number;
  } {
    let nudity = 0;
    let violence = 0;
    let explicit = 0;

    for (const label of labels) {
      const confidence = (label.Confidence || 0) / 100;
      const name = label.Name?.toLowerCase() || '';

      // Nudity-related labels
      if (
        name.includes('nudity') ||
        name.includes('nude') ||
        name.includes('explicit nudity') ||
        name.includes('graphic nudity')
      ) {
        nudity = Math.max(nudity, confidence);
      }

      // Violence-related labels
      if (
        name.includes('violence') ||
        name.includes('gore') ||
        name.includes('blood') ||
        name.includes('injury')
      ) {
        violence = Math.max(violence, confidence);
      }

      // Explicit content labels
      if (name.includes('sexual') || name.includes('suggestive') || name.includes('explicit')) {
        explicit = Math.max(explicit, confidence);
      }
    }

    return { nudity, violence, explicit };
  }

  private convertGoogleLikelihood(likelihood: string): number {
    const map: Record<string, number> = {
      VERY_UNLIKELY: 0.1,
      UNLIKELY: 0.25,
      POSSIBLE: 0.5,
      LIKELY: 0.75,
      VERY_LIKELY: 0.9,
    };
    return map[likelihood] || 0;
  }

  async batchAnalyzePhotos(photoUrls: string[]): Promise<PhotoAnalysisResult[]> {
    // Process in batches to avoid rate limits
    const batchSize = 5;
    const results: PhotoAnalysisResult[] = [];

    for (let i = 0; i < photoUrls.length; i += batchSize) {
      const batch = photoUrls.slice(i, i + batchSize);
      const batchResults = await Promise.all(batch.map((url) => this.analyzePhoto(url)));
      results.push(...batchResults);
    }

    return results;
  }

  isPhotoSafe(analysis: PhotoAnalysisResult): boolean {
    const thresholds = this.config.thresholds!;
    return (
      analysis.nudityScore < thresholds.nudity &&
      analysis.violenceScore < thresholds.violence &&
      analysis.explicitScore < thresholds.explicit &&
      analysis.faceCount > 0 // Must have at least one face
    );
  }
}
