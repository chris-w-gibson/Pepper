import type { FastifyPluginAsync } from 'fastify';
import { VerificationService } from '../services/verification.service';
import { OCRService } from '../services/ocr.service';
import type { UserId } from '@pepper/shared';
import {
  startVerificationSchema,
  processOCRSchema,
  processFaceMatchSchema,
  manualReviewSchema,
  type StartVerificationRequest,
  type ProcessOCRRequest,
  type ProcessFaceMatchRequest,
  type ManualReviewRequest,
  type VerificationStatusResponse,
  type PendingVerificationResponse,
} from '@pepper/api-types';

const verificationRoutes: FastifyPluginAsync = async (fastify) => {
  const verificationService = new VerificationService();
  const ocrService = new OCRService();

  // Start ID verification
  fastify.post<{ Body: StartVerificationRequest }>(
    '/verification/start',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: startVerificationSchema,
      },
    },
    async (request) => {
      const userId = request.user.id;

      // Check if user already has a verification
      const existingStatus = await verificationService.getVerificationStatus(userId);
      if (existingStatus.id && existingStatus.status !== 'rejected') {
        throw fastify.httpErrors.conflict('Verification already in progress or completed');
      }

      const verification = await verificationService.createVerification({
        userId,
        verificationType: request.body.verificationType,
        frontImageUrl: request.body.frontImageUrl,
        backImageUrl: request.body.backImageUrl,
        selfieImageUrl: request.body.selfieImageUrl,
      });

      return verification;
    },
  );

  // Get verification status
  fastify.get<{ Reply: VerificationStatusResponse }>(
    '/verification/status',
    {
      preHandler: [fastify.authenticate],
    },
    async (request) => {
      const userId = request.user.id;
      return await verificationService.getVerificationStatus(userId);
    },
  );

  // Process OCR results (internal endpoint)
  fastify.post<{ Body: ProcessOCRRequest }>(
    '/verification/process-ocr',
    {
      schema: {
        body: processOCRSchema,
      },
      // TODO: Add API key authentication for internal services
    },
    async (request) => {
      const { verificationId, ...ocrData } = request.body;

      await verificationService.processOCR(verificationId, {
        documentNumber: ocrData.documentNumber,
        fullName: ocrData.fullName,
        dateOfBirth: ocrData.dateOfBirth ? new Date(ocrData.dateOfBirth) : undefined,
        expiryDate: ocrData.expiryDate ? new Date(ocrData.expiryDate) : undefined,
        confidence: ocrData.confidence,
      });

      return { success: true };
    },
  );

  // Process face match results (internal endpoint)
  fastify.post<{ Body: ProcessFaceMatchRequest }>(
    '/verification/process-face-match',
    {
      schema: {
        body: processFaceMatchSchema,
      },
      // TODO: Add API key authentication for internal services
    },
    async (request) => {
      const { verificationId, ...faceMatchData } = request.body;

      await verificationService.processFaceMatch(verificationId, faceMatchData);

      return { success: true };
    },
  );

  // Get pending verifications (admin endpoint)
  fastify.get<{ Reply: { verifications: PendingVerificationResponse[] } }>(
    '/verification/pending',
    {
      preHandler: [fastify.authenticate],
      // TODO: Add admin role check
    },
    async () => {
      const verifications = await verificationService.getPendingVerifications();

      return {
        verifications: verifications.map((v) => ({
          ...v,
          createdAt: v.createdAt.toISOString(),
        })),
      };
    },
  );

  // Manual review (admin endpoint)
  fastify.post<{ Body: ManualReviewRequest }>(
    '/verification/review',
    {
      preHandler: [fastify.authenticate],
      schema: {
        body: manualReviewSchema,
      },
      // TODO: Add admin role check
    },
    async (request) => {
      const reviewerId = request.user.id;
      const { verificationId, approved, notes, rejectionReason } = request.body;

      await verificationService.manualReview(
        verificationId,
        reviewerId,
        approved,
        notes,
        rejectionReason,
      );

      return { success: true };
    },
  );

  // OCR-based ID verification
  fastify.post<{ Body: { documentImageUrl: string } }>(
    '/verification/ocr',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { documentImageUrl } = request.body;

      if (!documentImageUrl) {
        return reply.code(400).send({ error: 'Document image URL is required' });
      }

      try {
        const result = await ocrService.verifyID(userId, documentImageUrl);

        // Update user verification status if successful
        if (result.status === 'verified') {
          await fastify.db
            .updateTable('users')
            .set({
              id_verified: true,
              id_verified_at: new Date(),
            })
            .where('id', '=', userId)
            .execute();
        }

        return reply.send({
          verificationId: result.verificationId,
          status: result.status,
          matchesProfile: result.matchesProfile,
          issues: result.issues,
          extractedData: {
            documentType: result.extractedData.documentType,
            fullName: result.extractedData.fullName,
            dateOfBirth: result.extractedData.dateOfBirth?.toISOString(),
            expirationDate: result.extractedData.expirationDate?.toISOString(),
            confidence: result.extractedData.confidence,
          },
        });
      } catch (error) {
        fastify.log.error('OCR verification failed:', error);
        return reply.code(500).send({
          error: 'Failed to process document',
          message: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    },
  );

  // Get OCR extraction result
  fastify.post<{ Body: { documentImageUrl: string } }>(
    '/verification/ocr/extract',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const { documentImageUrl } = request.body;

      if (!documentImageUrl) {
        return reply.code(400).send({ error: 'Document image URL is required' });
      }

      try {
        const result = await ocrService.extractIDInformation(documentImageUrl);

        return reply.send({
          documentType: result.documentType,
          fullName: result.fullName,
          firstName: result.firstName,
          lastName: result.lastName,
          dateOfBirth: result.dateOfBirth?.toISOString(),
          documentNumber: result.documentNumber,
          expirationDate: result.expirationDate?.toISOString(),
          address: result.address,
          issuingCountry: result.issuingCountry,
          issuingState: result.issuingState,
          confidence: result.confidence,
          extractedFields: result.extractedFields,
        });
      } catch (error) {
        fastify.log.error('OCR extraction failed:', error);
        return reply.code(500).send({
          error: 'Failed to extract document information',
          message: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    },
  );
};

export default verificationRoutes;
