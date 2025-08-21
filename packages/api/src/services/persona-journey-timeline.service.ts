import type { KyselyDatabase, Transaction } from '../db';
import type { Database, PersonaType, PersonaJourneyMilestonesTable } from '@pepper/shared/db-types';
import { sql } from 'kysely';

export interface JourneyMilestone {
  id: string;
  type: string;
  title: string;
  description: string | null;
  iconKey: string | null;
  occurredAt: Date;
  metadata: Record<string, any>;
}

export interface JourneyTimeline {
  userId: string;
  milestones: JourneyMilestone[];
  totalMilestones: number;
  firstMilestoneDate: Date | null;
  lastMilestoneDate: Date | null;
}

export const PersonaJourneyTimelineService = {
  async getUserTimeline(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
    limit = 20,
    offset = 0,
  ): Promise<JourneyTimeline> {
    const milestones = await db
      .selectFrom('persona_journey_milestones')
      .selectAll()
      .where('user_id', '=', userId)
      .orderBy('occurred_at', 'desc')
      .limit(limit)
      .offset(offset)
      .execute();

    const stats = await db
      .selectFrom('persona_journey_milestones')
      .select([
        sql<number>`COUNT(*)`.as('total'),
        sql<Date>`MIN(occurred_at)`.as('first_date'),
        sql<Date>`MAX(occurred_at)`.as('last_date'),
      ])
      .where('user_id', '=', userId)
      .executeTakeFirst();

    return {
      userId,
      milestones: milestones.map((m) => ({
        id: m.id,
        type: m.milestone_type,
        title: m.display_title,
        description: m.display_description,
        iconKey: m.icon_key,
        occurredAt: m.occurred_at,
        metadata: m.milestone_data,
      })),
      totalMilestones: Number(stats?.total || 0),
      firstMilestoneDate: stats?.first_date || null,
      lastMilestoneDate: stats?.last_date || null,
    };
  },

  async addPersonaChangeMilestone(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
    fromPersona: PersonaType | null,
    toPersona: PersonaType,
    triggerType: string,
  ): Promise<string> {
    const personaNames: Record<PersonaType, string> = {
      thrill_chaser: 'Thrill Chaser',
      focus_flame: 'Focus Flame',
      spark_connector: 'Spark Connector',
      easy_breezy: 'Easy Breezy',
      steady_anchor: 'Steady Anchor',
      plan_flare: 'Plan Flare',
      undeclared: 'Undeclared',
    };

    const title = fromPersona
      ? `Evolved from ${personaNames[fromPersona]} to ${personaNames[toPersona]}`
      : `Discovered your ${personaNames[toPersona]} persona`;

    const description = this.generateEvolutionDescription(fromPersona, toPersona, triggerType);

    const milestone = await db
      .insertInto('persona_journey_milestones')
      .values({
        user_id: userId,
        milestone_type: 'persona_change',
        milestone_data: sql`${JSON.stringify({
          from_persona: fromPersona,
          to_persona: toPersona,
          trigger_type: triggerType,
        })}::jsonb`,
        display_title: title,
        display_description: description,
        icon_key: 'persona_evolution',
        occurred_at: sql`NOW()`,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    return milestone.id;
  },

  async addBadgeMilestone(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
    badgeName: string,
    badgeTier: number,
    category: string,
  ): Promise<string> {
    const tierNames = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'];
    const title = `Earned ${tierNames[badgeTier - 1] || 'Tier ' + badgeTier} ${badgeName}`;
    const description = `Achievement unlocked in ${category}`;

    const milestone = await db
      .insertInto('persona_journey_milestones')
      .values({
        user_id: userId,
        milestone_type: 'badge_earned',
        milestone_data: sql`${JSON.stringify({
          badge_name: badgeName,
          badge_tier: badgeTier,
          category: category,
        })}::jsonb`,
        display_title: title,
        display_description: description,
        icon_key: 'badge_achievement',
        occurred_at: sql`NOW()`,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    return milestone.id;
  },

  async addStreakMilestone(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
    streakType: string,
    streakCount: number,
  ): Promise<string> {
    const title = `${streakCount}-day ${streakType} streak!`;
    const description = this.generateStreakDescription(streakType, streakCount);

    const milestone = await db
      .insertInto('persona_journey_milestones')
      .values({
        user_id: userId,
        milestone_type: 'streak_achieved',
        milestone_data: sql`${JSON.stringify({
          streak_type: streakType,
          streak_count: streakCount,
        })}::jsonb`,
        display_title: title,
        display_description: description,
        icon_key: 'streak_fire',
        occurred_at: sql`NOW()`,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    return milestone.id;
  },

  async addCompatibilityMilestone(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
    matchedUserId: string,
    compatibilityScore: number,
    bothPersonas: { user: PersonaType; match: PersonaType },
  ): Promise<string> {
    const title = `Perfect Match: ${Math.round(compatibilityScore * 100)}% compatibility`;
    const description = 'Your personas complement each other beautifully';

    const milestone = await db
      .insertInto('persona_journey_milestones')
      .values({
        user_id: userId,
        milestone_type: 'high_compatibility_match',
        milestone_data: sql`${JSON.stringify({
          matched_user_id: matchedUserId,
          compatibility_score: compatibilityScore,
          user_persona: bothPersonas.user,
          match_persona: bothPersonas.match,
        })}::jsonb`,
        display_title: title,
        display_description: description,
        icon_key: 'compatibility_star',
        occurred_at: sql`NOW()`,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    return milestone.id;
  },

  async getMilestonesByType(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
    type: string,
    limit = 10,
  ): Promise<JourneyMilestone[]> {
    const milestones = await db
      .selectFrom('persona_journey_milestones')
      .selectAll()
      .where('user_id', '=', userId)
      .where('milestone_type', '=', type)
      .orderBy('occurred_at', 'desc')
      .limit(limit)
      .execute();

    return milestones.map((m) => ({
      id: m.id,
      type: m.milestone_type,
      title: m.display_title,
      description: m.display_description,
      iconKey: m.icon_key,
      occurredAt: m.occurred_at,
      metadata: m.milestone_data,
    }));
  },

  async getTimelineStats(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
  ): Promise<{
    totalMilestones: number;
    milestonesByType: Record<string, number>;
    mostActiveMonth: { month: string; count: number } | null;
    currentStreak: number;
  }> {
    const typeStats = await db
      .selectFrom('persona_journey_milestones')
      .select(['milestone_type', sql<number>`COUNT(*)`.as('count')])
      .where('user_id', '=', userId)
      .groupBy('milestone_type')
      .execute();

    const monthlyStats = await db
      .selectFrom('persona_journey_milestones')
      .select([
        sql<string>`TO_CHAR(occurred_at, 'YYYY-MM')`.as('month'),
        sql<number>`COUNT(*)`.as('count'),
      ])
      .where('user_id', '=', userId)
      .groupBy(sql`TO_CHAR(occurred_at, 'YYYY-MM')`)
      .orderBy(sql`COUNT(*)`, 'desc')
      .limit(1)
      .executeTakeFirst();

    const recentMilestones = await db
      .selectFrom('persona_journey_milestones')
      .select('occurred_at')
      .where('user_id', '=', userId)
      .where('occurred_at', '>=', sql`NOW() - INTERVAL '30 days'`)
      .orderBy('occurred_at', 'desc')
      .execute();

    const currentStreak = this.calculateCurrentStreak(recentMilestones.map((m) => m.occurred_at));

    const milestonesByType = typeStats.reduce(
      (acc, stat) => {
        acc[stat.milestone_type] = Number(stat.count);
        return acc;
      },
      {} as Record<string, number>,
    );

    return {
      totalMilestones: Object.values(milestonesByType).reduce((sum, count) => sum + count, 0),
      milestonesByType,
      mostActiveMonth: monthlyStats
        ? {
            month: monthlyStats.month,
            count: Number(monthlyStats.count),
          }
        : null,
      currentStreak,
    };
  },

  generateEvolutionDescription(
    fromPersona: PersonaType | null,
    toPersona: PersonaType,
    triggerType: string,
  ): string {
    const triggerDescriptions: Record<string, string> = {
      quiz_retake: 'Your answers revealed new insights about your dating style',
      behavior_analysis: 'Your dating patterns showed a natural evolution',
      streak_achievement: 'Consistency unlocked a deeper understanding',
      badge_earned: 'Your achievements revealed your true persona',
      review_pattern: 'Your reviews painted a clear picture',
      manual_change: 'You chose to embrace a new identity',
      weekly_review: 'Weekly reflection brought clarity',
    };

    return triggerDescriptions[triggerType] || 'Your journey continues to evolve';
  },

  generateStreakDescription(streakType: string, count: number): string {
    const descriptions: Record<string, string[]> = {
      conversation: [
        'Keep the conversations flowing!',
        "You're a communication champion!",
        'Master of meaningful connections!',
      ],
      dating: [
        'Putting yourself out there consistently!',
        'Dating game strong!',
        'Love the dedication to meeting new people!',
      ],
      activity: [
        'Daily active and loving it!',
        'Consistency is your superpower!',
        'Unstoppable momentum!',
      ],
    };

    const index = count < 7 ? 0 : count < 30 ? 1 : 2;
    return descriptions[streakType]?.[index] || 'Amazing streak!';
  },

  calculateCurrentStreak(dates: Date[]): number {
    if (dates.length === 0) return 0;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let streak = 0;
    let currentDate = new Date(today);

    for (let i = 0; i < 30; i++) {
      const hasActivity = dates.some((date) => {
        const d = new Date(date);
        d.setHours(0, 0, 0, 0);
        return d.getTime() === currentDate.getTime();
      });

      if (hasActivity) {
        streak++;
        currentDate.setDate(currentDate.getDate() - 1);
      } else if (i === 0) {
        // No activity today, check if yesterday had activity
        currentDate.setDate(currentDate.getDate() - 1);
        const hasYesterdayActivity = dates.some((date) => {
          const d = new Date(date);
          d.setHours(0, 0, 0, 0);
          return d.getTime() === currentDate.getTime();
        });

        if (!hasYesterdayActivity) {
          break;
        }
      } else {
        break;
      }
    }

    return streak;
  },
};
