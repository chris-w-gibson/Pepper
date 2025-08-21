import { FastifyPluginAsync } from 'fastify';
import { DatingTypeService } from '../services/dating-type.service';
import type { DatingType } from '@pepper/shared';
import { db } from '../db';

const datingTypeService = new DatingTypeService();

interface DatingTypeDisplayResponse {
  display: {
    type: DatingType;
    label: string;
    color: string;
    backgroundColor: string;
    icon: string;
    description: string;
    colorScheme: {
      primary: string;
      secondary: string;
      text: string;
      border: string;
    };
  };
  isUndeclared: boolean;
  promptAction?: string;
}

const datingTypeDisplayRoutes: FastifyPluginAsync = async (fastify) => {
  // Get dating type display for a specific user (AC1: Badge in profile header and mini-cards)
  fastify.get<{
    Params: { userId: string };
    Reply: DatingTypeDisplayResponse;
  }>('/user/:userId', async (request, reply) => {
    const { userId } = request.params;

    const user = await db
      .selectFrom('users')
      .select(['dating_type'])
      .where('id', '=', userId)
      .executeTakeFirst();

    if (!user) {
      throw fastify.httpErrors.notFound('User not found');
    }

    const display = datingTypeService.getDatingTypeDisplay(user.dating_type);
    const colorScheme = datingTypeService.getColorScheme(user.dating_type);

    return reply.send({
      display: {
        ...display,
        colorScheme,
      },
      isUndeclared: user.dating_type === 'Undeclared',
      promptAction: user.dating_type === 'Undeclared' ? '/quiz/start' : undefined,
    });
  });

  // Get badge data for multiple users (for list views)
  fastify.post<{
    Body: { userIds: string[] };
    Reply: Record<string, DatingTypeDisplayResponse>;
  }>('/users/badges', async (request, reply) => {
    const { userIds } = request.body;

    if (!userIds || userIds.length === 0) {
      throw fastify.httpErrors.badRequest('userIds required');
    }

    if (userIds.length > 100) {
      throw fastify.httpErrors.badRequest('Maximum 100 users at a time');
    }

    const users = await db
      .selectFrom('users')
      .select(['id', 'dating_type'])
      .where('id', 'in', userIds)
      .execute();

    const response: Record<string, DatingTypeDisplayResponse> = {};

    users.forEach((user) => {
      const display = datingTypeService.getDatingTypeDisplay(user.dating_type);
      const colorScheme = datingTypeService.getColorScheme(user.dating_type);

      response[user.id] = {
        display: {
          ...display,
          colorScheme,
        },
        isUndeclared: user.dating_type === 'Undeclared',
        promptAction: user.dating_type === 'Undeclared' ? '/quiz/start' : undefined,
      };
    });

    return reply.send(response);
  });

  // Get all dating type displays for legend/help
  fastify.get('/all-displays', async (_request, reply) => {
    const allDisplays = datingTypeService.getAllDatingTypeDisplays();

    return reply.send({
      displays: allDisplays.map((display) => ({
        ...display,
        colorScheme: datingTypeService.getColorScheme(display.type),
      })),
    });
  });

  // Get my dating type badge data (AC1: Badge in profile header)
  fastify.get<{ Reply: DatingTypeDisplayResponse }>(
    '/me',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      const user = await db
        .selectFrom('users')
        .select(['dating_type'])
        .where('id', '=', userId)
        .executeTakeFirstOrThrow();

      const display = datingTypeService.getDatingTypeDisplay(user.dating_type);
      const colorScheme = datingTypeService.getColorScheme(user.dating_type);
      const badgeData = datingTypeService.getBadgeData(user.dating_type);

      return reply.send({
        display: {
          ...display,
          colorScheme,
        },
        isUndeclared: badgeData.showPrompt,
        promptAction: badgeData.showPrompt ? '/quiz/start' : undefined,
      });
    },
  );

  // Validate WCAG compliance (for admin/testing)
  fastify.get(
    '/validate-accessibility',
    {
      onRequest: [fastify.authenticate],
      preHandler: async (request, reply) => {
        if (!request.user.isAdmin) {
          return reply.code(403).send({ error: 'Admin access required' });
        }
      },
    },
    async (_request, reply) => {
      const validationResults = datingTypeService.validateAccessibility();
      const allDisplays = datingTypeService.getAllDatingTypeDisplays();

      const detailedResults = allDisplays.map((display) => {
        const contrastRatio = datingTypeService.getContrastRatio(display.color, '#FFFFFF');
        return {
          type: display.type,
          color: display.color,
          contrastRatio: contrastRatio.toFixed(2),
          meetsWCAG_AA: contrastRatio >= 4.5,
          meetsWCAG_AAA: contrastRatio >= 7.0,
        };
      });

      return reply.send({
        summary: validationResults,
        details: detailedResults,
        wcagStandard: 'AA',
        requiredContrastRatio: 4.5,
      });
    },
  );
};

export default datingTypeDisplayRoutes;
