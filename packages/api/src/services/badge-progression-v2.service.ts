import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { 
  UserId, 
  BadgeSeriesId, 
  BadgeTierLevel,
  BadgeId,
  UserBadgeProgress,
  MysteryBooster,
  BadgeDecayLog
} from '@pepper/shared';
import { sql } from 'kysely';
import { badgeCatalogService } from './badge-catalog.service';
import { notificationService } from './notification.service';
import { db } from '../db';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface BadgeProgressUpdate {
  userId: UserId;
  seriesId: BadgeSeriesId;
  progressDelta: number;
  triggerEvent: string;
  metadata?: Record<string, any>;
}

export interface TierUpgradeResult {
  upgraded: boolean;
  fromTier: BadgeTierLevel | 0;
  toTier: BadgeTierLevel;
  seriesId: BadgeSeriesId;
  tierBadgeId?: BadgeId;
  progressRemaining?: number;
}

export interface BadgeDecayResult {
  decayed: boolean;
  seriesId: BadgeSeriesId;
  fromTier: BadgeTierLevel;
  toTier: BadgeTierLevel | 0;
}

export class BadgeProgressionV2Service {
  async updateProgress(
    update: BadgeProgressUpdate,
    trx: KyselyDatabase = db
  ): Promise<TierUpgradeResult | null> {
    return await trx.transaction().execute(async (tx) => {
      // Get or create progress record
      let progress = await tx
        .selectFrom('user_badge_progress')
        .selectAll()
        .where('user_id', '=', update.userId)
        .where('series_id', '=', update.seriesId)
        .executeTakeFirst();

      if (!progress) {
        // Initialize progress for new badge series
        await tx
          .insertInto('user_badge_progress')
          .values({
            user_id: update.userId,
            series_id: update.seriesId,
            current_tier: 0,
            current_progress: 0,
            tier_achieved_at: sql`ARRAY[]::TIMESTAMP WITH TIME ZONE[]`,
            last_activity_at: new Date(),
            created_at: new Date(),
            updated_at: new Date()
          })
          .execute();

        progress = await tx
          .selectFrom('user_badge_progress')
          .selectAll()
          .where('user_id', '=', update.userId)
          .where('series_id', '=', update.seriesId)
          .executeTakeFirst();
      }

      // Apply seasonal multiplier if active
      const multiplier = await badgeCatalogService.getSeasonalMultiplier(update.seriesId, tx);
      
      // Check for active mystery booster
      const booster = await this.getActiveProgressBooster(update.userId, tx);
      const totalMultiplier = multiplier * booster;
      
      const adjustedDelta = Math.floor(update.progressDelta * totalMultiplier);
      const newProgress = progress!.current_progress + adjustedDelta;

      // Update progress
      await tx
        .updateTable('user_badge_progress')
        .set({
          current_progress: newProgress,
          last_activity_at: new Date(),
          decay_warning_sent_at: null, // Reset decay warning on activity
          updated_at: new Date()
        })
        .where('user_id', '=', update.userId)
        .where('series_id', '=', update.seriesId)
        .execute();

      // Check for tier upgrade
      const upgradeResult = await this.checkTierUpgrade(
        tx,
        update.userId,
        update.seriesId,
        progress!.current_tier,
        newProgress
      );

      // Grant mystery booster chance
      if (upgradeResult?.upgraded) {
        await this.checkMysteryBoosterGrant(tx, update.userId, update.triggerEvent);
      }

      return upgradeResult;
    });
  }

  private async checkTierUpgrade(
    trx: KyselyDatabase,
    userId: UserId,
    seriesId: BadgeSeriesId,
    currentTier: number,
    currentProgress: number
  ): Promise<TierUpgradeResult | null> {
    const nextTierLevel = (currentTier + 1) as BadgeTierLevel;
    if (nextTierLevel > 4) return null;

    // Get next tier definition
    const nextTier = await trx
      .selectFrom('badge_tiers')
      .selectAll()
      .where('series_id', '=', seriesId)
      .where('tier_level', '=', nextTierLevel)
      .executeTakeFirst();

    if (!nextTier || currentProgress < nextTier.criteria_threshold) {
      return {
        upgraded: false,
        fromTier: currentTier as BadgeTierLevel | 0,
        toTier: currentTier as BadgeTierLevel,
        seriesId,
        progressRemaining: nextTier ? nextTier.criteria_threshold - currentProgress : 0
      };
    }

    // Upgrade tier
    await trx
      .updateTable('user_badge_progress')
      .set({
        current_tier: nextTierLevel,
        tier_achieved_at: sql`array_append(tier_achieved_at, CURRENT_TIMESTAMP)`,
        updated_at: new Date()
      })
      .where('user_id', '=', userId)
      .where('series_id', '=', seriesId)
      .execute();

    // Award the tier badge
    await trx
      .insertInto('user_badges')
      .values({
        user_id: userId,
        badge_id: nextTier.id,
        awarded_at: new Date()
      })
      .onConflict((oc) => 
        oc.columns(['user_id', 'badge_id'])
          .doUpdateSet({ 
            revoked_at: null,
            awarded_at: new Date() 
          })
      )
      .execute();

    // Send notification
    await this.notifyTierUpgrade(userId, seriesId, nextTierLevel, nextTier.display_name);

    return {
      upgraded: true,
      fromTier: currentTier as BadgeTierLevel | 0,
      toTier: nextTierLevel,
      seriesId,
      tierBadgeId: nextTier.id as BadgeId
    };
  }

  async processDecayCheck(trx: KyselyDatabase = db): Promise<BadgeDecayResult[]> {
    const results: BadgeDecayResult[] = [];
    const warningThreshold = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const decayThreshold = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);

    // Send warnings for badges at risk
    const badgesAtRisk = await trx
      .selectFrom('user_badge_progress')
      .selectAll()
      .where('current_tier', '>=', 3) // Gold and Platinum only
      .where('last_activity_at', '<', warningThreshold)
      .where('decay_warning_sent_at', 'is', null)
      .execute();

    for (const badge of badgesAtRisk) {
      await trx
        .updateTable('user_badge_progress')
        .set({
          decay_warning_sent_at: new Date(),
          updated_at: new Date()
        })
        .where('user_id', '=', badge.user_id)
        .where('series_id', '=', badge.series_id)
        .execute();

      await this.notifyDecayWarning(badge.user_id, badge.series_id);
    }

    // Execute decay for badges past warning period
    const badgesToDecay = await trx
      .selectFrom('user_badge_progress')
      .selectAll()
      .where('current_tier', '>=', 3)
      .where('decay_warning_sent_at', '<', decayThreshold)
      .execute();

    for (const badge of badgesToDecay) {
      const result = await this.executeBadgeDecay(
        trx,
        badge.user_id,
        badge.series_id,
        badge.current_tier
      );
      if (result) {
        results.push(result);
      }
    }

    return results;
  }

  private async executeBadgeDecay(
    trx: KyselyDatabase,
    userId: UserId,
    seriesId: BadgeSeriesId,
    currentTier: number
  ): Promise<BadgeDecayResult> {
    const newTier = (currentTier - 1) as BadgeTierLevel | 0;

    // Log the decay
    await trx
      .insertInto('badge_decay_logs')
      .values({
        user_id: userId,
        series_id: seriesId,
        from_tier: currentTier as BadgeTierLevel,
        to_tier: newTier as BadgeTierLevel,
        decay_reason: 'inactivity_14_days',
        decayed_at: new Date()
      })
      .execute();

    // Update badge progress
    await trx
      .updateTable('user_badge_progress')
      .set({
        current_tier: newTier,
        decay_warning_sent_at: null,
        updated_at: new Date()
      })
      .where('user_id', '=', userId)
      .where('series_id', '=', seriesId)
      .execute();

    // Revoke the current tier badge
    const currentTierBadge = await trx
      .selectFrom('badge_tiers')
      .select('id')
      .where('series_id', '=', seriesId)
      .where('tier_level', '=', currentTier)
      .executeTakeFirst();

    if (currentTierBadge) {
      await trx
        .updateTable('user_badges')
        .set({ revoked_at: new Date() })
        .where('user_id', '=', userId)
        .where('badge_id', '=', currentTierBadge.id)
        .execute();
    }

    await this.notifyBadgeDecay(userId, seriesId, currentTier as BadgeTierLevel, newTier);

    return {
      decayed: true,
      seriesId,
      fromTier: currentTier as BadgeTierLevel,
      toTier: newTier
    };
  }

  private async checkMysteryBoosterGrant(
    trx: KyselyDatabase,
    userId: UserId,
    triggerEvent: string
  ): Promise<boolean> {
    // Use the stored function to check eligibility
    const result = await trx
      .selectFrom(sql<{ eligible: boolean }>`check_mystery_booster_eligibility(${userId}, ${triggerEvent})`.as('t'))
      .select('eligible')
      .executeTakeFirst();

    if (!result?.eligible) return false;

    // Random booster type selection
    const boosterTypes = [
      { type: 'discovery_boost', value: 1.2, days: 3 },
      { type: 'pepper_multiplier', value: 1.5, days: 7 },
      { type: 'badge_progress_2x', value: 2.0, days: 5 }
    ];
    
    const selected = boosterTypes[Math.floor(Math.random() * boosterTypes.length)];

    await trx
      .insertInto('mystery_boosters')
      .values({
        user_id: userId,
        booster_type: selected.type,
        boost_value: sql`${selected.value}::decimal`,
        granted_at: new Date(),
        expires_at: new Date(Date.now() + selected.days * 24 * 60 * 60 * 1000),
        source: triggerEvent
      })
      .execute();

    await this.notifyMysteryBooster(userId, selected.type, selected.value, selected.days);
    return true;
  }

  private async getActiveProgressBooster(
    userId: UserId,
    trx: KyselyDatabase
  ): Promise<number> {
    const booster = await trx
      .selectFrom('mystery_boosters')
      .select('boost_value')
      .where('user_id', '=', userId)
      .where('booster_type', '=', 'badge_progress_2x')
      .where('expires_at', '>', new Date())
      .where('consumed_at', 'is', null)
      .orderBy('boost_value', 'desc')
      .limit(1)
      .executeTakeFirst();

    return booster ? parseFloat(booster.boost_value) : 1.0;
  }

  async getUserBadgeProgress(
    userId: UserId,
    trx: KyselyDatabase = db
  ): Promise<UserBadgeProgress[]> {
    const progress = await trx
      .selectFrom('user_badge_progress')
      .selectAll()
      .where('user_id', '=', userId)
      .orderBy('current_tier', 'desc')
      .orderBy('current_progress', 'desc')
      .execute();

    return progress.map(p => ({
      userId: p.user_id as UserId,
      seriesId: p.series_id as BadgeSeriesId,
      currentTier: p.current_tier,
      currentProgress: p.current_progress,
      tierAchievedAt: p.tier_achieved_at || [],
      lastActivityAt: p.last_activity_at,
      decayWarningSentAt: p.decay_warning_sent_at || undefined
    }));
  }

  async getProgressToNextTier(
    userId: UserId,
    seriesId: BadgeSeriesId,
    trx: KyselyDatabase = db
  ): Promise<{
    currentTier: number;
    currentProgress: number;
    nextTierThreshold: number | null;
    progressPercent: number;
    nextTierName?: string;
  } | null> {
    const progress = await trx
      .selectFrom('user_badge_progress')
      .selectAll()
      .where('user_id', '=', userId)
      .where('series_id', '=', seriesId)
      .executeTakeFirst();

    if (!progress) return null;

    const nextTierLevel = (progress.current_tier + 1) as BadgeTierLevel;
    if (nextTierLevel > 4) {
      return {
        currentTier: progress.current_tier,
        currentProgress: progress.current_progress,
        nextTierThreshold: null,
        progressPercent: 100
      };
    }

    const nextTier = await trx
      .selectFrom('badge_tiers')
      .select(['criteria_threshold', 'tier_name'])
      .where('series_id', '=', seriesId)
      .where('tier_level', '=', nextTierLevel)
      .executeTakeFirst();

    if (!nextTier) return null;

    const currentTierThreshold = progress.current_tier > 0
      ? await trx
          .selectFrom('badge_tiers')
          .select('criteria_threshold')
          .where('series_id', '=', seriesId)
          .where('tier_level', '=', progress.current_tier)
          .executeTakeFirst()
          .then(t => t?.criteria_threshold || 0)
      : 0;

    const progressInTier = progress.current_progress - currentTierThreshold;
    const tierRange = nextTier.criteria_threshold - currentTierThreshold;
    const progressPercent = Math.min(100, Math.round((progressInTier / tierRange) * 100));

    return {
      currentTier: progress.current_tier,
      currentProgress: progress.current_progress,
      nextTierThreshold: nextTier.criteria_threshold,
      progressPercent,
      nextTierName: nextTier.tier_name
    };
  }

  // Notification helpers
  private async notifyTierUpgrade(
    userId: UserId,
    seriesId: BadgeSeriesId,
    newTier: BadgeTierLevel,
    tierName: string
  ): Promise<void> {
    const tierEmojis: Record<BadgeTierLevel, string> = {
      1: '🥉',
      2: '🥈',
      3: '🥇',
      4: '💎'
    };

    await notificationService.sendNotification({
      userId,
      type: 'badge_tier_upgrade',
      title: 'Badge Upgraded! ' + tierEmojis[newTier],
      body: `You've unlocked ${tierName}! Keep going to reach the next tier.`,
      data: { seriesId, newTier, tierName }
    });
  }

  private async notifyDecayWarning(userId: UserId, seriesId: BadgeSeriesId): Promise<void> {
    const series = await badgeCatalogService.getSeriesById(seriesId);
    
    await notificationService.sendNotification({
      userId,
      type: 'badge_decay_warning',
      title: '⚠️ Badge at Risk',
      body: `Your ${series?.displayName} badge will drop a tier in 2 days without activity!`,
      data: { seriesId }
    });
  }

  private async notifyBadgeDecay(
    userId: UserId,
    seriesId: BadgeSeriesId,
    fromTier: BadgeTierLevel,
    toTier: BadgeTierLevel | 0
  ): Promise<void> {
    const series = await badgeCatalogService.getSeriesById(seriesId);
    
    await notificationService.sendNotification({
      userId,
      type: 'badge_decayed',
      title: '📉 Badge Tier Lost',
      body: `Your ${series?.displayName} badge dropped from tier ${fromTier} to ${toTier}`,
      data: { seriesId, fromTier, toTier }
    });
  }

  private async notifyMysteryBooster(
    userId: UserId,
    boosterType: string,
    boostValue: number,
    durationDays: number
  ): Promise<void> {
    const boosterInfo: Record<string, { name: string; emoji: string }> = {
      discovery_boost: { name: 'Discovery Boost', emoji: '🔍' },
      pepper_multiplier: { name: 'Pepper Multiplier', emoji: '🌶️' },
      badge_progress_2x: { name: 'Badge XP Doubler', emoji: '⚡' }
    };

    const info = boosterInfo[boosterType] || { name: 'Mystery Boost', emoji: '🎁' };
    
    await notificationService.sendNotification({
      userId,
      type: 'mystery_booster_granted',
      title: `${info.emoji} Mystery Booster Unlocked!`,
      body: `${info.name} (${boostValue}x) active for ${durationDays} days!`,
      data: { boosterType, boostValue, durationDays }
    });
  }
}

export const badgeProgressionV2Service = new BadgeProgressionV2Service();