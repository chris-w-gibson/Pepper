import type { KyselyDatabase, Transaction } from '../db';
import type { Database, PersonaType } from '@pepper/shared/db-types';
import { sql } from 'kysely';

export interface CompatibilityScore {
  personaA: PersonaType;
  personaB: PersonaType;
  score: number;
  boost: number;
  insights: Record<string, any>;
}

export interface MatchCandidate {
  userId: string;
  personaType: PersonaType;
  distance: number;
  baseScore: number;
  personaBoost: number;
  finalScore: number;
  compatibilityInsights?: Record<string, any>;
}

export interface DiscoveryBoostSettings {
  enablePersonaBoost: boolean;
  maxBoostMultiplier: number;
  distanceDecayFactor: number;
  personalityWeight: number;
}

export const PersonaMatchBoostService = {
  async getCompatibilityScore(
    db: KyselyDatabase | Transaction<Database>,
    personaA: PersonaType,
    personaB: PersonaType,
  ): Promise<CompatibilityScore> {
    const compatibility = await db
      .selectFrom('persona_compatibility')
      .selectAll()
      .where('persona_a', '=', personaA)
      .where('persona_b', '=', personaB)
      .executeTakeFirst();

    if (compatibility) {
      return {
        personaA,
        personaB,
        score: Number(compatibility.compatibility_score),
        boost: compatibility.discovery_boost,
        insights: compatibility.interaction_insights,
      };
    }

    // Calculate dynamic compatibility for combinations not in the matrix
    const dynamicScore = this.calculateDynamicCompatibility(personaA, personaB);
    return {
      personaA,
      personaB,
      score: dynamicScore.score,
      boost: dynamicScore.boost,
      insights: dynamicScore.insights,
    };
  },

  async enhanceMatchCandidates(
    db: KyselyDatabase | Transaction<Database>,
    userId: string,
    candidates: Array<{ userId: string; baseScore: number; distance: number }>,
    settings: DiscoveryBoostSettings = {
      enablePersonaBoost: true,
      maxBoostMultiplier: 1.5,
      distanceDecayFactor: 0.1,
      personalityWeight: 0.3,
    },
  ): Promise<MatchCandidate[]> {
    if (!settings.enablePersonaBoost || candidates.length === 0) {
      return candidates.map((c) => ({
        ...c,
        personaType: 'undeclared' as PersonaType,
        personaBoost: 0,
        finalScore: c.baseScore,
      }));
    }

    // Get user's persona
    const userPersona = await this.getUserPersona(db, userId);

    // Get candidate personas
    const candidateIds = candidates.map((c) => c.userId);
    const candidatePersonas = await this.getCandidatePersonas(db, candidateIds);

    const enhancedCandidates: MatchCandidate[] = [];

    for (const candidate of candidates) {
      const candidatePersona = candidatePersonas[candidate.userId] || 'undeclared';

      // Get compatibility score
      const compatibility = await this.getCompatibilityScore(db, userPersona, candidatePersona);

      // Calculate persona boost
      const personaBoost = this.calculatePersonaBoost(
        compatibility.score,
        compatibility.boost,
        candidate.distance,
        settings,
      );

      // Apply boost to final score
      const finalScore =
        candidate.baseScore + candidate.baseScore * personaBoost * settings.personalityWeight;

      enhancedCandidates.push({
        userId: candidate.userId,
        personaType: candidatePersona,
        distance: candidate.distance,
        baseScore: candidate.baseScore,
        personaBoost,
        finalScore,
        compatibilityInsights: compatibility.insights,
      });
    }

    // Sort by final score
    return enhancedCandidates.sort((a, b) => b.finalScore - a.finalScore);
  },

  async updateCompatibilityMatrix(
    db: KyselyDatabase | Transaction<Database>,
    learningData: Array<{
      personaA: PersonaType;
      personaB: PersonaType;
      matchSuccess: boolean;
      conversationQuality: number;
      meetingSuccess?: boolean;
    }>,
  ): Promise<void> {
    for (const data of learningData) {
      const successScore = this.calculateSuccessScore(
        data.matchSuccess,
        data.conversationQuality,
        data.meetingSuccess,
      );

      await db
        .insertInto('persona_compatibility')
        .values({
          persona_a: data.personaA,
          persona_b: data.personaB,
          compatibility_score: successScore.score,
          discovery_boost: successScore.boost,
          interaction_insights: sql`${JSON.stringify(successScore.insights)}::jsonb`,
        })
        .onConflict((oc) =>
          oc.columns(['persona_a', 'persona_b']).doUpdateSet({
            compatibility_score: sql`(compatibility_score * 0.8) + (${successScore.score} * 0.2)`,
            discovery_boost: successScore.boost,
            interaction_insights: sql`${JSON.stringify(successScore.insights)}::jsonb`,
            updated_at: sql`NOW()`,
          }),
        )
        .execute();

      // Also update the reverse combination if different personas
      if (data.personaA !== data.personaB) {
        await db
          .insertInto('persona_compatibility')
          .values({
            persona_a: data.personaB,
            persona_b: data.personaA,
            compatibility_score: successScore.score,
            discovery_boost: successScore.boost,
            interaction_insights: sql`${JSON.stringify(successScore.insights)}::jsonb`,
          })
          .onConflict((oc) =>
            oc.columns(['persona_a', 'persona_b']).doUpdateSet({
              compatibility_score: sql`(compatibility_score * 0.8) + (${successScore.score} * 0.2)`,
              discovery_boost: successScore.boost,
              interaction_insights: sql`${JSON.stringify(successScore.insights)}::jsonb`,
              updated_at: sql`NOW()`,
            }),
          )
          .execute();
      }
    }
  },

  async getPersonaMatchInsights(
    db: KyselyDatabase | Transaction<Database>,
    personaType: PersonaType,
  ): Promise<{
    bestMatches: Array<{ persona: PersonaType; score: number; reason: string }>;
    challengingMatches: Array<{ persona: PersonaType; score: number; tips: string[] }>;
    overallStats: {
      averageCompatibility: number;
      strongConnections: number;
      growthOpportunities: number;
    };
  }> {
    const compatibilities = await db
      .selectFrom('persona_compatibility')
      .selectAll()
      .where('persona_a', '=', personaType)
      .orderBy('compatibility_score', 'desc')
      .execute();

    const bestMatches = compatibilities
      .filter((c) => Number(c.compatibility_score) >= 0.7)
      .slice(0, 3)
      .map((c) => ({
        persona: c.persona_b,
        score: Number(c.compatibility_score),
        reason: this.generateCompatibilityReason(
          personaType,
          c.persona_b,
          Number(c.compatibility_score),
        ),
      }));

    const challengingMatches = compatibilities
      .filter((c) => Number(c.compatibility_score) < 0.6)
      .slice(0, 2)
      .map((c) => ({
        persona: c.persona_b,
        score: Number(c.compatibility_score),
        tips: this.generateImprovementTips(personaType, c.persona_b),
      }));

    const scores = compatibilities.map((c) => Number(c.compatibility_score));
    const averageCompatibility = scores.reduce((sum, score) => sum + score, 0) / scores.length || 0;
    const strongConnections = scores.filter((score) => score >= 0.75).length;
    const growthOpportunities = scores.filter((score) => score < 0.6).length;

    return {
      bestMatches,
      challengingMatches,
      overallStats: {
        averageCompatibility,
        strongConnections,
        growthOpportunities,
      },
    };
  },

  calculateDynamicCompatibility(
    personaA: PersonaType,
    personaB: PersonaType,
  ): { score: number; boost: number; insights: Record<string, any> } {
    // Personality trait vectors for dynamic calculation
    const traitVectors: Record<PersonaType, Record<string, number>> = {
      thrill_chaser: { energy: 0.9, planning: 0.2, social: 0.8, consistency: 0.3, adventure: 0.9 },
      focus_flame: { energy: 0.6, planning: 0.8, social: 0.5, consistency: 0.9, adventure: 0.4 },
      spark_connector: {
        energy: 0.8,
        planning: 0.3,
        social: 0.9,
        consistency: 0.4,
        adventure: 0.7,
      },
      easy_breezy: { energy: 0.4, planning: 0.2, social: 0.6, consistency: 0.6, adventure: 0.5 },
      steady_anchor: { energy: 0.5, planning: 0.9, social: 0.4, consistency: 0.9, adventure: 0.2 },
      plan_flare: { energy: 0.7, planning: 0.9, social: 0.7, consistency: 0.8, adventure: 0.6 },
      undeclared: { energy: 0.5, planning: 0.5, social: 0.5, consistency: 0.5, adventure: 0.5 },
    };

    const vectorA = traitVectors[personaA];
    const vectorB = traitVectors[personaB];

    // Calculate trait compatibility
    let compatibilitySum = 0;
    let totalTraits = 0;

    for (const trait in vectorA) {
      const diff = Math.abs(vectorA[trait] - vectorB[trait]);
      // Some traits work well when similar, others when complementary
      const compatibility =
        trait === 'energy' || trait === 'social'
          ? 1 - diff // Similar is better
          : 1 - diff * 0.7; // Some difference can be good

      compatibilitySum += compatibility;
      totalTraits++;
    }

    const baseScore = compatibilitySum / totalTraits;

    // Apply persona-specific bonuses/penalties
    let bonus = 0;
    if (personaA === personaB) {
      bonus = 0.1; // Same persona bonus
    } else if (this.areComplementaryPersonas(personaA, personaB)) {
      bonus = 0.15; // Complementary bonus
    }

    const finalScore = Math.min(baseScore + bonus, 1.0);
    const boost = Math.floor(finalScore * 20); // 0-20 boost points

    return {
      score: finalScore,
      boost,
      insights: {
        trait_similarity: baseScore,
        complementary_bonus: bonus,
        dominant_traits: this.getDominantTraits(vectorA, vectorB),
      },
    };
  },

  calculatePersonaBoost(
    compatibilityScore: number,
    baseBoost: number,
    distance: number,
    settings: DiscoveryBoostSettings,
  ): number {
    // Distance decay: closer users get more boost
    const distanceMultiplier = Math.exp(-distance * settings.distanceDecayFactor);

    // Compatibility multiplier
    const compatibilityMultiplier = Math.pow(compatibilityScore, 2);

    // Calculate final boost
    const rawBoost = (baseBoost / 20) * compatibilityMultiplier * distanceMultiplier;

    return Math.min(rawBoost, settings.maxBoostMultiplier - 1);
  },

  calculateSuccessScore(
    matchSuccess: boolean,
    conversationQuality: number, // 0-5 scale
    meetingSuccess?: boolean,
  ): { score: number; boost: number; insights: Record<string, any> } {
    let score = 0;

    // Match success contributes 30%
    score += matchSuccess ? 0.3 : 0;

    // Conversation quality contributes 50%
    score += (conversationQuality / 5) * 0.5;

    // Meeting success contributes 20%
    if (meetingSuccess !== undefined) {
      score += meetingSuccess ? 0.2 : 0;
    } else {
      // If no meeting data, redistribute to conversation quality
      score += (conversationQuality / 5) * 0.2;
    }

    const boost = Math.floor(score * 25); // 0-25 boost points

    return {
      score,
      boost,
      insights: {
        match_success: matchSuccess,
        conversation_quality: conversationQuality,
        meeting_success: meetingSuccess,
        calculated_at: new Date().toISOString(),
      },
    };
  },

  async getUserPersona(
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

  async getCandidatePersonas(
    db: KyselyDatabase | Transaction<Database>,
    userIds: string[],
  ): Promise<Record<string, PersonaType>> {
    const results = await db
      .selectFrom('user_personas')
      .select(['user_id', 'persona_type'])
      .where('user_id', 'in', userIds)
      .execute();

    return results.reduce(
      (acc, result) => {
        acc[result.user_id] = result.persona_type;
        return acc;
      },
      {} as Record<string, PersonaType>,
    );
  },

  areComplementaryPersonas(personaA: PersonaType, personaB: PersonaType): boolean {
    const complementaryPairs = [
      ['thrill_chaser', 'easy_breezy'],
      ['focus_flame', 'steady_anchor'],
      ['spark_connector', 'plan_flare'],
    ];

    return complementaryPairs.some(
      (pair) => pair.includes(personaA) && pair.includes(personaB) && personaA !== personaB,
    );
  },

  getDominantTraits(vectorA: Record<string, number>, vectorB: Record<string, number>): string[] {
    const traits: string[] = [];

    for (const trait in vectorA) {
      if (vectorA[trait] > 0.7 && vectorB[trait] > 0.7) {
        traits.push(`shared_${trait}`);
      } else if (Math.abs(vectorA[trait] - vectorB[trait]) > 0.5) {
        traits.push(`contrasting_${trait}`);
      }
    }

    return traits;
  },

  generateCompatibilityReason(personaA: PersonaType, personaB: PersonaType, score: number): string {
    const reasons: Record<string, Record<string, string>> = {
      thrill_chaser: {
        thrill_chaser: 'Both love adventure and excitement',
        spark_connector: 'High energy matches create electric connections',
        easy_breezy: 'Perfect balance of excitement and chill vibes',
      },
      focus_flame: {
        focus_flame: 'Shared values and intentional dating approach',
        steady_anchor: 'Both seek meaningful, lasting connections',
        plan_flare: 'Thoughtful approaches complement each other',
      },
      spark_connector: {
        spark_connector: 'Social butterflies who love meeting new people',
        thrill_chaser: 'Adventure and spontaneity create magic',
        plan_flare: 'Organized fun with room for surprises',
      },
    };

    return (
      reasons[personaA]?.[personaB] ||
      reasons[personaB]?.[personaA] ||
      'Complementary personalities that can learn from each other'
    );
  },

  generateImprovementTips(personaA: PersonaType, personaB: PersonaType): string[] {
    const tipMap: Record<string, Record<string, string[]>> = {
      thrill_chaser: {
        steady_anchor: [
          'Try planning some dates in advance',
          'Show consistency in communication',
          'Appreciate their thoughtful approach',
        ],
      },
      focus_flame: {
        spark_connector: [
          'Be open to more spontaneous activities',
          'Embrace their social energy',
          'Try group dates or social events',
        ],
      },
    };

    return (
      tipMap[personaA]?.[personaB] || [
        'Focus on finding common interests',
        'Communicate openly about expectations',
        'Be patient with different communication styles',
      ]
    );
  },
};
