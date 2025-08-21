import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { CircularProgress } from '../common/CircularProgress';
import type { UserStats } from '@pepper/shared/types/user';

interface Props {
  stats: UserStats;
}

export function DrawerStats({ stats }: Props) {
  const { theme } = useTheme();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnims = useRef(
    Array(6).fill(0).map(() => new Animated.Value(0.8))
  ).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 500,
        useNativeDriver: true,
      }),
      ...scaleAnims.map((anim, index) =>
        Animated.spring(anim, {
          toValue: 1,
          tension: 50,
          friction: 7,
          delay: index * 100,
          useNativeDriver: true,
        })
      ),
    ]).start();
  }, []);

  const statCards = [
    {
      icon: 'calendar',
      label: 'Days on Pepper',
      value: stats.daysOnApp,
      color: '#3498DB',
    },
    {
      icon: 'heart',
      label: 'Total Matches',
      value: stats.totalMatches,
      color: '#E74C3C',
    },
    {
      icon: 'chatbubbles',
      label: 'Total Dates',
      value: stats.totalDates,
      color: '#2ECC71',
    },
    {
      icon: 'flame',
      label: 'Peppers Earned',
      value: stats.peppersEarned,
      color: '#FF7F50',
    },
    {
      icon: 'trophy',
      label: 'Badges Earned',
      value: stats.badgesEarned,
      color: '#FFD700',
    },
    {
      icon: 'time',
      label: 'Avg Response Time',
      value: `${stats.avgResponseTime}h`,
      color: '#9B59B6',
    },
  ];

  const renderStatCard = (stat: typeof statCards[0], index: number) => (
    <Animated.View
      key={stat.label}
      style={[
        styles.statCard,
        { 
          backgroundColor: theme.colors.card,
          transform: [{ scale: scaleAnims[index] }],
        },
      ]}
    >
      <View style={[styles.iconContainer, { backgroundColor: stat.color + '20' }]}>
        <Ionicons name={stat.icon as any} size={24} color={stat.color} />
      </View>
      <Text style={[styles.statValue, { color: theme.colors.text }]}>
        {stat.value}
      </Text>
      <Text style={[styles.statLabel, { color: theme.colors.textSecondary }]}>
        {stat.label}
      </Text>
    </Animated.View>
  );

  const renderEngagementScore = () => {
    const score = stats.engagementScore || 0;
    const percentage = (score / 100) * 100;

    return (
      <View style={[styles.engagementCard, { backgroundColor: theme.colors.card }]}>
        <Text style={[styles.engagementTitle, { color: theme.colors.text }]}>
          Engagement Score
        </Text>
        
        <View style={styles.scoreContainer}>
          <CircularProgress
            size={120}
            strokeWidth={8}
            percentage={percentage}
            color={theme.colors.primary}
            backgroundColor={theme.colors.surface}
          >
            <Text style={[styles.scoreValue, { color: theme.colors.text }]}>
              {score}
            </Text>
            <Text style={[styles.scoreLabel, { color: theme.colors.textSecondary }]}>
              /100
            </Text>
          </CircularProgress>
        </View>

        <View style={styles.scoreFactors}>
          <View style={styles.factor}>
            <Ionicons name="checkmark-circle" size={16} color={theme.colors.success} />
            <Text style={[styles.factorText, { color: theme.colors.text }]}>
              Quick responses
            </Text>
          </View>
          <View style={styles.factor}>
            <Ionicons name="checkmark-circle" size={16} color={theme.colors.success} />
            <Text style={[styles.factorText, { color: theme.colors.text }]}>
              Active daily
            </Text>
          </View>
          <View style={styles.factor}>
            <Ionicons name="checkmark-circle" size={16} color={theme.colors.success} />
            <Text style={[styles.factorText, { color: theme.colors.text }]}>
              Profile complete
            </Text>
          </View>
        </View>
      </View>
    );
  };

  const renderStreakStats = () => (
    <View style={[styles.streakCard, { backgroundColor: theme.colors.card }]}>
      <View style={styles.streakHeader}>
        <Ionicons name="flame" size={24} color={theme.colors.primary} />
        <Text style={[styles.streakTitle, { color: theme.colors.text }]}>
          Streak Statistics
        </Text>
      </View>

      <View style={styles.streakGrid}>
        <View style={styles.streakStat}>
          <Text style={[styles.streakValue, { color: theme.colors.text }]}>
            {stats.currentStreak}
          </Text>
          <Text style={[styles.streakLabel, { color: theme.colors.textSecondary }]}>
            Current
          </Text>
        </View>
        <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
        <View style={styles.streakStat}>
          <Text style={[styles.streakValue, { color: theme.colors.text }]}>
            {stats.longestStreak}
          </Text>
          <Text style={[styles.streakLabel, { color: theme.colors.textSecondary }]}>
            Longest
          </Text>
        </View>
        <View style={[styles.divider, { backgroundColor: theme.colors.border }]} />
        <View style={styles.streakStat}>
          <Text style={[styles.streakValue, { color: theme.colors.text }]}>
            {stats.totalStreakDays}
          </Text>
          <Text style={[styles.streakLabel, { color: theme.colors.textSecondary }]}>
            Total Days
          </Text>
        </View>
      </View>
    </View>
  );

  return (
    <Animated.ScrollView
      style={[styles.container, { opacity: fadeAnim }]}
      showsVerticalScrollIndicator={false}
    >
      {renderEngagementScore()}

      <View style={styles.statGrid}>
        {statCards.map((stat, index) => renderStatCard(stat, index))}
      </View>

      {renderStreakStats()}

      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: theme.colors.textSecondary }]}>
          Stats updated daily at midnight
        </Text>
      </View>
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  engagementCard: {
    padding: 20,
    borderRadius: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
  },
  engagementTitle: {
    fontSize: 18,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 20,
  },
  scoreContainer: {
    alignItems: 'center',
    marginBottom: 20,
  },
  scoreValue: {
    fontSize: 36,
    fontWeight: '700',
  },
  scoreLabel: {
    fontSize: 16,
  },
  scoreFactors: {
    gap: 12,
  },
  factor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  factorText: {
    fontSize: 14,
  },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  statCard: {
    flex: 1,
    minWidth: '47%',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  statValue: {
    fontSize: 24,
    fontWeight: '600',
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    textAlign: 'center',
  },
  streakCard: {
    padding: 20,
    borderRadius: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
  },
  streakHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
  },
  streakTitle: {
    fontSize: 18,
    fontWeight: '600',
  },
  streakGrid: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  streakStat: {
    flex: 1,
    alignItems: 'center',
  },
  streakValue: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 4,
  },
  streakLabel: {
    fontSize: 12,
  },
  divider: {
    width: 1,
    height: 40,
  },
  footer: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  footerText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
});