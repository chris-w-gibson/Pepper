import type { FastifyPluginAsync } from 'fastify';
import { TaskService } from '../services/task.service';
import { TASKS_FOR_ONE_PEPPER } from '@pepper/shared';
import {
  completeTaskSchema,
  type GetDailyTasksResponse,
  type CompleteTaskRequest,
  type CompleteTaskResponse,
} from '@pepper/api-types';

const taskRoutes: FastifyPluginAsync = async (fastify) => {
  const taskService = new TaskService();

  // Get daily tasks
  fastify.get<{ Reply: GetDailyTasksResponse }>(
    '/tasks/daily',
    {
      preHandler: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user!.id;

      const tasks = await taskService.getDailyTasks(userId);
      const progress = await taskService.getTaskProgress(userId);

      // Auto-complete login task if not already done
      if (!progress.completedTasks.includes('login')) {
        await taskService.trackTaskCompletion(userId, 'login');
        // Refresh data
        const updatedTasks = await taskService.getDailyTasks(userId);
        const updatedProgress = await taskService.getTaskProgress(userId);

        return {
          tasks: updatedTasks,
          progress: updatedProgress,
          peppersToNextReward: TASKS_FOR_ONE_PEPPER - updatedProgress.totalProgress,
        };
      }

      return {
        tasks,
        progress,
        peppersToNextReward: TASKS_FOR_ONE_PEPPER - progress.totalProgress,
      };
    },
  );

  // Complete a task
  fastify.post<{ Body: CompleteTaskRequest; Reply: CompleteTaskResponse }>(
    '/tasks/complete',
    {
      preHandler: [
        fastify.authenticate,
        fastify.customRateLimit('taskCompletion', {
          keyGenerator: (request) => `${request.user!.id}:${request.body.taskId}`,
          requireCaptchaOnLimit: true,
        }),
      ],
      schema: {
        body: completeTaskSchema,
      },
    },
    async (request, reply) => {
      const userId = request.user!.id;
      const { taskId } = request.body;

      try {
        const result = await taskService.completeTask(userId, taskId as any);

        let newPepperBalance: number | undefined;

        if (result.pepperEarned) {
          // Get updated pepper balance
          const user = await fastify.db
            .selectFrom('users')
            .select('pepper_balance')
            .where('id', '=', userId)
            .executeTakeFirstOrThrow();

          newPepperBalance = user.pepper_balance;
        }

        return {
          success: true,
          pepperEarned: result.pepperEarned,
          totalProgress: result.totalProgress,
          newPepperBalance,
        };
      } catch (error) {
        if ((error as Error).message.includes('not available today')) {
          throw fastify.httpErrors.badRequest('This task is not available today');
        }
        fastify.log.error(error);
        throw fastify.httpErrors.internalServerError('Failed to complete task');
      }
    },
  );
};

export default taskRoutes;
