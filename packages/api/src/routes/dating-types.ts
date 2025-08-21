import { FastifyPluginAsync } from 'fastify';
import { DATING_TYPE_CONFIGS, type DatingType, type DatingTypeConfig } from '@pepper/shared';
import { db } from '../db';

interface GetDatingTypeResponse extends DatingTypeConfig {
  userCount?: number;
}

interface GetAllDatingTypesResponse {
  types: DatingTypeConfig[];
  userDistribution?: Record<DatingType, number>;
}

const datingTypeRoutes: FastifyPluginAsync = async (fastify) => {
  // Get all dating type configurations
  fastify.get<{ Reply: GetAllDatingTypesResponse }>('/all', async (request, reply) => {
    const types = Object.values(DATING_TYPE_CONFIGS);

    // If user is authenticated, include distribution stats
    let userDistribution: Record<DatingType, number> | undefined;

    if (request.headers.authorization) {
      try {
        await fastify.authenticate(request);

        // Get user distribution by dating type
        const distribution = await db
          .selectFrom('users')
          .select(['dating_type', db.fn.count('id').as('count')])
          .where('is_suspended', '=', false)
          .groupBy('dating_type')
          .execute();

        userDistribution = {
          Active: 0,
          Sincere: 0,
          Fun: 0,
          Chill: 0,
          Undeclared: 0,
        };
        distribution.forEach((row) => {
          userDistribution![row.dating_type] = Number(row.count);
        });
      } catch {
        // Not authenticated, skip distribution
      }
    }

    return reply.send({
      types,
      userDistribution,
    });
  });

  // Get specific dating type configuration
  fastify.get<{ Params: { type: DatingType }; Reply: GetDatingTypeResponse }>(
    '/:type',
    async (request, reply) => {
      const { type } = request.params;

      const config = DATING_TYPE_CONFIGS[type];
      if (!config) {
        return reply.code(404).send();
      }

      // Get count of users with this type
      const countResult = await db
        .selectFrom('users')
        .select(db.fn.count('id').as('count'))
        .where('dating_type', '=', type)
        .where('is_suspended', '=', false)
        .executeTakeFirst();

      return reply.send({
        ...config,
        userCount: Number(countResult?.count || 0),
      });
    },
  );

  // Get current user's dating type with config
  fastify.get<{ Reply: GetDatingTypeResponse }>(
    '/me',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      const user = await db
        .selectFrom('users')
        .select('dating_type')
        .where('id', '=', userId)
        .executeTakeFirstOrThrow();

      const config = DATING_TYPE_CONFIGS[user.dating_type];

      return reply.send(config);
    },
  );

  // Update dating type (retake quiz)
  fastify.put<{ Body: { datingType: DatingType } }>(
    '/me',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { datingType } = request.body;

      if (!DATING_TYPE_CONFIGS[datingType] || datingType === 'Undeclared') {
        return reply.code(400).send({ error: 'Invalid dating type' });
      }

      // Update user's dating type
      await db
        .updateTable('users')
        .set({
          dating_type: datingType,
          updated_at: new Date(),
        })
        .where('id', '=', userId)
        .execute();

      const config = DATING_TYPE_CONFIGS[datingType];

      return reply.send({
        success: true,
        datingType: config,
      });
    },
  );

  // Get dating type compatibility matrix
  fastify.get('/compatibility', async (_request, reply) => {
    // Define compatibility scores between types
    const compatibility: Record<DatingType, Record<DatingType, number>> = {
      Active: {
        Active: 85,
        Sincere: 70,
        Fun: 90,
        Chill: 60,
        Undeclared: 50,
      },
      Sincere: {
        Active: 70,
        Sincere: 95,
        Fun: 65,
        Chill: 80,
        Undeclared: 50,
      },
      Fun: {
        Active: 90,
        Sincere: 65,
        Fun: 85,
        Chill: 75,
        Undeclared: 50,
      },
      Chill: {
        Active: 60,
        Sincere: 80,
        Fun: 75,
        Chill: 90,
        Undeclared: 50,
      },
      Undeclared: {
        Active: 50,
        Sincere: 50,
        Fun: 50,
        Chill: 50,
        Undeclared: 50,
      },
    };

    return reply.send({ compatibility });
  });
};

export default datingTypeRoutes;
