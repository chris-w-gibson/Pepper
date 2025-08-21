import { db } from '../db';
import type { UserId } from '@pepper/shared';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import { BadgeService } from './badge.service';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface ProfileCompletenessDetails {
  percentage: number;
  sections: {
    account: { completed: boolean; weight: number };
    datingType: { completed: boolean; weight: number };
    bio: { completed: boolean; weight: number };
    photos: { completed: boolean; weight: number; current: number; target: number };
    interests: { completed: boolean; weight: number; current: number; target: number };
    location: { completed: boolean; weight: number };
  };
  nextTips: string[];
  hasProfileCompleterBadge: boolean;
}

export class ProfileCompletenessService {
  private badgeService: BadgeService;

  constructor() {
    this.badgeService = new BadgeService();
  }

  // AC4: Server-side calculation prevents spoofing
  async getProfileCompleteness(
    userId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<ProfileCompletenessDetails> {
    const profile = await trx
      .selectFrom('users')
      .innerJoin('profiles', 'users.id', 'profiles.user_id')
      .select([
        'users.dating_type',
        'users.profile_completeness',
        'profiles.bio',
        'profiles.photo_urls',
        'profiles.interests',
        'profiles.location_lat',
        'profiles.location_lng',
      ])
      .where('users.id', '=', userId)
      .executeTakeFirst();

    if (!profile) {
      throw new Error('User not found');
    }

    // Check if user has Profile Completer badge
    const userBadges = await this.badgeService.getUserBadges(userId, trx);
    const hasProfileCompleterBadge = userBadges.some((ub) => ub.badge.name === 'Profile Completer');

    const sections = {
      account: {
        completed: true, // Always true if user exists
        weight: 10,
      },
      datingType: {
        completed: profile.dating_type !== 'Undeclared',
        weight: 20,
      },
      bio: {
        completed: !!profile.bio && profile.bio.length >= 50, // Minimum 50 chars for quality
        weight: 20,
      },
      photos: {
        completed: (profile.photo_urls?.length || 0) >= 3,
        weight: 25,
        current: profile.photo_urls?.length || 0,
        target: 3,
      },
      interests: {
        completed: (profile.interests?.length || 0) >= 3,
        weight: 15,
        current: profile.interests?.length || 0,
        target: 3,
      },
      location: {
        completed: !!profile.location_lat && !!profile.location_lng,
        weight: 10,
      },
    };

    // Calculate percentage
    let percentage = 0;
    Object.values(sections).forEach((section) => {
      if (section.completed) {
        percentage += section.weight;
      }
    });

    // AC2: Tips show next valuable actions
    const nextTips = this.generateNextTips(sections);

    return {
      percentage,
      sections,
      nextTips,
      hasProfileCompleterBadge,
    };
  }

  private generateNextTips(sections: ProfileCompletenessDetails['sections']): string[] {
    const tips: string[] = [];

    // Priority order for tips
    if (!sections.datingType.completed) {
      tips.push('Take the dating type quiz to find compatible matches (+20%)');
    }

    if (!sections.photos.completed) {
      const photosNeeded = sections.photos.target - sections.photos.current;
      if (sections.photos.current === 0) {
        tips.push('Add your first photo to get 5x more matches (+25%)');
      } else {
        tips.push(
          `Add ${photosNeeded} more photo${photosNeeded > 1 ? 's' : ''} to complete your gallery (+${Math.round(25 - (sections.photos.current / sections.photos.target) * 25)}%)`,
        );
      }
    }

    if (!sections.bio.completed) {
      tips.push('Write a bio of at least 50 characters to stand out (+20%)');
    }

    if (!sections.interests.completed) {
      const interestsNeeded = sections.interests.target - sections.interests.current;
      tips.push(
        `Add ${interestsNeeded} more interest${interestsNeeded > 1 ? 's' : ''} to find like-minded people (+${Math.round(15 - (sections.interests.current / sections.interests.target) * 15)}%)`,
      );
    }

    if (!sections.location.completed) {
      tips.push('Enable location to discover nearby matches (+10%)');
    }

    // If profile is complete but no badge yet
    if (tips.length === 0 && !sections.account.completed) {
      tips.push('Complete your profile to earn the Profile Completer badge!');
    }

    // Limit to top 3 tips
    return tips.slice(0, 3);
  }

  // AC1: Real-time updates as fields completed
  async updateProfileCompleteness(
    userId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<ProfileCompletenessDetails> {
    const completenessDetails = await this.getProfileCompleteness(userId, trx);

    // Update the percentage in the database
    await trx
      .updateTable('users')
      .set({ profile_completeness: completenessDetails.percentage })
      .where('id', '=', userId)
      .execute();

    // AC3: 100% grants "Profile Completer" badge
    if (completenessDetails.percentage === 100 && !completenessDetails.hasProfileCompleterBadge) {
      await this.badgeService.evaluateAndAwardBadges(userId, trx);
    }

    return completenessDetails;
  }

  // Get completion stats for analytics
  async getCompletionStats(trx: KyselyDatabase = db): Promise<{
    averageCompleteness: number;
    completionDistribution: Record<string, number>;
    sectionsCompletion: Record<string, number>;
  }> {
    const users = await trx.selectFrom('users').select(['profile_completeness']).execute();

    if (users.length === 0) {
      return {
        averageCompleteness: 0,
        completionDistribution: {},
        sectionsCompletion: {},
      };
    }

    const total = users.reduce((sum, user) => sum + user.profile_completeness, 0);
    const averageCompleteness = Math.round(total / users.length);

    // Distribution by ranges
    const distribution: Record<string, number> = {
      '0-20': 0,
      '21-40': 0,
      '41-60': 0,
      '61-80': 0,
      '81-99': 0,
      '100': 0,
    };

    users.forEach((user) => {
      const pc = user.profile_completeness;
      if (pc === 100) distribution['100']++;
      else if (pc >= 81) distribution['81-99']++;
      else if (pc >= 61) distribution['61-80']++;
      else if (pc >= 41) distribution['41-60']++;
      else if (pc >= 21) distribution['21-40']++;
      else distribution['0-20']++;
    });

    // Get section completion rates
    const profiles = await trx
      .selectFrom('users')
      .innerJoin('profiles', 'users.id', 'profiles.user_id')
      .select([
        'users.dating_type',
        'profiles.bio',
        'profiles.photo_urls',
        'profiles.interests',
        'profiles.location_lat',
      ])
      .execute();

    const sectionsCompletion = {
      datingType:
        (profiles.filter((p) => p.dating_type !== 'Undeclared').length / profiles.length) * 100,
      bio: (profiles.filter((p) => p.bio && p.bio.length >= 50).length / profiles.length) * 100,
      photos:
        (profiles.filter((p) => (p.photo_urls?.length || 0) >= 3).length / profiles.length) * 100,
      interests:
        (profiles.filter((p) => (p.interests?.length || 0) >= 3).length / profiles.length) * 100,
      location: (profiles.filter((p) => p.location_lat).length / profiles.length) * 100,
    };

    return {
      averageCompleteness,
      completionDistribution: distribution,
      sectionsCompletion: Object.fromEntries(
        Object.entries(sectionsCompletion).map(([key, val]) => [key, Math.round(val)]),
      ),
    };
  }
}
