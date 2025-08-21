import { RefundService } from '../services/refund.service';
import { BadgeService } from '../services/badge.service';
import { NotificationService } from '../services/notification.service';
import { db } from '../db';
import type { UserId } from '@pepper/shared';

export class JobScheduler {
  private refundService: RefundService;
  private badgeService: BadgeService;
  private notificationService: NotificationService;
  private intervals: NodeJS.Timeout[] = [];

  constructor() {
    this.refundService = new RefundService();
    this.badgeService = new BadgeService();
    this.notificationService = new NotificationService();
  }

  start() {
    console.log('Starting job scheduler...');

    // Process expired spice messages every hour
    const refundInterval = setInterval(
      async () => {
        try {
          console.log('Processing expired spice messages...');
          const result = await this.refundService.processExpiredSpiceMessages();
          console.log(`Refunded ${result.refundedCount} expired spice messages`);
        } catch (error) {
          console.error('Error processing refunds:', error);
        }
      },
      60 * 60 * 1000,
    ); // 1 hour

    // Check and break streaks every hour
    const streakInterval = setInterval(
      async () => {
        try {
          console.log('Checking conversation streaks...');
          const result = await this.refundService.checkAndBreakStreaks();
          console.log(`Broke ${result.brokenStreaks} expired streaks`);
        } catch (error) {
          console.error('Error checking streaks:', error);
        }
      },
      60 * 60 * 1000,
    ); // 1 hour

    // Send streak warnings every hour
    const streakWarningInterval = setInterval(
      async () => {
        try {
          console.log('Checking for streak warnings...');
          const result = await this.notificationService.checkAndSendStreakWarnings();
          console.log(`Sent ${result.notificationsSent} streak warnings`);
        } catch (error) {
          console.error('Error sending streak warnings:', error);
        }
      },
      60 * 60 * 1000,
    ); // 1 hour

    // Evaluate badges every 6 hours
    const badgeInterval = setInterval(
      async () => {
        try {
          console.log('Evaluating badges for all users...');
          await this.evaluateBadgesForAllUsers();
        } catch (error) {
          console.error('Error evaluating badges:', error);
        }
      },
      6 * 60 * 60 * 1000,
    ); // 6 hours

    this.intervals.push(refundInterval, streakInterval, streakWarningInterval, badgeInterval);

    // Run immediately on startup
    this.refundService.processExpiredSpiceMessages().catch(console.error);
    this.refundService.checkAndBreakStreaks().catch(console.error);
  }

  private async evaluateBadgesForAllUsers() {
    // Get recently active users (last 7 days)
    const recentUsers = await db
      .selectFrom('users')
      .select('id')
      .where('updated_at', '>', new Date(Date.now() - 7 * 24 * 60 * 60 * 1000))
      .execute();

    let evaluatedCount = 0;
    let awardedCount = 0;
    let revokedCount = 0;
    let reEarnedCount = 0;

    for (const user of recentUsers) {
      try {
        // Award new badges
        const awarded = await this.badgeService.evaluateAndAwardBadges(user.id as UserId);
        awardedCount += awarded.length;

        // Check for negative trends and revoke badges if necessary
        const revoked = await this.badgeService.checkAndRevokeOnNegativeTrend(user.id as UserId);
        revokedCount += revoked.length;

        // Check if any revoked badges can be re-earned
        const reEarned = await this.badgeService.checkBadgeReEligibility(user.id as UserId);
        reEarnedCount += reEarned.length;

        evaluatedCount++;

        if (awarded.length > 0 || revoked.length > 0 || reEarned.length > 0) {
          console.log(
            `User ${user.id}: +${awarded.length} awarded, -${revoked.length} revoked, +${reEarned.length} re-earned`,
          );
        }
      } catch (error) {
        console.error(`Error evaluating badges for user ${user.id}:`, error);
      }
    }

    console.log(`Evaluated badges for ${evaluatedCount} users:`);
    console.log(`  - ${awardedCount} new badges awarded`);
    console.log(`  - ${revokedCount} badges revoked due to negative trends`);
    console.log(`  - ${reEarnedCount} badges re-earned after recovery`);
  }

  stop() {
    console.log('Stopping job scheduler...');
    this.intervals.forEach((interval) => clearInterval(interval));
    this.intervals = [];
  }
}
