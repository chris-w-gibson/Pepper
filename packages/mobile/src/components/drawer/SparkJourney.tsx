import React, { useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../contexts/ThemeContext';
import type { UserProfile, JourneyMilestone } from '@pepper/shared/types/user';

interface Props {
  userProfile: UserProfile;
}

export function SparkJourney({ userProfile }: Props) {
  const { theme } = useTheme();
  const milestones = userProfile.journey?.milestones || [];
  const fadeAnims = useRef(
    milestones.map(() => new Animated.Value(0))
  ).current;

  useEffect(() => {
    // Stagger fade-in animations
    milestones.forEach((_, index) => {
      Animated.timing(fadeAnims[index], {
        toValue: 1,
        duration: 500,
        delay: index * 100,
        useNativeDriver: true,
      }).start();
    });
  }, []);

  const getMilestoneIcon = (type: JourneyMilestone['type']): string => {
    switch (type) {
      case 'first_date': return 'heart';
      case 'badge_earned': return 'trophy';
      case 'persona_evolved': return 'sparkles';
      case 'streak_milestone': return 'flame';
      case 'pepper_milestone': return 'cash';
      case 'match_milestone': return 'people';
      default: return 'star';
    }
  };

  const getMilestoneColor = (type: JourneyMilestone['type']): string => {
    switch (type) {
      case 'first_date': return '#FF6B6B';
      case 'badge_earned': return '#FFD700';
      case 'persona_evolved': return '#9B59B6';
      case 'streak_milestone': return '#FF7F50';
      case 'pepper_milestone': return '#2ECC71';
      case 'match_milestone': return '#3498DB';
      default: return theme.colors.primary;
    }
  };

  const formatDate = (date: Date): string => {
    const now = new Date();
    const diffDays = Math.floor((now.getTime() - new Date(date).getTime()) / (1000 * 60 * 60 * 24));
    
    if (diffDays === 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays} days ago`;
    if (diffDays < 30) return `${Math.floor(diffDays / 7)} weeks ago`;
    if (diffDays < 365) return `${Math.floor(diffDays / 30)} months ago`;
    
    return new Date(date).toLocaleDateString();
  };

  const renderMilestone = (milestone: JourneyMilestone, index: number) => {
    const isLast = index === milestones.length - 1;
    const color = getMilestoneColor(milestone.type);

    return (
      <Animated.View
        key={milestone.id}
        style={[
          styles.milestoneContainer,
          { opacity: fadeAnims[index] },
        ]}
      >
        <View style={styles.timeline}>
          <View
            style={[
              styles.dot,
              { backgroundColor: color },
            ]}
          >
            <Ionicons
              name={getMilestoneIcon(milestone.type) as any}
              size={16}
              color="white"
            />
          </View>
          {!isLast && (
            <View
              style={[
                styles.line,
                { backgroundColor: theme.colors.border },
              ]}
            />
          )}
        </View>

        <TouchableOpacity
          style={[styles.milestoneContent, { backgroundColor: theme.colors.card }]}
          activeOpacity={0.8}
        >
          <View style={styles.milestoneHeader}>
            <Text style={[styles.milestoneTitle, { color: theme.colors.text }]}>
              {milestone.title}
            </Text>
            <Text style={[styles.milestoneDate, { color: theme.colors.textSecondary }]}>
              {formatDate(milestone.achievedAt)}
            </Text>
          </View>
          
          <Text style={[styles.milestoneDescription, { color: theme.colors.textSecondary }]}>
            {milestone.description}
          </Text>

          {milestone.reward && (
            <View style={[styles.reward, { backgroundColor: theme.colors.surface }]}>
              <Ionicons name="gift" size={14} color={theme.colors.primary} />
              <Text style={[styles.rewardText, { color: theme.colors.primary }]}>
                {milestone.reward}
              </Text>
            </View>
          )}
        </TouchableOpacity>
      </Animated.View>
    );
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <LinearGradient
        colors={[theme.colors.primary + '20', 'transparent']}
        style={styles.headerGradient}
      >
        <Text style={[styles.headerTitle, { color: theme.colors.text }]}>
          Your Spark Journey
        </Text>
        <Text style={[styles.headerSubtitle, { color: theme.colors.textSecondary }]}>
          {milestones.length} milestones achieved
        </Text>
      </LinearGradient>

      <View style={[styles.currentStreak, { backgroundColor: theme.colors.surface }]}>
        <Ionicons name="flame" size={24} color={theme.colors.primary} />
        <View style={styles.streakInfo}>
          <Text style={[styles.streakValue, { color: theme.colors.text }]}>
            {userProfile.stats.currentStreak} days
          </Text>
          <Text style={[styles.streakLabel, { color: theme.colors.textSecondary }]}>
            Current streak
          </Text>
        </View>
      </View>
    </View>
  );

  if (milestones.length === 0) {
    return (
      <View style={styles.emptyState}>
        <Ionicons name="compass" size={48} color={theme.colors.textSecondary} />
        <Text style={[styles.emptyTitle, { color: theme.colors.text }]}>
          Your journey begins now!
        </Text>
        <Text style={[styles.emptyText, { color: theme.colors.textSecondary }]}>
          Start dating and earning badges to build your Spark Journey
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {renderHeader()}
      
      <ScrollView
        style={styles.milestones}
        showsVerticalScrollIndicator={false}
      >
        {milestones.map((milestone, index) => renderMilestone(milestone, index))}
        
        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: theme.colors.textSecondary }]}>
            Keep dating to unlock more milestones!
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    marginBottom: 24,
  },
  headerGradient: {
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
  },
  currentStreak: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
    gap: 12,
  },
  streakInfo: {
    flex: 1,
  },
  streakValue: {
    fontSize: 18,
    fontWeight: '600',
  },
  streakLabel: {
    fontSize: 13,
    marginTop: 2,
  },
  milestones: {
    flex: 1,
  },
  milestoneContainer: {
    flexDirection: 'row',
    marginBottom: 20,
  },
  timeline: {
    width: 40,
    alignItems: 'center',
  },
  dot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  line: {
    position: 'absolute',
    top: 32,
    width: 2,
    height: '100%',
  },
  milestoneContent: {
    flex: 1,
    marginLeft: 12,
    padding: 16,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  milestoneHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  milestoneTitle: {
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
    marginRight: 8,
  },
  milestoneDate: {
    fontSize: 12,
  },
  milestoneDescription: {
    fontSize: 14,
    lineHeight: 20,
  },
  reward: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    alignSelf: 'flex-start',
  },
  rewardText: {
    fontSize: 13,
    fontWeight: '500',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 48,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 14,
    textAlign: 'center',
    paddingHorizontal: 32,
  },
  footer: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  footerText: {
    fontSize: 14,
    fontStyle: 'italic',
  },
});