import { db } from '../db';
import { sql } from 'kysely';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId, ReportId, ModerationId, SanctionId } from '@pepper/shared';
import { BlockService } from './block.service';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface CreateReportData {
  reporterId: UserId;
  reportedUserId: UserId;
  reportType:
    | 'harassment'
    | 'fake_profile'
    | 'inappropriate_content'
    | 'spam'
    | 'underage'
    | 'other';
  description: string;
  contextType?: 'message' | 'profile' | 'review' | 'spice_message';
  contextId?: string;
  screenshotUrls?: string[];
  messageIds?: string[];
  deviceInfo?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
}

export interface ModerationItem {
  id: ModerationId;
  contentType: 'review' | 'profile_photo' | 'message' | 'user_report';
  contentId: string;
  reporterId?: UserId;
  reason: string;
  details?: string;
  severityScore: number;
  status: 'pending' | 'in_review' | 'resolved' | 'escalated';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  createdAt: Date;
}

export interface SanctionData {
  userId: UserId;
  sanctionType: 'warning' | 'temporary_suspension' | 'permanent_ban' | 'feature_restriction';
  reason: string;
  relatedReportIds?: string[];
  duration?: number; // hours for temporary suspension
  restrictedFeatures?: Record<string, boolean>;
  issuedBy: UserId;
}

export class ModerationService {
  private blockService: BlockService;

  constructor() {
    this.blockService = new BlockService();
  }

  async createUserReport(
    data: CreateReportData,
    trx: KyselyDatabase = db,
  ): Promise<{ reportId: ReportId; severityScore: number; userBlocked: boolean }> {
    // Calculate severity score
    const severityResult = await trx
      .selectFrom(
        sql<{
          score: number;
        }>`calculate_severity_score(${data.reportedUserId}, ${data.reportType})`.as('calc'),
      )
      .select('score')
      .executeTakeFirst();

    const severityScore = severityResult?.score || 50;

    // Create the report
    const report = await trx
      .insertInto('user_reports')
      .values({
        reporter_id: data.reporterId,
        reported_user_id: data.reportedUserId,
        report_type: data.reportType,
        description: data.description,
        context_type: data.contextType,
        context_id: data.contextId,
        screenshot_urls: data.screenshotUrls,
        message_ids: data.messageIds,
        device_info: data.deviceInfo,
        ip_address: data.ipAddress,
        user_agent: data.userAgent,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    // Create moderation queue item
    await trx
      .insertInto('moderation_queue')
      .values({
        content_type: 'user_report',
        content_id: report.id,
        reporter_id: data.reporterId,
        reason: data.reportType,
        details: data.description,
        severity_score: severityScore,
        priority: severityScore >= 80 ? 'urgent' : severityScore >= 60 ? 'high' : 'normal',
      })
      .execute();

    // Auto-block reported user for the reporter (AC2: Reporting auto-blocks user)
    let userBlocked = false;
    try {
      await this.blockService.blockUser(
        {
          blockerId: data.reporterId,
          blockedId: data.reportedUserId,
          reason: `Reported for: ${data.reportType}`,
        },
        trx,
      );
      userBlocked = true;
    } catch (error) {
      // Don't fail the report if blocking fails (user may already be blocked)
      console.warn(`Could not auto-block user ${data.reportedUserId}:`, error);
    }

    // Block reported user immediately if underage
    if (data.reportType === 'underage') {
      await this.applySanction(
        {
          userId: data.reportedUserId,
          sanctionType: 'permanent_ban',
          reason: 'Reported as underage - pending verification',
          relatedReportIds: [report.id],
          issuedBy: data.reporterId, // System action on behalf of reporter
        },
        trx,
      );
    }

    return { reportId: report.id as ReportId, severityScore, userBlocked };
  }

  async getModerationQueue(
    status: 'pending' | 'in_review' | 'resolved' | 'escalated' = 'pending',
    limit: number = 50,
    trx: KyselyDatabase = db,
  ): Promise<ModerationItem[]> {
    const items = await trx
      .selectFrom('moderation_queue')
      .select([
        'id',
        'content_type',
        'content_id',
        'reporter_id',
        'reason',
        'details',
        'severity_score',
        'status',
        'priority',
        'created_at',
      ])
      .where('status', '=', status)
      .orderBy('priority', 'desc')
      .orderBy('severity_score', 'desc')
      .orderBy('created_at', 'asc')
      .limit(limit)
      .execute();

    return items.map((item) => ({
      id: item.id as ModerationId,
      contentType: item.content_type as ModerationItem['contentType'],
      contentId: item.content_id,
      reporterId: item.reporter_id as UserId | undefined,
      reason: item.reason,
      details: item.details || undefined,
      severityScore: item.severity_score,
      status: item.status as ModerationItem['status'],
      priority: item.priority as ModerationItem['priority'],
      createdAt: item.created_at,
    }));
  }

  async resolveModerationItem(
    moderationId: ModerationId,
    resolution:
      | 'no_action'
      | 'warning_issued'
      | 'content_removed'
      | 'user_suspended'
      | 'user_banned',
    notes: string,
    resolvedBy: UserId,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    await trx
      .updateTable('moderation_queue')
      .set({
        status: 'resolved',
        resolution,
        resolution_notes: notes,
        resolved_by: resolvedBy,
        resolved_at: new Date(),
      })
      .where('id', '=', moderationId)
      .execute();
  }

  async applySanction(data: SanctionData, trx: KyselyDatabase = db): Promise<SanctionId> {
    const endsAt =
      data.sanctionType === 'temporary_suspension' && data.duration
        ? new Date(Date.now() + data.duration * 60 * 60 * 1000)
        : data.sanctionType === 'permanent_ban'
          ? null
          : undefined;

    // Create sanction record
    const sanction = await trx
      .insertInto('user_sanctions')
      .values({
        user_id: data.userId,
        sanction_type: data.sanctionType,
        reason: data.reason,
        related_report_ids: data.relatedReportIds,
        ends_at: endsAt,
        restricted_features: data.restrictedFeatures,
        issued_by: data.issuedBy,
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    // Update user status
    if (data.sanctionType === 'temporary_suspension' || data.sanctionType === 'permanent_ban') {
      await trx
        .updateTable('users')
        .set({
          is_suspended: true,
          suspended_until: endsAt,
          suspension_count: sql`suspension_count + 1`,
        })
        .where('id', '=', data.userId)
        .execute();
    }

    // Update trust score
    await trx.selectFrom(sql<void>`update_user_trust_score(${data.userId})`.as('update')).execute();

    return sanction.id as SanctionId;
  }

  async checkUserSanctions(
    userId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<{
    isSuspended: boolean;
    suspendedUntil?: Date;
    activeRestrictions: Record<string, boolean>;
  }> {
    // Check user suspension status
    const user = await trx
      .selectFrom('users')
      .select(['is_suspended', 'suspended_until'])
      .where('id', '=', userId)
      .executeTakeFirst();

    if (!user) {
      throw new Error('User not found');
    }

    // Check for active feature restrictions
    const activeRestrictions = await trx
      .selectFrom('user_sanctions')
      .select('restricted_features')
      .where('user_id', '=', userId)
      .where('sanction_type', '=', 'feature_restriction')
      .where((eb) => eb.or([eb('ends_at', 'is', null), eb('ends_at', '>', new Date())]))
      .execute();

    // Merge all active restrictions
    const mergedRestrictions: Record<string, boolean> = {};
    for (const sanction of activeRestrictions) {
      if (sanction.restricted_features) {
        Object.assign(mergedRestrictions, sanction.restricted_features);
      }
    }

    return {
      isSuspended:
        user.is_suspended && (!user.suspended_until || user.suspended_until > new Date()),
      suspendedUntil: user.suspended_until || undefined,
      activeRestrictions: mergedRestrictions,
    };
  }

  async moderatePhoto(
    userId: UserId,
    photoUrl: string,
    aiResults: {
      provider: string;
      nudityScore: number;
      violenceScore: number;
      explicitScore: number;
      faceCount: number;
    },
    trx: KyselyDatabase = db,
  ): Promise<{
    approved: boolean;
    requiresManualReview: boolean;
    reason?: string;
    violationCount?: number;
    canUploadAgainAt?: Date;
  }> {
    // AC2: Confidence ≥0.8 blocks photo
    const threshold = 0.8;
    const requiresManualReview =
      aiResults.nudityScore >= threshold ||
      aiResults.violenceScore >= threshold ||
      aiResults.explicitScore >= threshold ||
      aiResults.faceCount === 0;

    const approved = !requiresManualReview;

    // Store moderation results
    await trx
      .insertInto('photo_moderation')
      .values({
        user_id: userId,
        photo_url: photoUrl,
        ai_provider: aiResults.provider,
        nudity_score: aiResults.nudityScore,
        violence_score: aiResults.violenceScore,
        explicit_score: aiResults.explicitScore,
        face_count: aiResults.faceCount,
        manual_review_required: requiresManualReview,
        manual_review_status: requiresManualReview ? 'pending' : 'approved',
      })
      .onConflict((oc) =>
        oc.columns(['user_id', 'photo_url']).doUpdateSet({
          ai_provider: aiResults.provider,
          nudity_score: aiResults.nudityScore,
          violence_score: aiResults.violenceScore,
          explicit_score: aiResults.explicitScore,
          face_count: aiResults.faceCount,
          manual_review_required: requiresManualReview,
        }),
      )
      .execute();

    if (requiresManualReview) {
      // Add to moderation queue
      await trx
        .insertInto('moderation_queue')
        .values({
          content_type: 'profile_photo',
          content_id: photoUrl, // Store photo URL for easier reference
          reporter_id: userId, // User who uploaded the photo
          reason: 'AI flagged content',
          details: `Nudity: ${aiResults.nudityScore}, Violence: ${aiResults.violenceScore}, Explicit: ${aiResults.explicitScore}`,
          severity_score: Math.max(
            aiResults.nudityScore * 100,
            aiResults.violenceScore * 100,
            aiResults.explicitScore * 100,
          ),
          ai_flagged: true,
          ai_confidence: Math.max(
            aiResults.nudityScore,
            aiResults.violenceScore,
            aiResults.explicitScore,
          ),
          ai_categories: {
            nudity: aiResults.nudityScore,
            violence: aiResults.violenceScore,
            explicit: aiResults.explicitScore,
          },
        })
        .execute();

      // AC4: Check for repeated violations
      const violationCount = await this.checkPhotoViolations(userId, trx);

      if (violationCount > 3) {
        // Lock upload ability for one week
        const lockUntil = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
        await this.applySanction(
          {
            userId,
            sanctionType: 'feature_restriction',
            reason: 'Repeated photo policy violations',
            duration: 7 * 24, // 7 days in hours
            restrictedFeatures: { photo_upload: true },
            issuedBy: 'system' as UserId,
          },
          trx,
        );

        return {
          approved: false,
          requiresManualReview: true,
          reason: 'Photo upload blocked due to repeated violations',
          violationCount,
          canUploadAgainAt: lockUntil,
        };
      }
    }

    return {
      approved,
      requiresManualReview,
      reason: requiresManualReview ? 'Photo flagged for manual review' : undefined,
    };
  }

  async checkPhotoViolations(userId: UserId, trx: KyselyDatabase = db): Promise<number> {
    // AC4: Count blocks in last 30 days
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const result = await trx
      .selectFrom('photo_moderation')
      .select(sql<number>`count(*)`.as('count'))
      .where('user_id', '=', userId)
      .where('manual_review_required', '=', true)
      .where('created_at', '>=', thirtyDaysAgo)
      .executeTakeFirst();

    return Number(result?.count || 0);
  }

  async appealPhotoModeration(
    userId: UserId,
    photoUrl: string,
    appealReason: string,
    trx: KyselyDatabase = db,
  ): Promise<{ appealId: string; estimatedReviewTime: Date }> {
    // AC3: False positives can be appealed
    const photo = await trx
      .selectFrom('photo_moderation')
      .select(['id', 'manual_review_status'])
      .where('user_id', '=', userId)
      .where('photo_url', '=', photoUrl)
      .where('manual_review_required', '=', true)
      .executeTakeFirst();

    if (!photo) {
      throw new Error('Photo moderation record not found');
    }

    if (photo.manual_review_status !== 'pending') {
      throw new Error('Photo has already been reviewed');
    }

    // Create appeal in moderation queue
    const appeal = await trx
      .insertInto('moderation_queue')
      .values({
        content_type: 'profile_photo',
        content_id: photoUrl,
        reporter_id: userId,
        reason: 'Photo moderation appeal',
        details: appealReason,
        severity_score: 50, // Medium priority for appeals
        priority: 'high', // AC3: 24h SLA requires high priority
      })
      .returning('id')
      .executeTakeFirstOrThrow();

    // AC3: Manual review SLA 24h
    const estimatedReviewTime = new Date(Date.now() + 24 * 60 * 60 * 1000);

    return {
      appealId: appeal.id,
      estimatedReviewTime,
    };
  }

  async reviewPhotoModeration(
    photoUrl: string,
    approved: boolean,
    reviewNotes: string,
    reviewedBy: UserId,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    // Update photo moderation record
    await trx
      .updateTable('photo_moderation')
      .set({
        manual_review_status: approved ? 'approved' : 'rejected',
        rejection_reason: approved ? null : reviewNotes,
        reviewed_by: reviewedBy,
        reviewed_at: new Date(),
      })
      .where('photo_url', '=', photoUrl)
      .execute();

    // Resolve moderation queue item
    await trx
      .updateTable('moderation_queue')
      .set({
        status: 'resolved',
        resolution: approved ? 'no_action' : 'content_removed',
        resolution_notes: reviewNotes,
        resolved_by: reviewedBy,
        resolved_at: new Date(),
      })
      .where('content_type', '=', 'profile_photo')
      .where('content_id', '=', photoUrl)
      .where('status', '!=', 'resolved')
      .execute();
  }

  async getUserReportHistory(
    userId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<{
    reportsAgainst: number;
    reportsFiled: number;
    sanctions: Array<{
      type: string;
      reason: string;
      issuedAt: Date;
      endsAt?: Date;
    }>;
    trustScore: number;
  }> {
    // Get reports against user
    const reportsAgainst = await trx
      .selectFrom('user_reports')
      .select(sql<number>`count(*)`.as('count'))
      .where('reported_user_id', '=', userId)
      .executeTakeFirst();

    // Get reports filed by user
    const reportsFiled = await trx
      .selectFrom('user_reports')
      .select(sql<number>`count(*)`.as('count'))
      .where('reporter_id', '=', userId)
      .executeTakeFirst();

    // Get sanctions
    const sanctions = await trx
      .selectFrom('user_sanctions')
      .select(['sanction_type', 'reason', 'issued_at', 'ends_at'])
      .where('user_id', '=', userId)
      .orderBy('issued_at', 'desc')
      .execute();

    // Get trust score
    const user = await trx
      .selectFrom('users')
      .select('trust_score')
      .where('id', '=', userId)
      .executeTakeFirst();

    return {
      reportsAgainst: Number(reportsAgainst?.count || 0),
      reportsFiled: Number(reportsFiled?.count || 0),
      sanctions: sanctions.map((s) => ({
        type: s.sanction_type,
        reason: s.reason,
        issuedAt: s.issued_at,
        endsAt: s.ends_at || undefined,
      })),
      trustScore: user?.trust_score || 1.0,
    };
  }
}
