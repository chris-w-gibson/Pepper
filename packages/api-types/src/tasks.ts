import { z } from 'zod';
import type { DailyTask, TaskProgress } from '@pepper/shared';

// Get daily tasks
export interface GetDailyTasksResponse {
  tasks: DailyTask[];
  progress: TaskProgress;
  peppersToNextReward: number;
}

// Complete task
export const completeTaskSchema = z.object({
  taskId: z.string(),
});

export type CompleteTaskRequest = z.infer<typeof completeTaskSchema>;

export interface CompleteTaskResponse {
  success: boolean;
  pepperEarned: boolean;
  totalProgress: number;
  newPepperBalance?: number;
}
