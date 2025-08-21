import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/contexts/ThemeContext';
import { apiClient } from '@/services/api';
import { haptic } from '@/services/haptics';
import { PEPPER_TASKS_PER_REWARD } from '@/constants';
import { format } from 'date-fns';
import { AnimatedPepperJar } from '@/components/pepper/AnimatedPepperJar';
import { PepperParticles } from '@/components/pepper/PepperParticles';
import type { DailyTask, PepperTransaction } from '@/types';
import { TaskType } from '@/types';

interface PepperStats {
  currentBalance: number;
  totalEarned: number;
  totalSpent: number;
  currentStreak: number;
  taskProgress: number;
  nextReward: number;
}

const TASK_ICONS: Record<TaskType, string> = {
  [TaskType.LOGIN]: 'log-in',
  [TaskType.SEND_MESSAGE]: 'chatbubble',
  [TaskType.UPDATE_PROFILE]: 'person',
  [TaskType.SHARE_PROFILE]: 'share-social',
  [TaskType.FOLLOW_USER]: 'heart',
  [TaskType.LEAVE_REVIEW]: 'star',
};

const TASK_REWARDS: Record<TaskType, number> = {
  [TaskType.LOGIN]: 1,
  [TaskType.SEND_MESSAGE]: 2,
  [TaskType.UPDATE_PROFILE]: 3,
  [TaskType.SHARE_PROFILE]: 2,
  [TaskType.FOLLOW_USER]: 1,
  [TaskType.LEAVE_REVIEW]: 3,
};

export function PepperScreen() {
  const { theme } = useTheme();
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [showParticles, setShowParticles] = useState(false);

  // Fetch pepper data
  const {
    data: pepperData,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['pepper-data'],
    queryFn: async () => {
      const [balanceRes, tasksRes, transactionsRes] = await Promise.all([
        apiClient.getPepperBalance(),
        apiClient.getDailyTasks(),
        apiClient.getPepperTransactions(),
      ]);

      // Calculate stats
      const transactions = transactionsRes.data.transactions as PepperTransaction[];
      const totalEarned = transactions
        .filter((t) => t.amount > 0)
        .reduce((sum, t) => sum + t.amount, 0);
      const totalSpent = Math.abs(
        transactions.filter((t) => t.amount < 0).reduce((sum, t) => sum + t.amount, 0),
      );

      const tasks = tasksRes.data.tasks as DailyTask[];
      const completedTasks = tasks.filter((t) => t.completed).length;
      const taskProgress = (completedTasks / PEPPER_TASKS_PER_REWARD) * 100;
      const nextReward = PEPPER_TASKS_PER_REWARD - completedTasks;

      const stats: PepperStats = {
        currentBalance: balanceRes.data.balance,
        totalEarned,
        totalSpent,
        currentStreak: balanceRes.data.currentStreak || 0,
        taskProgress,
        nextReward: nextReward > 0 ? nextReward : 0,
      };

      return {
        stats,
        tasks,
        transactions: transactions.slice(0, 10), // Recent 10
      };
    },
  });

  const stats = pepperData?.stats;
  const tasks = pepperData?.tasks || [];
  const transactions = pepperData?.transactions || [];

  // Complete task mutation
  const completeTaskMutation = useMutation({
    mutationFn: (taskType: TaskType) => apiClient.completeTask(taskType),
    onSuccess: (response, taskType) => {
      haptic.success();
      setShowParticles(true);
      queryClient.invalidateQueries({ queryKey: ['pepper-data'] });

      const reward = TASK_REWARDS[taskType];
      Alert.alert(
        'Task Completed!',
        `You earned ${reward} ${reward === 1 ? 'Pepper' : 'Peppers'}!`,
        [{ text: 'OK' }],
      );
    },
    onError: () => {
      haptic.error();
      Alert.alert('Error', 'Failed to complete task. Please try again.');
    },
  });

  const onRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const handleCompleteTask = (task: DailyTask) => {
    if (task.completed) {
      haptic.warning();
      return;
    }

    haptic.medium();

    // Handle specific task actions
    switch (task.type) {
      case TaskType.UPDATE_PROFILE:
        Alert.alert(
          'Update Your Profile',
          'Complete this task by updating your profile information.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Go to Profile', onPress: () => console.log('Navigate to profile') },
          ],
        );
        break;

      case TaskType.SHARE_PROFILE:
        // TODO: Implement share functionality
        completeTaskMutation.mutate(task.type);
        break;

      default:
        completeTaskMutation.mutate(task.type);
    }
  };

  const renderTask = (task: DailyTask) => {
    const reward = TASK_REWARDS[task.type];
    const icon = TASK_ICONS[task.type];

    return (
      <TouchableOpacity
        key={task.id}
        style={[
          styles.taskItem,
          {
            backgroundColor: theme.colors.surface,
            opacity: task.completed ? 0.6 : 1,
          },
        ]}
        onPress={() => handleCompleteTask(task)}
        disabled={task.completed}
      >
        <View style={styles.taskLeft}>
          <View
            style={[
              styles.taskIcon,
              {
                backgroundColor: task.completed
                  ? theme.colors.success
                  : theme.colors.primary + '20',
              },
            ]}
          >
            <Ionicons
              name={icon as any}
              size={24}
              color={task.completed ? '#FFFFFF' : theme.colors.primary}
            />
          </View>
          <View style={styles.taskInfo}>
            <Text style={[styles.taskTitle, { color: theme.colors.text }]}>{task.description}</Text>
            <View style={styles.taskReward}>
              <Ionicons name="flame" size={16} color="#FFE66D" />
              <Text style={[styles.taskRewardText, { color: theme.colors.textSecondary }]}>
                +{reward} {reward === 1 ? 'Pepper' : 'Peppers'}
              </Text>
            </View>
          </View>
        </View>

        {task.completed ? (
          <Ionicons name="checkmark-circle" size={24} color={theme.colors.success} />
        ) : (
          <Ionicons name="chevron-forward" size={24} color={theme.colors.textSecondary} />
        )}
      </TouchableOpacity>
    );
  };

  const renderTransaction = (transaction: PepperTransaction) => {
    const isEarned = transaction.amount > 0;

    return (
      <View
        key={transaction.id}
        style={[styles.transactionItem, { borderBottomColor: theme.colors.border }]}
      >
        <View style={styles.transactionLeft}>
          <View
            style={[
              styles.transactionIcon,
              { backgroundColor: isEarned ? '#28A74520' : '#FF6B6B20' },
            ]}
          >
            <Ionicons
              name={isEarned ? 'add' : 'remove'}
              size={20}
              color={isEarned ? '#28A745' : '#FF6B6B'}
            />
          </View>
          <View>
            <Text style={[styles.transactionDesc, { color: theme.colors.text }]}>
              {transaction.description}
            </Text>
            <Text style={[styles.transactionDate, { color: theme.colors.textSecondary }]}>
              {format(new Date(transaction.createdAt), 'MMM d, h:mm a')}
            </Text>
          </View>
        </View>

        <Text style={[styles.transactionAmount, { color: isEarned ? '#28A745' : '#FF6B6B' }]}>
          {isEarned ? '+' : ''}
          {transaction.amount}
        </Text>
      </View>
    );
  };

  if (isLoading) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.colors.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  if (error || !stats) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: theme.colors.background }]}>
        <Text style={[styles.errorText, { color: theme.colors.text }]}>
          Failed to load pepper data
        </Text>
        <TouchableOpacity style={styles.retryButton} onPress={() => refetch()}>
          <Text style={[styles.retryText, { color: theme.colors.primary }]}>Try Again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView
        style={styles.scrollView}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.colors.primary}
          />
        }
      >
        {/* Balance Card with Animated Jar */}
        <LinearGradient
          colors={['#FFE66D', '#FFD93D']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.balanceCard}
        >
          <View style={styles.balanceContent}>
            <Text style={styles.balanceLabel}>Current Balance</Text>

            {/* Animated Pepper Jar */}
            <AnimatedPepperJar
              fillPercentage={(stats.currentBalance / 100) * 100}
              size={160}
              style={styles.pepperJar}
            />

            <View style={styles.balanceRow}>
              <Ionicons name="flame" size={32} color="#FFFFFF" />
              <Text style={styles.balanceAmount}>{stats.currentBalance}</Text>
            </View>
            <Text style={styles.balanceSubtext}>Peppers</Text>
          </View>

          <View style={styles.streakBadge}>
            <Ionicons name="flame" size={20} color="#FFE66D" />
            <Text style={styles.streakText}>{stats.currentStreak} day streak</Text>
          </View>
        </LinearGradient>

        {/* Stats Grid */}
        <View style={styles.statsGrid}>
          <View style={[styles.statCard, { backgroundColor: theme.colors.surface }]}>
            <Ionicons name="trending-up" size={24} color="#28A745" />
            <Text style={[styles.statValue, { color: theme.colors.text }]}>
              {stats.totalEarned}
            </Text>
            <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
              Total Earned
            </Text>
          </View>

          <View style={[styles.statCard, { backgroundColor: theme.colors.surface }]}>
            <Ionicons name="trending-down" size={24} color="#FF6B6B" />
            <Text style={[styles.statValue, { color: theme.colors.text }]}>{stats.totalSpent}</Text>
            <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
              Total Spent
            </Text>
          </View>
        </View>

        {/* Task Progress */}
        <View style={[styles.section, { backgroundColor: theme.colors.surface }]}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
              Daily Tasks Progress
            </Text>
            <Text style={[styles.progressText, { color: theme.colors.textSecondary }]}>
              {stats.nextReward > 0 ? `${stats.nextReward} more for bonus` : 'Bonus unlocked!'}
            </Text>
          </View>

          <View style={[styles.progressBar, { backgroundColor: theme.colors.border }]}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${stats.taskProgress}%`,
                  backgroundColor: theme.colors.primary,
                },
              ]}
            />
          </View>

          <Text style={[styles.progressCaption, { color: theme.colors.textSecondary }]}>
            Complete {PEPPER_TASKS_PER_REWARD} tasks to earn bonus peppers
          </Text>
        </View>

        {/* Daily Tasks */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Today's Tasks</Text>
          <View style={styles.tasksList}>{tasks.map(renderTask)}</View>
        </View>

        {/* How to Earn */}
        <View style={[styles.section, { backgroundColor: theme.colors.surface }]}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>
            How to Earn Peppers
          </Text>
          <View style={styles.earnList}>
            <View style={styles.earnItem}>
              <Ionicons name="calendar" size={20} color={theme.colors.primary} />
              <Text style={[styles.earnText, { color: theme.colors.text }]}>
                Complete daily tasks
              </Text>
            </View>
            <View style={styles.earnItem}>
              <Ionicons name="flame" size={20} color={theme.colors.primary} />
              <Text style={[styles.earnText, { color: theme.colors.text }]}>
                Maintain daily streak
              </Text>
            </View>
            <View style={styles.earnItem}>
              <Ionicons name="star" size={20} color={theme.colors.primary} />
              <Text style={[styles.earnText, { color: theme.colors.text }]}>
                Receive positive reviews
              </Text>
            </View>
            <View style={styles.earnItem}>
              <Ionicons name="trophy" size={20} color={theme.colors.primary} />
              <Text style={[styles.earnText, { color: theme.colors.text }]}>
                Unlock achievements
              </Text>
            </View>
          </View>
        </View>

        {/* Recent Transactions */}
        {transactions.length > 0 && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Recent Activity</Text>
            <View style={[styles.transactionsList, { backgroundColor: theme.colors.surface }]}>
              {transactions.map(renderTransaction)}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Particle Effects */}
      <PepperParticles active={showParticles} onComplete={() => setShowParticles(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  balanceCard: {
    margin: 16,
    padding: 24,
    borderRadius: 20,
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  balanceContent: {
    alignItems: 'center',
  },
  balanceLabel: {
    fontSize: 16,
    color: 'rgba(255, 255, 255, 0.9)',
    marginBottom: 8,
  },
  balanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
  },
  pepperJar: {
    marginVertical: 8,
  },
  balanceAmount: {
    fontSize: 48,
    fontWeight: '700',
    color: '#FFFFFF',
    marginLeft: 12,
  },
  balanceSubtext: {
    fontSize: 18,
    color: '#FFFFFF',
    marginTop: 4,
  },
  streakBadge: {
    position: 'absolute',
    top: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  streakText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
    marginLeft: 6,
  },
  statsGrid: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    padding: 16,
    borderRadius: 16,
    alignItems: 'center',
    marginHorizontal: 4,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '700',
    marginTop: 8,
  },
  statLabel: {
    fontSize: 14,
    marginTop: 4,
  },
  section: {
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 20,
    borderRadius: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  progressText: {
    fontSize: 14,
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%',
  },
  progressCaption: {
    fontSize: 12,
  },
  tasksList: {
    marginTop: 12,
  },
  taskItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  taskLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  taskIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  taskInfo: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 16,
    fontWeight: '500',
    marginBottom: 4,
  },
  taskReward: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  taskRewardText: {
    fontSize: 14,
    marginLeft: 4,
  },
  earnList: {
    marginTop: 12,
  },
  earnItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  earnText: {
    fontSize: 16,
    marginLeft: 12,
  },
  transactionsList: {
    borderRadius: 16,
    overflow: 'hidden',
    marginTop: 12,
  },
  transactionItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  transactionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  transactionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  transactionDesc: {
    fontSize: 16,
    marginBottom: 2,
  },
  transactionDate: {
    fontSize: 12,
  },
  transactionAmount: {
    fontSize: 18,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 16,
    marginBottom: 16,
  },
  retryButton: {
    padding: 12,
  },
  retryText: {
    fontSize: 16,
    fontWeight: '600',
  },
});
