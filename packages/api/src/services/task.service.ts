import { db } from '../db';
import { sql } from 'kysely';
import { redisService } from './redis.service';
import { RateLimiterService } from './rate-limiter.service';
import { WebSocketService } from './websocket.service';
import { AnalyticsService } from './analytics.service';
import type { DailyTask, TaskType, TaskProgress, UserId } from '@pepper/shared';
import { DAILY_TASKS_COUNT, TASKS_FOR_ONE_PEPPER } from '@pepper/shared';

export class TaskService {
  private rateLimiter: RateLimiterService;
  private websocketService: WebSocketService;
  private analyticsService: AnalyticsService;

  constructor() {
    this.rateLimiter = new RateLimiterService();
    this.websocketService = new WebSocketService();
    this.analyticsService = new AnalyticsService();
  }

  private taskPool: Array<{ type: TaskType; title: string; description: string }> = [
    {
      type: 'login',
      title: 'Daily Check-in',
      description: 'Log in to Pepper today',
    },
    {
      type: 'post',
      title: 'Share Something New',
      description: 'Post a new photo or update to your profile',
    },
    {
      type: 'share_profile',
      title: 'Spread the Spice',
      description: 'Share your profile on social media',
    },
    {
      type: 'update_profile',
      title: 'Keep it Fresh',
      description: 'Update your bio or interests',
    },
    {
      type: 'send_message',
      title: 'Start a Conversation',
      description: 'Send a message to a match',
    },
    {
      type: 'add_photo',
      title: 'Picture Perfect',
      description: 'Add a new photo to your profile',
    },
  ];

  async getDailyTasks(userId: string): Promise<DailyTask[]> {
    const today = new Date().toISOString().split('T')[0];
    const cacheKey = `tasks:${userId}:${today}`;

    // Check if tasks already exist for today
    const cachedTasks = await redisService.get(cacheKey);
    if (cachedTasks) {
      const taskIds = JSON.parse(cachedTasks);
      const progress = await this.getTaskProgress(userId);

      return taskIds.map((taskId: string) => {
        const task = this.taskPool.find((t) => t.type === taskId)!;
        return {
          id: taskId,
          type: task.type,
          title: task.title,
          description: task.description,
          points: 1,
          completed: progress.completedTasks.includes(taskId),
        };
      });
    }

    // Generate new tasks for the day
    const selectedTasks = this.selectRandomTasks(DAILY_TASKS_COUNT);
    const taskIds = selectedTasks.map((t) => t.type);

    // Cache for 24 hours
    await redisService.set(cacheKey, JSON.stringify(taskIds), 86400);

    const progress = await this.getTaskProgress(userId);

    return selectedTasks.map((task) => ({
      id: task.type,
      type: task.type,
      title: task.title,
      description: task.description,
      points: 1,
      completed: progress.completedTasks.includes(task.type),
    }));
  }

  private selectRandomTasks(
    count: number,
  ): Array<{ type: TaskType; title: string; description: string }> {
    const shuffled = [...this.taskPool].sort(() => 0.5 - Math.random());
    return shuffled.slice(0, count);
  }

  async completeTask(
    userId: string,
    taskType: TaskType,
  ): Promise<{ pepperEarned: boolean; totalProgress: number }> {
    const today = new Date().toISOString().split('T')[0];
    const progressKey = `progress:${userId}:${today}`;

    // Get current progress
    const progress = await this.getTaskProgress(userId);

    // Check if task is already completed
    if (progress.completedTasks.includes(taskType)) {
      return { pepperEarned: false, totalProgress: progress.totalProgress };
    }

    // Check if this task is one of today's tasks
    const dailyTasks = await this.getDailyTasks(userId);
    const isValidTask = dailyTasks.some((t) => t.id === taskType);

    if (!isValidTask) {
      throw new Error('This task is not available today');
    }

    // AC1: Same task >2x per hour yields no credit
    const rateLimitCheck = await this.rateLimiter.checkTaskCompletionLimit(
      userId as UserId,
      taskType,
    );

    if (!rateLimitCheck.allowed) {
      console.log(`Rate limit hit for user ${userId} on task ${taskType}`);
      return {
        pepperEarned: false,
        totalProgress: progress.totalProgress,
      };
    }

    // Update completed tasks
    progress.completedTasks.push(taskType);
    progress.totalProgress += 1;

    let pepperEarned = false;

    // Check if user earned a pepper
    if (progress.totalProgress >= TASKS_FOR_ONE_PEPPER) {
      pepperEarned = true;
      progress.totalProgress = progress.totalProgress - TASKS_FOR_ONE_PEPPER;
      progress.lastPepperEarned = new Date().toISOString();

      // Award pepper
      await this.awardPepper(userId);
    }

    // Save progress to Redis
    await redisService.set(progressKey, JSON.stringify(progress), 86400);

    // Track task completion analytics
    await this.analyticsService.trackEvent({
      userId: userId as UserId,
      eventName: 'task_completed',
      properties: {
        taskType,
        pepperEarned,
        totalProgress: progress.totalProgress,
        completedTasksCount: progress.completedTasks.length,
        timestamp: new Date().toISOString(),
      },
    });

    return { pepperEarned, totalProgress: progress.totalProgress };
  }

  async getTaskProgress(userId: string): Promise<TaskProgress> {
    const today = new Date().toISOString().split('T')[0];
    const progressKey = `progress:${userId}:${today}`;

    const cached = await redisService.get(progressKey);
    if (cached) {
      return JSON.parse(cached);
    }

    // Get cumulative progress from previous days if any
    const cumulativeKey = `progress:${userId}:cumulative`;
    const cumulativeProgress = await redisService.get(cumulativeKey);
    const previousProgress = cumulativeProgress ? parseInt(cumulativeProgress) : 0;

    return {
      userId,
      date: today,
      completedTasks: [],
      totalProgress: previousProgress,
    };
  }

  private async awardPepper(userId: string): Promise<void> {
    await db.transaction().execute(async (trx) => {
      // Increment pepper balance
      await trx
        .updateTable('users')
        .set({ pepper_balance: sql`pepper_balance + 1` })
        .where('id', '=', userId)
        .execute();

      // Get updated balance
      const updatedUser = await trx
        .selectFrom('users')
        .select('pepper_balance')
        .where('id', '=', userId)
        .executeTakeFirst();

      // Record transaction
      await trx
        .insertInto('pepper_transactions')
        .values({
          user_id: userId,
          type: 'credit',
          amount: 1,
          category: 'daily_task',
          description: 'Completed daily tasks',
          metadata: null,
          balance_after: updatedUser?.pepper_balance || 1,
        })
        .execute();

      // Send WebSocket notification for pepper balance update
      await this.websocketService.sendPepperBalanceUpdate(
        userId as UserId,
        updatedUser?.pepper_balance || 1,
        {
          type: 'credit',
          amount: 1,
          category: 'daily_task',
          description: 'Completed daily tasks',
        },
      );

      // Track pepper earned analytics
      await this.analyticsService.trackEvent({
        userId: userId as UserId,
        eventName: 'pepper_earned',
        properties: {
          amount: 1,
          source: 'daily_tasks',
          newBalance: updatedUser?.pepper_balance || 1,
          timestamp: new Date().toISOString(),
        },
      });
    });
  }

  async trackTaskCompletion(userId: string, taskType: TaskType): Promise<void> {
    // This method can be called when specific actions happen in the app
    // For example, when a user logs in, sends a message, etc.
    try {
      await this.completeTask(userId, taskType);
    } catch (error) {
      // Task might not be available today or already completed
      console.log(`Task ${taskType} completion failed for user ${userId}:`, error);
    }
  }
}
