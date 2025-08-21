import type { FastifyPluginAsync } from 'fastify';
import { EngagementCopyGeneratorService } from '../services/engagement-copy-generator.service';
import { PersonaMatchBoostService } from '../services/persona-match-boost.service';
import type { PersonaType, UserId } from '../db/types';

const personaEngagementRoutes: FastifyPluginAsync = async (fastify) => {
  // Get engagement copy for user's persona
  fastify.get<{
    Querystring: {
      context: string;
      mood?: string;
    };
    Reply: {
      copy: {
        id: string;
        text: string;
        context: string;
        mood: string | null;
        usageCount: number;
        effectivenessScore: number | null;
      };
      alternativeCopies: Array<{
        id: string;
        text: string;
        usageCount: number;
        effectivenessScore: number | null;
      }>;
    };
  }>(
    '/persona-engagement/copy',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id as UserId;
      const { context, mood } = request.query;

      // Get user's persona
      const user = await fastify.db
        .selectFrom('users')
        .select('persona_type')
        .where('id', '=', userId)
        .executeTakeFirst();

      if (!user?.persona_type || user.persona_type === 'undeclared') {
        throw fastify.httpErrors.badRequest('Complete the persona quiz first');
      }

      const result = await EngagementCopyGeneratorService.generateCopy(fastify.db, {
        userId,
        personaType: user.persona_type as PersonaType,
        context,
        mood: mood || null,
      });

      const alternatives = await EngagementCopyGeneratorService.getAlternativeCopies(
        fastify.db,
        user.persona_type as PersonaType,
        context,
        result.copy.id,
        3,
      );

      return {
        copy: {
          id: result.copy.id,
          text: result.copy.text,
          context: result.copy.context,
          mood: result.copy.mood,
          usageCount: result.copy.usageCount,
          effectivenessScore: result.copy.effectivenessScore,
        },
        alternativeCopies: alternatives.map((alt) => ({
          id: alt.id,
          text: alt.text,
          usageCount: alt.usageCount,
          effectivenessScore: alt.effectivenessScore,
        })),
      };
    },
  );

  // Report copy effectiveness
  fastify.post<{
    Body: {
      copyId: string;
      effectiveness: 'positive' | 'negative' | 'neutral';
      metadata?: Record<string, any>;
    };
    Reply: {
      recorded: boolean;
      newEffectivenessScore: number;
    };
  }>(
    '/persona-engagement/copy-feedback',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id as UserId;
      const { copyId, effectiveness, metadata } = request.body;

      const result = await EngagementCopyGeneratorService.recordEffectiveness(fastify.db, {
        copyId,
        userId,
        effectiveness,
        metadata,
      });

      return {
        recorded: true,
        newEffectivenessScore: result.newEffectivenessScore,
      };
    },
  );

  // Get copy performance analytics
  fastify.get<{
    Querystring: {
      context?: string;
      timeframe?: string;
    };
    Reply: {
      analytics: {
        totalCopiesUsed: number;
        averageEffectiveness: number;
        topPerformingCopy: {
          text: string;
          effectivenessScore: number;
          usageCount: number;
        } | null;
        effectivenessByContext: Record<string, number>;
        optimizationSuggestions: string[];
      };
    };
  }>(
    '/persona-engagement/analytics',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id as UserId;
      const { context, timeframe } = request.query;

      // Get user's persona
      const user = await fastify.db
        .selectFrom('users')
        .select('persona_type')
        .where('id', '=', userId)
        .executeTakeFirst();

      if (!user?.persona_type || user.persona_type === 'undeclared') {
        throw fastify.httpErrors.badRequest('Complete the persona quiz first');
      }

      const analytics = await EngagementCopyGeneratorService.getAnalytics(
        fastify.db,
        user.persona_type as PersonaType,
        {
          context: context || null,
          timeframe: timeframe || '30d',
        },
      );

      return { analytics };
    },
  );

  // Calculate compatibility with another user
  fastify.post<{
    Body: {
      otherUserId: string;
      baseBoost?: number;
      distance?: number;
    };
    Reply: {
      compatibility: {
        score: number;
        boost: number;
        reason: string;
        insights: Record<string, any>;
        improvementTips: string[];
      };
    };
  }>(
    '/persona-engagement/compatibility',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id as UserId;
      const { otherUserId, baseBoost = 10, distance = 5 } = request.body;

      // Get both users' personas
      const users = await fastify.db
        .selectFrom('users')
        .select(['id', 'persona_type'])
        .where('id', 'in', [userId, otherUserId])
        .execute();

      const userPersonas = new Map(users.map((u) => [u.id, u.persona_type as PersonaType]));

      const userPersona = userPersonas.get(userId);
      const otherPersona = userPersonas.get(otherUserId);

      if (
        !userPersona ||
        !otherPersona ||
        userPersona === 'undeclared' ||
        otherPersona === 'undeclared'
      ) {
        throw fastify.httpErrors.badRequest('Both users must complete persona quiz');
      }

      const compatibility = PersonaMatchBoostService.calculateDynamicCompatibility(
        userPersona,
        otherPersona,
      );

      const boost = PersonaMatchBoostService.calculatePersonaBoost(
        compatibility.score,
        baseBoost,
        distance,
        {
          enablePersonaBoost: true,
          maxBoostMultiplier: 1.5,
          distanceDecayFactor: 0.1,
          personalityWeight: 0.3,
        },
      );

      const reason = PersonaMatchBoostService.generateCompatibilityReason(
        userPersona,
        otherPersona,
        compatibility.score,
      );

      const improvementTips = PersonaMatchBoostService.generateImprovementTips(
        userPersona,
        otherPersona,
      );

      return {
        compatibility: {
          score: compatibility.score,
          boost,
          reason,
          insights: compatibility.insights,
          improvementTips,
        },
      };
    },
  );

  // Record match success for learning
  fastify.post<{
    Body: {
      otherUserId: string;
      matchSuccess: boolean;
      conversationQuality: number;
      meetingSuccess?: boolean;
    };
    Reply: {
      recorded: boolean;
      successScore: number;
      insights: Record<string, any>;
    };
  }>(
    '/persona-engagement/match-feedback',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id as UserId;
      const { otherUserId, matchSuccess, conversationQuality, meetingSuccess } = request.body;

      const result = PersonaMatchBoostService.calculateSuccessScore(
        matchSuccess,
        conversationQuality,
        meetingSuccess,
      );

      // In a real implementation, you'd store this feedback in the database
      // for learning and improving compatibility calculations

      return {
        recorded: true,
        successScore: result.score,
        insights: result.insights,
      };
    },
  );

  // Get persona-based discovery recommendations
  fastify.get<{
    Querystring: {
      limit?: string;
      includeReasons?: string;
    };
    Reply: {
      recommendations: Array<{
        userId: string;
        personaType: PersonaType;
        compatibilityScore: number;
        boost: number;
        reason?: string;
        distance?: number;
      }>;
    };
  }>(
    '/persona-engagement/discovery-boost',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id as UserId;
      const limit = parseInt(request.query.limit || '20', 10);
      const includeReasons = request.query.includeReasons === 'true';

      // Get user's persona
      const user = await fastify.db
        .selectFrom('users')
        .select('persona_type')
        .where('id', '=', userId)
        .executeTakeFirst();

      if (!user?.persona_type || user.persona_type === 'undeclared') {
        throw fastify.httpErrors.badRequest('Complete the persona quiz first');
      }

      // Get other users with persona types (simplified for demo)
      const otherUsers = await fastify.db
        .selectFrom('users')
        .select(['id', 'persona_type'])
        .where('id', '!=', userId)
        .where('persona_type', '!=', 'undeclared')
        .limit(limit * 2) // Get more to filter and rank
        .execute();

      const recommendations = otherUsers
        .map((otherUser) => {
          const compatibility = PersonaMatchBoostService.calculateDynamicCompatibility(
            user.persona_type as PersonaType,
            otherUser.persona_type as PersonaType,
          );

          const boost = PersonaMatchBoostService.calculatePersonaBoost(
            compatibility.score,
            10, // base boost
            Math.random() * 20, // random distance for demo
            {
              enablePersonaBoost: true,
              maxBoostMultiplier: 1.5,
              distanceDecayFactor: 0.1,
              personalityWeight: 0.3,
            },
          );

          return {
            userId: otherUser.id,
            personaType: otherUser.persona_type as PersonaType,
            compatibilityScore: compatibility.score,
            boost,
            reason: includeReasons
              ? PersonaMatchBoostService.generateCompatibilityReason(
                  user.persona_type as PersonaType,
                  otherUser.persona_type as PersonaType,
                  compatibility.score,
                )
              : undefined,
            distance: Math.random() * 20, // random for demo
          };
        })
        .sort((a, b) => b.compatibilityScore - a.compatibilityScore)
        .slice(0, limit);

      return { recommendations };
    },
  );
};

export default personaEngagementRoutes;
