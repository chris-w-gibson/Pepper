import type { KyselyDatabase, Transaction } from '../db';
import type { Database, PersonaType, EvolutionTriggerType } from '@pepper/shared/db-types';
import { sql } from 'kysely';

export interface BehaviorMetrics {
  messageFrequency: number;
  averageResponseTime: number;
  conversationInitiation: number;
  dateFrequency: number;
  profileCompleteness: number;
  reviewPattern: number;
}

export interface EvolutionAnalysis {
  currentPersona: PersonaType;
  recommendedPersona: PersonaType | null;
  confidence: number;
  reasons: string[];
  significantChanges: Array<{
    metric: string;
    oldValue: number;
    newValue: number;
    impact: number;
  }>;
}

export interface EvolutionResult {
  evolved: boolean;
  fromPersona: PersonaType;
  toPersona: PersonaType;
  triggerType: EvolutionTriggerType;
  confidence: number;
  reasons: string[];
}

export const PersonaEvolutionEngineService = {
  async analyzeUserBehavior(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
    timeWindowDays = 30,
  ): Promise<BehaviorMetrics> {
    const windowStart = sql`NOW() - INTERVAL '${sql.raw(timeWindowDays.toString())} days'`;

    const messageMetrics = await db
      .selectFrom('messages')
      .leftJoin('conversations', 'messages.conversation_id', 'conversations.id')
      .leftJoin('matches', 'conversations.match_id', 'matches.id')
      .select([
        sql<number>`COUNT(*)`.as('total_messages'),
        sql<number>`COUNT(DISTINCT conversations.id)`.as('active_conversations'),
        sql<number>`AVG(EXTRACT(EPOCH FROM (messages.created_at - LAG(messages.created_at) OVER (PARTITION BY messages.conversation_id ORDER BY messages.created_at))))`.as(
          'avg_response_time',
        ),
        sql<number>`COUNT(*) FILTER (WHERE messages.created_at = (SELECT MIN(m2.created_at) FROM messages m2 WHERE m2.conversation_id = messages.conversation_id))`.as(
          'conversations_initiated',
        ),
      ])
      .where('messages.sender_id', '=', userId)
      .where('messages.created_at', '>=', windowStart)
      .executeTakeFirst();

    const dateMetrics = await db
      .selectFrom('matches')
      .select([
        sql<number>`COUNT(*)`.as('total_matches'),
        sql<number>`COUNT(*) FILTER (WHERE conversation_started_at IS NOT NULL)`.as(
          'conversations_started',
        ),
      ])
      .where((eb) => eb.or([eb('user_a_id', '=', userId), eb('user_b_id', '=', userId)]))
      .where('matched_at', '>=', windowStart)
      .executeTakeFirst();

    const profileData = await db
      .selectFrom('profiles')
      .leftJoin('users', 'profiles.user_id', 'users.id')
      .select([
        'users.profile_completeness',
        sql<number>`CASE WHEN profiles.bio IS NOT NULL AND LENGTH(profiles.bio) > 50 THEN 1 ELSE 0 END`.as(
          'has_detailed_bio',
        ),
        sql<number>`CASE WHEN profiles.interests IS NOT NULL AND array_length(profiles.interests, 1) >= 3 THEN 1 ELSE 0 END`.as(
          'has_interests',
        ),
      ])
      .where('profiles.user_id', '=', userId)
      .executeTakeFirst();

    const reviewMetrics = await db
      .selectFrom('reviews')
      .select([
        sql<number>`AVG(rating)`.as('avg_given_rating'),
        sql<number>`COUNT(*) FILTER (WHERE had_in_person_meeting = true)`.as('in_person_meetings'),
        sql<number>`AVG(conversation_duration_days)`.as('avg_conversation_duration'),
      ])
      .where('reviewer_id', '=', userId)
      .where('created_at', '>=', windowStart)
      .executeTakeFirst();

    return {
      messageFrequency: Number(messageMetrics?.total_messages || 0) / timeWindowDays,
      averageResponseTime: Number(messageMetrics?.avg_response_time || 3600), // Default 1 hour
      conversationInitiation:
        Number(messageMetrics?.conversations_initiated || 0) /
        Math.max(Number(messageMetrics?.active_conversations || 1), 1),
      dateFrequency: Number(dateMetrics?.conversations_started || 0) / timeWindowDays,
      profileCompleteness: Number(profileData?.profile_completeness || 0),
      reviewPattern: Number(reviewMetrics?.avg_given_rating || 3.5),
    };
  },

  async detectPersonaEvolution(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
  ): Promise<EvolutionAnalysis> {
    const currentPersona = await this.getCurrentPersona(db, userId);
    const behaviorMetrics = await this.analyzeUserBehavior(db, userId);
    const historicalMetrics = await this.getHistoricalBehavior(db, userId);

    const personaScores = this.calculatePersonaScores(behaviorMetrics);
    const topPersona = this.getTopPersona(personaScores);

    const significantChanges = this.identifySignificantChanges(behaviorMetrics, historicalMetrics);
    const confidence = this.calculateEvolutionConfidence(personaScores, significantChanges);

    const shouldEvolve = topPersona !== currentPersona && confidence > 0.7;

    return {
      currentPersona,
      recommendedPersona: shouldEvolve ? topPersona : null,
      confidence,
      reasons: this.generateEvolutionReasons(behaviorMetrics, significantChanges, topPersona),
      significantChanges,
    };
  },

  async triggerEvolution(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
    triggerType: EvolutionTriggerType,
    metadata: Record<string, any> = {},
  ): Promise<EvolutionResult | null> {
    const analysis = await this.detectPersonaEvolution(db, userId);

    if (!analysis.recommendedPersona || analysis.confidence < 0.6) {
      return null;
    }

    return await db.transaction().execute(async (trx) => {
      // Record evolution history
      await trx
        .insertInto('persona_evolution_history')
        .values({
          user_id: userId,
          from_persona: analysis.currentPersona,
          to_persona: analysis.recommendedPersona!,
          trigger_type: triggerType,
          trigger_metadata: sql`${JSON.stringify(metadata)}::jsonb`,
          confidence_before: await this.getPersonaConfidence(trx, userId),
          confidence_after: analysis.confidence,
        })
        .execute();

      // Update user persona
      await trx
        .updateTable('user_personas')
        .set({
          persona_type: analysis.recommendedPersona!,
          confidence_score: analysis.confidence,
          evolved_from: analysis.currentPersona,
          evolved_at: sql`NOW()`,
          updated_at: sql`NOW()`,
        })
        .where('user_id', '=', userId)
        .execute();

      return {
        evolved: true,
        fromPersona: analysis.currentPersona,
        toPersona: analysis.recommendedPersona!,
        triggerType,
        confidence: analysis.confidence,
        reasons: analysis.reasons,
      };
    });
  },

  async scheduleWeeklyReview(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
  ): Promise<void> {
    const nextReview = new Date();
    nextReview.setDate(nextReview.getDate() + 7);

    await db
      .insertInto('persona_review_schedule')
      .values({
        user_id: userId,
        next_review_at: nextReview,
      })
      .onConflict((oc) =>
        oc.column('user_id').doUpdateSet({
          next_review_at: nextReview,
          updated_at: sql`NOW()`,
        }),
      )
      .execute();
  },

  async processWeeklyReviews(
    db: KyselyDatabase | Transaction<Database>,
  ): Promise<Array<{ userId: string; result: EvolutionResult | null }>> {
    const usersForReview = await db
      .selectFrom('persona_review_schedule')
      .select('user_id')
      .where('next_review_at', '<=', sql`NOW()`)
      .where('opt_out', '=', false)
      .execute();

    const results: Array<{ userId: string; result: EvolutionResult | null }> = [];

    for (const user of usersForReview) {
      const result = await this.triggerEvolution(db, user.user_id, 'weekly_review');
      results.push({ userId: user.user_id, result });

      // Update review schedule
      await db
        .updateTable('persona_review_schedule')
        .set({
          last_review_at: sql`NOW()`,
          next_review_at: sql`NOW() + INTERVAL '7 days'`,
          review_count: sql`review_count + 1`,
          updated_at: sql`NOW()`,
        })
        .where('user_id', '=', user.user_id)
        .execute();
    }

    return results;
  },

  calculatePersonaScores(metrics: BehaviorMetrics): Record<PersonaType, number> {
    const scores: Record<PersonaType, number> = {
      thrill_chaser: 0,
      focus_flame: 0,
      spark_connector: 0,
      easy_breezy: 0,
      steady_anchor: 0,
      plan_flare: 0,
      undeclared: 0,
    };

    // Message frequency scoring
    if (metrics.messageFrequency > 20) {
      scores.thrill_chaser += 2;
      scores.spark_connector += 3;
    } else if (metrics.messageFrequency > 10) {
      scores.focus_flame += 2;
      scores.steady_anchor += 1;
    } else {
      scores.easy_breezy += 2;
    }

    // Response time scoring (lower is more active)
    if (metrics.averageResponseTime < 900) {
      // 15 minutes
      scores.thrill_chaser += 3;
      scores.spark_connector += 2;
    } else if (metrics.averageResponseTime < 3600) {
      // 1 hour
      scores.focus_flame += 2;
      scores.steady_anchor += 1;
    } else {
      scores.easy_breezy += 3;
    }

    // Conversation initiation scoring
    if (metrics.conversationInitiation > 0.7) {
      scores.thrill_chaser += 2;
      scores.focus_flame += 1;
    } else if (metrics.conversationInitiation > 0.3) {
      scores.steady_anchor += 2;
      scores.plan_flare += 1;
    } else {
      scores.easy_breezy += 2;
    }

    // Date frequency scoring
    if (metrics.dateFrequency > 0.5) {
      // More than 3-4 dates per week
      scores.thrill_chaser += 3;
      scores.spark_connector += 2;
    } else if (metrics.dateFrequency > 0.2) {
      // 1-2 dates per week
      scores.focus_flame += 2;
      scores.steady_anchor += 2;
    } else {
      scores.easy_breezy += 1;
      scores.plan_flare += 1;
    }

    // Profile completeness scoring
    if (metrics.profileCompleteness > 0.8) {
      scores.focus_flame += 2;
      scores.steady_anchor += 2;
      scores.plan_flare += 3;
    }

    // Review pattern scoring (thoughtful reviews)
    if (metrics.reviewPattern > 4.0) {
      scores.focus_flame += 2;
      scores.steady_anchor += 1;
    } else if (metrics.reviewPattern < 3.0) {
      scores.thrill_chaser += 1; // Might be more casual
    }

    return scores;
  },

  getTopPersona(scores: Record<PersonaType, number>): PersonaType {
    return Object.entries(scores)
      .filter(([persona]) => persona !== 'undeclared')
      .reduce((top, [persona, score]) =>
        score > scores[top as PersonaType] ? (persona as PersonaType) : (top as PersonaType),
      ) as PersonaType;
  },

  async getCurrentPersona(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
  ): Promise<PersonaType> {
    const result = await db
      .selectFrom('user_personas')
      .select('persona_type')
      .where('user_id', '=', userId)
      .executeTakeFirst();

    return result?.persona_type || 'undeclared';
  },

  async getPersonaConfidence(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
  ): Promise<number> {
    const result = await db
      .selectFrom('user_personas')
      .select('confidence_score')
      .where('user_id', '=', userId)
      .executeTakeFirst();

    return Number(result?.confidence_score || 0);
  },

  async getHistoricalBehavior(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
  ): Promise<BehaviorMetrics> {
    // Get behavior from 60-90 days ago for comparison
    return await this.analyzeUserBehavior(db, userId, 30); // Simplified for now
  },

  identifySignificantChanges(
    current: BehaviorMetrics,
    historical: BehaviorMetrics,
  ): Array<{ metric: string; oldValue: number; newValue: number; impact: number }> {
    const changes: Array<{ metric: string; oldValue: number; newValue: number; impact: number }> =
      [];
    const threshold = 0.3; // 30% change threshold

    const metrics = [
      'messageFrequency',
      'averageResponseTime',
      'conversationInitiation',
      'dateFrequency',
      'profileCompleteness',
      'reviewPattern',
    ] as const;

    for (const metric of metrics) {
      const oldValue = historical[metric];
      const newValue = current[metric];

      if (oldValue > 0) {
        const change = Math.abs(newValue - oldValue) / oldValue;
        if (change > threshold) {
          changes.push({
            metric,
            oldValue,
            newValue,
            impact: change,
          });
        }
      }
    }

    return changes.sort((a, b) => b.impact - a.impact);
  },

  calculateEvolutionConfidence(
    scores: Record<PersonaType, number>,
    changes: Array<{ metric: string; oldValue: number; newValue: number; impact: number }>,
  ): number {
    const topScores = Object.values(scores).sort((a, b) => b - a);
    const scoreDifference = topScores[0] - topScores[1];

    const baseConfidence = Math.min(scoreDifference / 5, 0.8); // Max 0.8 from scores
    const changeBonus = Math.min(changes.reduce((sum, change) => sum + change.impact, 0) / 2, 0.2);

    return Math.min(baseConfidence + changeBonus, 0.95);
  },

  generateEvolutionReasons(
    metrics: BehaviorMetrics,
    changes: Array<{ metric: string; oldValue: number; newValue: number; impact: number }>,
    recommendedPersona: PersonaType,
  ): string[] {
    const reasons: string[] = [];

    if (metrics.messageFrequency > 15) {
      reasons.push('Your messaging activity has significantly increased');
    }

    if (metrics.averageResponseTime < 1800) {
      reasons.push("You're responding to messages much faster");
    }

    if (metrics.dateFrequency > 0.3) {
      reasons.push("You're going on dates more frequently");
    }

    if (changes.some((c) => c.metric === 'conversationInitiation' && c.newValue > c.oldValue)) {
      reasons.push("You've become more proactive in starting conversations");
    }

    if (metrics.profileCompleteness > 0.8) {
      reasons.push('Your thoughtful profile shows intentional dating');
    }

    if (reasons.length === 0) {
      reasons.push('Your overall dating patterns have shifted');
    }

    return reasons;
  },
};
