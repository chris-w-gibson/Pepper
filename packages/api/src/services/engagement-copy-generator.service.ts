import type { KyselyDatabase, Transaction } from '../db';
import type { Database, PersonaType, PersonaContentType } from '@pepper/shared/db-types';
import { sql } from 'kysely';

export interface CopyVariant {
  id: string;
  text: string;
  variables: Array<{ name: string; description: string }>;
  effectivenessScore: number | null;
  usageCount: number;
}

export interface GeneratedCopy {
  contentType: PersonaContentType;
  personaType: PersonaType | null;
  text: string;
  variantId: string;
  variables: Record<string, string>;
}

export const EngagementCopyGeneratorService = {
  async getCopyForReveal(
    db: KyselyDatabase | Transaction<Database>,
    personaType: PersonaType,
    isNearMiss: boolean = false,
  ): Promise<GeneratedCopy> {
    const contentType: PersonaContentType = isNearMiss ? 'near_miss_teaser' : 'reveal_copy';

    const variants = await this.getActiveVariants(db, contentType, personaType);
    const selected = this.selectVariantByEffectiveness(variants);

    if (!selected) {
      return this.getDefaultCopy(contentType, personaType);
    }

    await this.incrementUsageCount(db, selected.id);

    const variables = this.populateVariables(selected, { personaType });

    return {
      contentType,
      personaType,
      text: this.interpolateVariables(selected.text, variables),
      variantId: selected.id,
      variables,
    };
  },

  async getNotificationCopy(
    db: KyselyDatabase | Transaction<Database>,
    personaType: PersonaType,
    notificationType: 'weekly_nudge' | 'journey_milestone',
  ): Promise<GeneratedCopy> {
    const contentType: PersonaContentType = notificationType as PersonaContentType;

    const variants = await this.getActiveVariants(db, contentType, personaType);
    const selected = this.selectVariantByEffectiveness(variants);

    if (!selected) {
      return this.getDefaultCopy(contentType, personaType);
    }

    await this.incrementUsageCount(db, selected.id);

    const variables = this.populateVariables(selected, { personaType });

    return {
      contentType,
      personaType,
      text: this.interpolateVariables(selected.text, variables),
      variantId: selected.id,
      variables,
    };
  },

  async getShareTagline(
    db: KyselyDatabase | Transaction<Database>,
    personaType: PersonaType,
  ): Promise<GeneratedCopy> {
    const contentType: PersonaContentType = 'share_tagline';

    const variants = await this.getActiveVariants(db, contentType, personaType);
    const selected = this.selectVariantByEffectiveness(variants);

    if (!selected) {
      return this.getDefaultCopy(contentType, personaType);
    }

    await this.incrementUsageCount(db, selected.id);

    const variables = this.populateVariables(selected, { personaType });

    return {
      contentType,
      personaType,
      text: this.interpolateVariables(selected.text, variables),
      variantId: selected.id,
      variables,
    };
  },

  async recordEngagement(
    db: KyselyDatabase | Transaction<Database>,
    variantId: string,
    engagementType: 'clicked' | 'shared' | 'completed',
  ): Promise<void> {
    const weightMap = {
      clicked: 0.3,
      shared: 0.5,
      completed: 1.0,
    };

    const weight = weightMap[engagementType];

    await db
      .updateTable('persona_content')
      .set({
        effectiveness_score: sql`
          CASE 
            WHEN effectiveness_score IS NULL THEN ${weight}
            ELSE (effectiveness_score * usage_count + ${weight}) / (usage_count + 1)
          END
        `,
        updated_at: sql`NOW()`,
      })
      .where('id', '=', variantId)
      .execute();
  },

  async createCopyVariant(
    db: KyselyDatabase | Transaction<Database>,
    contentType: PersonaContentType,
    personaType: PersonaType | null,
    text: string,
    variables: Array<{ name: string; description: string }> = [],
    variantGroup?: string,
  ): Promise<string> {
    const contentKey = this.generateContentKey(contentType, personaType);

    const result = await db
      .insertInto('persona_content')
      .values({
        content_type: contentType,
        persona_type: personaType,
        content_key: contentKey,
        content_text: text,
        variables: sql`${JSON.stringify(variables)}::jsonb`,
        variant_group: variantGroup,
        created_by: 'system',
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    return result.id;
  },

  async getActiveVariants(
    db: KyselyDatabase | Transaction<Database>,
    contentType: PersonaContentType,
    personaType: PersonaType | null = null,
  ): Promise<CopyVariant[]> {
    const query = db
      .selectFrom('persona_content')
      .selectAll()
      .where('content_type', '=', contentType)
      .where('is_active', '=', true);

    const variants = await (
      personaType
        ? query.where((eb) =>
            eb.or([eb('persona_type', '=', personaType), eb('persona_type', 'is', null)]),
          )
        : query.where('persona_type', 'is', null)
    ).execute();

    return variants.map((v) => ({
      id: v.id,
      text: v.content_text,
      variables: v.variables as Array<{ name: string; description: string }>,
      effectivenessScore: v.effectiveness_score,
      usageCount: v.usage_count,
    }));
  },

  selectVariantByEffectiveness(variants: CopyVariant[]): CopyVariant | null {
    if (variants.length === 0) return null;
    if (variants.length === 1) return variants[0];

    // Thompson sampling for multi-armed bandit
    const samples = variants.map((v) => {
      const alpha = (v.effectivenessScore || 0.5) * v.usageCount + 1;
      const beta = (1 - (v.effectivenessScore || 0.5)) * v.usageCount + 1;
      return {
        variant: v,
        sample: this.betaRandom(alpha, beta),
      };
    });

    samples.sort((a, b) => b.sample - a.sample);
    return samples[0].variant;
  },

  async incrementUsageCount(
    db: KyselyDatabase | Transaction<Database>,
    variantId: string,
  ): Promise<void> {
    await db
      .updateTable('persona_content')
      .set({
        usage_count: sql`usage_count + 1`,
        updated_at: sql`NOW()`,
      })
      .where('id', '=', variantId)
      .execute();
  },

  populateVariables(variant: CopyVariant, context: Record<string, any>): Record<string, string> {
    const variables: Record<string, string> = {};

    for (const varDef of variant.variables) {
      switch (varDef.name) {
        case 'persona_name':
          variables[varDef.name] = this.getPersonaDisplayName(context.personaType);
          break;
        case 'persona_emoji':
          variables[varDef.name] = this.getPersonaEmoji(context.personaType);
          break;
        case 'user_name':
          variables[varDef.name] = context.userName || 'there';
          break;
        case 'streak_count':
          variables[varDef.name] = String(context.streakCount || 0);
          break;
        case 'badge_name':
          variables[varDef.name] = context.badgeName || 'achievement';
          break;
        default:
          variables[varDef.name] = context[varDef.name] || '';
      }
    }

    return variables;
  },

  interpolateVariables(text: string, variables: Record<string, string>): string {
    return text.replace(/\{\{(\w+)\}\}/g, (match, varName) => {
      return variables[varName] || match;
    });
  },

  getDefaultCopy(contentType: PersonaContentType, personaType: PersonaType): GeneratedCopy {
    const defaults: Record<PersonaContentType, string> = {
      reveal_animation: 'Discovering your persona...',
      reveal_copy: `You're a ${this.getPersonaDisplayName(personaType)}!`,
      near_miss_teaser: 'You were so close to another persona type!',
      push_notification: 'Check out your Spark Journey',
      share_tagline: `I'm a ${this.getPersonaDisplayName(personaType)} on Pepper`,
      journey_milestone: 'New milestone achieved!',
      weekly_nudge: 'Time for your weekly persona check-in',
    };

    return {
      contentType,
      personaType,
      text: defaults[contentType],
      variantId: 'default',
      variables: {},
    };
  },

  getPersonaDisplayName(personaType: PersonaType): string {
    const names: Record<PersonaType, string> = {
      thrill_chaser: 'Thrill Chaser',
      focus_flame: 'Focus Flame',
      spark_connector: 'Spark Connector',
      easy_breezy: 'Easy Breezy',
      steady_anchor: 'Steady Anchor',
      plan_flare: 'Plan Flare',
      undeclared: 'Undeclared',
    };
    return names[personaType];
  },

  getPersonaEmoji(personaType: PersonaType): string {
    const emojis: Record<PersonaType, string> = {
      thrill_chaser: '🎢',
      focus_flame: '🎯',
      spark_connector: '🔥',
      easy_breezy: '🌊',
      steady_anchor: '🧱',
      plan_flare: '📍',
      undeclared: '❓',
    };
    return emojis[personaType];
  },

  generateContentKey(contentType: PersonaContentType, personaType: PersonaType | null): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    const personaPart = personaType || 'generic';
    return `${contentType}_${personaPart}_${timestamp}_${random}`;
  },

  betaRandom(alpha: number, beta: number): number {
    // Simplified Beta distribution sampling using gamma distribution
    const gammaAlpha = this.gammaRandom(alpha);
    const gammaBeta = this.gammaRandom(beta);
    return gammaAlpha / (gammaAlpha + gammaBeta);
  },

  gammaRandom(shape: number): number {
    // Marsaglia and Tsang method for gamma distribution
    if (shape < 1) {
      return this.gammaRandom(shape + 1) * Math.pow(Math.random(), 1 / shape);
    }

    const d = shape - 1 / 3;
    const c = 1 / Math.sqrt(9 * d);

    while (true) {
      let x, v;
      do {
        x = this.normalRandom();
        v = 1 + c * x;
      } while (v <= 0);

      v = v * v * v;
      const u = Math.random();

      if (u < 1 - 0.0331 * x * x * x * x) {
        return d * v;
      }

      if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) {
        return d * v;
      }
    }
  },

  normalRandom(): number {
    // Box-Muller transform for normal distribution
    const u1 = Math.random();
    const u2 = Math.random();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  },
};
