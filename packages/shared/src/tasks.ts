export type TaskType =
  | 'login'
  | 'post'
  | 'share_profile'
  | 'update_profile'
  | 'send_message'
  | 'add_photo';

export interface DailyTask {
  id: string;
  type: TaskType;
  title: string;
  description: string;
  points: number;
  completed: boolean;
}

export interface TaskProgress {
  userId: string;
  date: string; // YYYY-MM-DD
  completedTasks: string[];
  totalProgress: number; // Progress towards next pepper (0-15)
  lastPepperEarned?: string; // ISO timestamp
}
