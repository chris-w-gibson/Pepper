import axios from 'axios';
import {
  TextractClient,
  AnalyzeDocumentCommand,
  type FeatureType,
  type Block,
} from '@aws-sdk/client-textract';
import { db } from '../db';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId } from '@pepper/shared';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface OCRProvider {
  provider: 'aws-textract' | 'google-vision' | 'azure-form-recognizer' | 'tesseract';
  apiKey?: string;
  apiEndpoint?: string;
  region?: string;
}

export interface IDExtractionResult {
  documentType?: 'drivers_license' | 'passport' | 'national_id';
  fullName?: string;
  firstName?: string;
  lastName?: string;
  dateOfBirth?: Date;
  documentNumber?: string;
  expirationDate?: Date;
  address?: string;
  issuingCountry?: string;
  issuingState?: string;
  confidence: number;
  rawText: string;
  extractedFields: Record<string, any>;
}

export interface IDVerificationResult {
  verificationId: string;
  userId: UserId;
  status: 'pending' | 'verified' | 'failed' | 'manual_review';
  extractedData: IDExtractionResult;
  matchesProfile: boolean;
  issues: string[];
  verifiedAt?: Date;
}

export class OCRService {
  private config: OCRProvider;
  private textractClient?: TextractClient;

  constructor(config?: Partial<OCRProvider>) {
    this.config = {
      provider: (process.env.OCR_PROVIDER as any) || 'aws-textract',
      region: process.env.AWS_REGION || 'us-east-1',
      ...config,
    };

    if (this.config.provider === 'aws-textract') {
      this.textractClient = new TextractClient({
        region: this.config.region,
        credentials: {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
        },
      });
    }
  }

  async extractIDInformation(documentImageUrl: string): Promise<IDExtractionResult> {
    switch (this.config.provider) {
      case 'aws-textract':
        return this.extractWithTextract(documentImageUrl);
      case 'google-vision':
        return this.extractWithGoogleVision(documentImageUrl);
      case 'azure-form-recognizer':
        return this.extractWithAzure(documentImageUrl);
      case 'tesseract':
        return this.extractWithTesseract(documentImageUrl);
      default:
        throw new Error(`Unsupported OCR provider: ${this.config.provider}`);
    }
  }

  private async extractWithTextract(documentImageUrl: string): Promise<IDExtractionResult> {
    if (!this.textractClient) {
      throw new Error('Textract client not initialized');
    }

    // Fetch image bytes
    const imageBytes = await this.fetchImageBytes(documentImageUrl);

    // Analyze document with ID analysis feature
    const command = new AnalyzeDocumentCommand({
      Document: { Bytes: imageBytes },
      FeatureTypes: ['FORMS', 'TABLES'] as FeatureType[],
    });

    const response = await this.textractClient.send(command);
    const blocks = response.Blocks || [];

    // Extract text and form data
    const extractedData = this.parseTextractBlocks(blocks);
    const idInfo = this.parseIDFields(extractedData);

    return {
      ...idInfo,
      confidence: this.calculateConfidence(blocks),
      rawText: extractedData.rawText,
      extractedFields: extractedData.fields,
    };
  }

  private parseTextractBlocks(blocks: Block[]): {
    rawText: string;
    fields: Record<string, string>;
  } {
    let rawText = '';
    const fields: Record<string, string> = {};

    // First pass: collect all text
    for (const block of blocks) {
      if (block.BlockType === 'LINE' && block.Text) {
        rawText += block.Text + '\n';
      }
    }

    // Second pass: extract key-value pairs
    const keyMap = new Map<string, Block>();
    const valueMap = new Map<string, Block>();

    for (const block of blocks) {
      if (block.BlockType === 'KEY_VALUE_SET') {
        if (block.EntityTypes?.includes('KEY')) {
          const keyBlock = this.findChildText(block, blocks);
          if (keyBlock) {
            keyMap.set(block.Id!, keyBlock);
          }
        } else if (block.EntityTypes?.includes('VALUE')) {
          valueMap.set(block.Id!, block);
        }
      }
    }

    // Match keys to values
    for (const [keyId, keyBlock] of keyMap) {
      const key = keyBlock.Text?.toLowerCase() || '';
      const parentBlock = blocks.find((b) => b.Id === keyId);
      const valueId = parentBlock?.Relationships?.find((r) => r.Type === 'VALUE')?.Ids?.[0];

      if (valueId) {
        const valueBlock = valueMap.get(valueId);
        const valueText = this.findChildText(valueBlock!, blocks)?.Text || '';
        fields[key] = valueText;
      }
    }

    return { rawText, fields };
  }

  private findChildText(block: Block, allBlocks: Block[]): Block | undefined {
    const childIds = block.Relationships?.find((r) => r.Type === 'CHILD')?.Ids || [];
    for (const childId of childIds) {
      const child = allBlocks.find((b) => b.Id === childId);
      if (child?.BlockType === 'WORD' || child?.BlockType === 'LINE') {
        return child;
      }
    }
    return undefined;
  }

  private parseIDFields(extractedData: {
    rawText: string;
    fields: Record<string, string>;
  }): Partial<IDExtractionResult> {
    const { rawText, fields } = extractedData;
    const result: Partial<IDExtractionResult> = {};

    // Detect document type
    if (rawText.toLowerCase().includes('driver') || rawText.toLowerCase().includes('license')) {
      result.documentType = 'drivers_license';
    } else if (rawText.toLowerCase().includes('passport')) {
      result.documentType = 'passport';
    } else if (rawText.toLowerCase().includes('national') && rawText.toLowerCase().includes('id')) {
      result.documentType = 'national_id';
    }

    // Extract common fields
    result.fullName = this.findFieldValue(fields, ['name', 'full name', 'nom', 'nombre']);
    result.firstName = this.findFieldValue(fields, ['first name', 'given name', 'prenom']);
    result.lastName = this.findFieldValue(fields, [
      'last name',
      'surname',
      'family name',
      'apellido',
    ]);

    // Parse date of birth
    const dobString = this.findFieldValue(fields, [
      'date of birth',
      'dob',
      'birth date',
      'fecha de nacimiento',
    ]);
    if (dobString) {
      result.dateOfBirth = this.parseDate(dobString);
    }

    // Document number
    result.documentNumber = this.findFieldValue(fields, [
      'license number',
      'document number',
      'passport number',
      'id number',
    ]);

    // Expiration date
    const expString = this.findFieldValue(fields, [
      'expiration',
      'expires',
      'exp date',
      'valid until',
    ]);
    if (expString) {
      result.expirationDate = this.parseDate(expString);
    }

    // Address
    result.address = this.findFieldValue(fields, ['address', 'addr', 'direccion']);

    // Issuing information
    result.issuingState = this.findFieldValue(fields, ['state', 'issued by', 'estado']);
    result.issuingCountry = this.findFieldValue(fields, ['country', 'nationality', 'pais']);

    return result;
  }

  private findFieldValue(
    fields: Record<string, string>,
    possibleKeys: string[],
  ): string | undefined {
    for (const key of possibleKeys) {
      for (const [fieldKey, value] of Object.entries(fields)) {
        if (fieldKey.includes(key)) {
          return value;
        }
      }
    }
    return undefined;
  }

  private parseDate(dateString: string): Date | undefined {
    // Try common date formats
    const formats = [
      /(\d{2})[\/\-](\d{2})[\/\-](\d{4})/, // MM/DD/YYYY or MM-DD-YYYY
      /(\d{4})[\/\-](\d{2})[\/\-](\d{2})/, // YYYY-MM-DD or YYYY/MM/DD
      /(\d{2})\s+(\w+)\s+(\d{4})/, // DD Month YYYY
    ];

    for (const format of formats) {
      const match = dateString.match(format);
      if (match) {
        try {
          return new Date(dateString);
        } catch {
          continue;
        }
      }
    }

    return undefined;
  }

  private calculateConfidence(blocks: Block[]): number {
    const confidences = blocks.filter((b) => b.Confidence !== undefined).map((b) => b.Confidence!);

    if (confidences.length === 0) return 0;

    return confidences.reduce((sum, conf) => sum + conf, 0) / confidences.length / 100;
  }

  private async extractWithGoogleVision(documentImageUrl: string): Promise<IDExtractionResult> {
    if (!this.config.apiKey) {
      throw new Error('Google Vision API key not configured');
    }

    const response = await axios.post(
      `https://vision.googleapis.com/v1/images:annotate?key=${this.config.apiKey}`,
      {
        requests: [
          {
            image: { source: { imageUri: documentImageUrl } },
            features: [{ type: 'DOCUMENT_TEXT_DETECTION' }],
          },
        ],
      },
    );

    const result = response.data.responses[0];
    const fullText = result.fullTextAnnotation?.text || '';

    // Simple field extraction from text
    const extractedFields = this.extractFieldsFromText(fullText);

    return {
      ...this.parseIDFields({ rawText: fullText, fields: extractedFields }),
      confidence: 0.8, // Google doesn't provide overall confidence
      rawText: fullText,
      extractedFields,
    };
  }

  private extractFieldsFromText(text: string): Record<string, string> {
    const fields: Record<string, string> = {};
    const lines = text.split('\n');

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      // Look for key-value patterns
      const colonMatch = line.match(/^([^:]+):\s*(.+)$/);
      if (colonMatch) {
        fields[colonMatch[1].toLowerCase().trim()] = colonMatch[2].trim();
      }
    }

    return fields;
  }

  private async extractWithAzure(documentImageUrl: string): Promise<IDExtractionResult> {
    if (!this.config.apiKey || !this.config.apiEndpoint) {
      throw new Error('Azure Form Recognizer not configured');
    }

    // Use prebuilt ID model
    const response = await axios.post(
      `${this.config.apiEndpoint}/formrecognizer/documentModels/prebuilt-idDocument:analyze?api-version=2023-07-31`,
      { urlSource: documentImageUrl },
      {
        headers: {
          'Ocp-Apim-Subscription-Key': this.config.apiKey,
          'Content-Type': 'application/json',
        },
      },
    );

    // Poll for result
    const operationLocation = response.headers['operation-location'];
    const result = await this.pollAzureResult(operationLocation);

    return this.parseAzureIDResult(result);
  }

  private async pollAzureResult(operationLocation: string): Promise<any> {
    let attempts = 0;
    const maxAttempts = 60;

    while (attempts < maxAttempts) {
      const response = await axios.get(operationLocation, {
        headers: {
          'Ocp-Apim-Subscription-Key': this.config.apiKey!,
        },
      });

      if (response.data.status === 'succeeded') {
        return response.data.analyzeResult;
      } else if (response.data.status === 'failed') {
        throw new Error('Azure Form Recognizer analysis failed');
      }

      await new Promise((resolve) => setTimeout(resolve, 1000));
      attempts++;
    }

    throw new Error('Azure Form Recognizer analysis timeout');
  }

  private parseAzureIDResult(result: any): IDExtractionResult {
    const document = result.documents?.[0];
    if (!document) {
      throw new Error('No ID document found');
    }

    const fields = document.fields || {};

    return {
      documentType: this.mapAzureDocType(document.docType),
      fullName: fields.Name?.content,
      firstName: fields.FirstName?.content,
      lastName: fields.LastName?.content,
      dateOfBirth: fields.DateOfBirth?.content ? new Date(fields.DateOfBirth.content) : undefined,
      documentNumber: fields.DocumentNumber?.content,
      expirationDate: fields.DateOfExpiration?.content
        ? new Date(fields.DateOfExpiration.content)
        : undefined,
      address: fields.Address?.content,
      issuingCountry: fields.CountryRegion?.content,
      issuingState: fields.Region?.content,
      confidence: document.confidence || 0,
      rawText: result.content || '',
      extractedFields: fields,
    };
  }

  private mapAzureDocType(docType: string): IDExtractionResult['documentType'] {
    if (docType.includes('driver')) return 'drivers_license';
    if (docType.includes('passport')) return 'passport';
    return 'national_id';
  }

  private async extractWithTesseract(documentImageUrl: string): Promise<IDExtractionResult> {
    // Tesseract would require server-side installation
    throw new Error('Tesseract OCR not implemented');
  }

  private async fetchImageBytes(imageUrl: string): Promise<Uint8Array> {
    const response = await axios.get(imageUrl, {
      responseType: 'arraybuffer',
    });
    return new Uint8Array(response.data);
  }

  async verifyID(
    userId: UserId,
    documentImageUrl: string,
    trx: KyselyDatabase = db,
  ): Promise<IDVerificationResult> {
    // Extract ID information
    const extractedData = await this.extractIDInformation(documentImageUrl);

    // Get user profile data
    const user = await trx
      .selectFrom('users')
      .innerJoin('profiles', 'users.id', 'profiles.user_id')
      .select([
        'users.date_of_birth',
        'profiles.full_name',
        'profiles.legal_first_name',
        'profiles.legal_last_name',
      ])
      .where('users.id', '=', userId)
      .executeTakeFirst();

    if (!user) {
      throw new Error('User not found');
    }

    // Verify extracted data matches profile
    const issues: string[] = [];
    let matchesProfile = true;

    // Check name match
    if (extractedData.fullName && user.full_name) {
      const similarity = this.calculateStringSimilarity(
        extractedData.fullName.toLowerCase(),
        user.full_name.toLowerCase(),
      );
      if (similarity < 0.8) {
        issues.push('Name does not match profile');
        matchesProfile = false;
      }
    }

    // Check date of birth
    if (extractedData.dateOfBirth && user.date_of_birth) {
      const extractedDOB = new Date(extractedData.dateOfBirth);
      const profileDOB = new Date(user.date_of_birth);

      if (extractedDOB.getTime() !== profileDOB.getTime()) {
        issues.push('Date of birth does not match profile');
        matchesProfile = false;
      }
    }

    // Check document expiration
    if (extractedData.expirationDate) {
      const expDate = new Date(extractedData.expirationDate);
      if (expDate < new Date()) {
        issues.push('Document is expired');
        matchesProfile = false;
      }
    }

    // Determine verification status
    let status: IDVerificationResult['status'] = 'verified';
    if (!matchesProfile) {
      status = 'failed';
    } else if (extractedData.confidence < 0.8) {
      status = 'manual_review';
      issues.push('Low confidence score');
    }

    // Store verification result
    const verification = await trx
      .insertInto('id_verifications')
      .values({
        user_id: userId,
        document_type: extractedData.documentType || 'national_id',
        document_url: documentImageUrl,
        extracted_data: extractedData as any,
        status,
        match_score: extractedData.confidence,
        issues: issues.join(', '),
      })
      .returning(['id', 'created_at'])
      .executeTakeFirstOrThrow();

    return {
      verificationId: verification.id,
      userId,
      status,
      extractedData,
      matchesProfile,
      issues,
      verifiedAt: status === 'verified' ? verification.created_at : undefined,
    };
  }

  private calculateStringSimilarity(str1: string, str2: string): number {
    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;

    if (longer.length === 0) {
      return 1.0;
    }

    const editDistance = this.getEditDistance(longer, shorter);
    return (longer.length - editDistance) / longer.length;
  }

  private getEditDistance(str1: string, str2: string): number {
    const matrix: number[][] = [];

    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1,
          );
        }
      }
    }

    return matrix[str2.length][str1.length];
  }
}
