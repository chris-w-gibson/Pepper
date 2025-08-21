import type { FastifyPluginAsync } from 'fastify';
import { ShareablePersonaCardService } from '../services/shareable-persona-card.service';
import type { PersonaType, UserId } from '../db/types';

const personaCardRoutes: FastifyPluginAsync = async (fastify) => {
  // Generate a new persona card
  fastify.post<{
    Body: {
      theme?: string;
      includeQR?: boolean;
      customTagline?: string;
    };
    Reply: {
      card: {
        id: string;
        shareCode: string;
        imageUrl: string | null;
        qrData: string | null;
        theme: string;
        createdAt: string;
        expiresAt: string | null;
      };
    };
  }>(
    '/persona-cards/generate',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id as UserId;
      const { theme, includeQR, customTagline } = request.body;

      // Get user's current persona
      const user = await fastify.db
        .selectFrom('users')
        .select('persona_type')
        .where('id', '=', userId)
        .executeTakeFirst();

      if (!user?.persona_type || user.persona_type === 'undeclared') {
        throw fastify.httpErrors.badRequest('Complete the persona quiz first');
      }

      const card = await ShareablePersonaCardService.generateCard(fastify.db, {
        userId,
        personaType: user.persona_type as PersonaType,
        theme,
        includeQR,
        customTagline,
      });

      return {
        card: {
          id: card.id,
          shareCode: card.shareCode,
          imageUrl: card.imageUrl,
          qrData: card.qrData,
          theme: card.theme,
          createdAt: card.createdAt.toISOString(),
          expiresAt: card.expiresAt?.toISOString() || null,
        },
      };
    },
  );

  // Get user's persona cards
  fastify.get<{
    Querystring: { limit?: string };
    Reply: {
      cards: Array<{
        id: string;
        shareCode: string;
        imageUrl: string | null;
        theme: string;
        shareCount: number;
        referralCount: number;
        createdAt: string;
        expiresAt: string | null;
      }>;
    };
  }>(
    '/persona-cards/my-cards',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id as UserId;
      const limit = parseInt(request.query.limit || '10', 10);

      const cards = await ShareablePersonaCardService.getUserCards(fastify.db, userId, limit);

      return {
        cards: cards.map((card) => ({
          id: card.id,
          shareCode: card.shareCode,
          imageUrl: card.imageUrl,
          theme: card.theme,
          shareCount: card.shareCount,
          referralCount: card.referralCount,
          createdAt: card.createdAt.toISOString(),
          expiresAt: card.expiresAt?.toISOString() || null,
        })),
      };
    },
  );

  // Get persona card by share code
  fastify.get<{
    Params: { shareCode: string };
    Reply: {
      card: {
        id: string;
        userId: string;
        personaType: PersonaType;
        shareCode: string;
        imageUrl: string | null;
        theme: string;
        shareCount: number;
        createdAt: string;
      } | null;
    };
  }>('/persona-cards/shared/:shareCode', async (request, reply) => {
    const { shareCode } = request.params;

    const card = await ShareablePersonaCardService.getCardByShareCode(fastify.db, shareCode);

    if (!card) {
      return { card: null };
    }

    return {
      card: {
        id: card.id,
        userId: card.userId,
        personaType: card.personaType,
        shareCode: card.shareCode,
        imageUrl: card.imageUrl,
        theme: card.theme,
        shareCount: card.shareCount,
        createdAt: card.createdAt.toISOString(),
      },
    };
  });

  // Track card share
  fastify.post<{
    Body: {
      shareCode: string;
      platform: string;
      metadata?: Record<string, any>;
    };
    Reply: {
      tracked: boolean;
    };
  }>('/persona-cards/track-share', async (request, reply) => {
    const { shareCode, platform, metadata } = request.body;

    await ShareablePersonaCardService.trackShare(fastify.db, {
      shareCode,
      platform,
      metadata,
    });

    return { tracked: true };
  });

  // Track referral from card
  fastify.post<{
    Body: {
      shareCode: string;
      newUserId: string;
    };
    Reply: {
      tracked: boolean;
    };
  }>(
    '/persona-cards/track-referral',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const { shareCode, newUserId } = request.body;

      await ShareablePersonaCardService.trackReferral(fastify.db, shareCode, newUserId);

      return { tracked: true };
    },
  );

  // Regenerate card with new theme
  fastify.post<{
    Params: { cardId: string };
    Body: {
      newTheme?: string;
    };
    Reply: {
      card: {
        id: string;
        shareCode: string;
        imageUrl: string | null;
        theme: string;
        createdAt: string;
      };
    };
  }>(
    '/persona-cards/:cardId/regenerate',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id as UserId;
      const { cardId } = request.params;
      const { newTheme } = request.body;

      const card = await ShareablePersonaCardService.regenerateCard(
        fastify.db,
        userId,
        cardId,
        newTheme,
      );

      return {
        card: {
          id: card.id,
          shareCode: card.shareCode,
          imageUrl: card.imageUrl,
          theme: card.theme,
          createdAt: card.createdAt.toISOString(),
        },
      };
    },
  );

  // Get card statistics
  fastify.get<{
    Reply: {
      stats: {
        totalCards: number;
        totalShares: number;
        totalReferrals: number;
        topPerformingCard: {
          id: string;
          shareCode: string;
          shareCount: number;
          referralCount: number;
        } | null;
        sharesByPlatform: Record<string, number>;
      };
    };
  }>(
    '/persona-cards/stats',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id as UserId;

      const stats = await ShareablePersonaCardService.getCardStats(fastify.db, userId);

      return {
        stats: {
          totalCards: stats.totalCards,
          totalShares: stats.totalShares,
          totalReferrals: stats.totalReferrals,
          topPerformingCard: stats.topPerformingCard
            ? {
                id: stats.topPerformingCard.id,
                shareCode: stats.topPerformingCard.shareCode,
                shareCount: stats.topPerformingCard.shareCount,
                referralCount: stats.topPerformingCard.referralCount,
              }
            : null,
          sharesByPlatform: stats.sharesByPlatform,
        },
      };
    },
  );

  // Get persona colors for theming
  fastify.get<{
    Params: { personaType: string };
    Reply: {
      colors: {
        primary: string;
        secondary: string;
      };
    };
  }>('/persona-cards/colors/:personaType', async (request, reply) => {
    const { personaType } = request.params;

    const colors = ShareablePersonaCardService.getPersonaColors(personaType as PersonaType);

    return { colors };
  });
};

export default personaCardRoutes;
