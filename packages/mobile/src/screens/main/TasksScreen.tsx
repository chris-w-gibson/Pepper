import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../hooks/useTheme';
import { useQuery, useMutation } from '@tanstack/react-query';
import { taskAPI } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import { TASK_TYPES } from '../../config/constants';

export function TasksScreen() {
  const theme = useTheme();
  const { user } = useAuth();

  const { data, refetch } = useQuery({
    queryKey: ['tasks'],
    queryFn: () => taskAPI.getTasks(),
  });

  const completeMutation = useMutation({
    mutationFn: (taskType: string) => taskAPI.completeTask(taskType),
    onSuccess: () => {
      refetch();
    },
  });

  const renderTask = (task: any) => {
    const isCompleted = data?.data?.completedTasks?.includes(task.type);

    return (
      <TouchableOpacity
        key={task.type}
        style={[styles.taskCard, theme.shadows.small, isCompleted && styles.completedCard]}
        onPress={() => !isCompleted && completeMutation.mutate(task.type)}
        disabled={isCompleted}
      >
        <View style={styles.taskHeader}>
          <Text style={styles.taskIcon}>{task.icon || '✨'}</Text>
          <View style={styles.taskContent}>
            <Text style={[styles.taskTitle, { color: theme.colors.text }]}>
              {TASK_TYPES[task.type as keyof typeof TASK_TYPES] || task.title}
            </Text>
            <Text style={[styles.taskDescription, { color: theme.colors.textSecondary }]}>
              {task.description}
            </Text>
          </View>
        </View>
        {isCompleted ? (
          <View style={[styles.completedBadge, { backgroundColor: theme.colors.success }]}>
            <Text style={styles.completedText}>✓</Text>
          </View>
        ) : (
          <View style={[styles.pepperReward, { backgroundColor: theme.colors.tertiary }]}>
            <Text style={styles.pepperText}>+1 💎</Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: theme.colors.text }]}>Daily Tasks</Text>
          <View style={[styles.pepperBalance, { backgroundColor: theme.colors.surface }]}>
            <Text style={styles.pepperIcon}>💎</Text>
            <Text style={[styles.pepperAmount, { color: theme.colors.text }]}>
              {user?.pepperBalance || 0}
            </Text>
          </View>
        </View>

        <View style={styles.progressSection}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Today's Progress</Text>
          <View style={[styles.progressBar, { backgroundColor: theme.colors.surface }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: theme.colors.primary,
                  width: `${(data?.data?.completedTasks?.length || 0) * 33.33}%`,
                },
              ]}
            />
          </View>
          <Text style={[styles.progressText, { color: theme.colors.textSecondary }]}>
            {data?.data?.completedTasks?.length || 0} of 3 tasks completed
          </Text>
        </View>

        <View style={styles.tasksSection}>
          <Text style={[styles.sectionTitle, { color: theme.colors.text }]}>Available Tasks</Text>
          {data?.data?.tasks?.map(renderTask)}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
  },
  pepperBalance: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  pepperIcon: {
    fontSize: 20,
    marginRight: 4,
  },
  pepperAmount: {
    fontSize: 18,
    fontWeight: '600',
  },
  progressSection: {
    marginTop: 24,
    marginBottom: 32,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 12,
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  progressText: {
    fontSize: 14,
  },
  tasksSection: {
    marginTop: 16,
  },
  taskCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  completedCard: {
    opacity: 0.7,
  },
  taskHeader: {
    flexDirection: 'row',
    flex: 1,
  },
  taskIcon: {
    fontSize: 32,
    marginRight: 12,
  },
  taskContent: {
    flex: 1,
  },
  taskTitle: {
    fontSize: 16,
    fontWeight: '600',
    marginBottom: 4,
  },
  taskDescription: {
    fontSize: 14,
  },
  pepperReward: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  pepperText: {
    fontSize: 14,
    fontWeight: '600',
  },
  completedBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  completedText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});
