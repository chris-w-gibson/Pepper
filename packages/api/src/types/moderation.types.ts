import type { UserId, ReviewId, ReportId, ModerationId, SanctionId } from '@pepper/shared';

export interface CreateReportRequest {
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
}

export interface CreateReportResponse {
  reportId?: ReportId;
  severityScore?: number;
  status?: 'pending' | 'investigating';
  userBlocked?: boolean;
  error?: string;
}

export interface ModerationQueueItem {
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

export interface GetModerationQueueRequest {
  status?: 'pending' | 'in_review' | 'resolved' | 'escalated';
  limit?: number;
}

export interface GetModerationQueueResponse {
  items: ModerationQueueItem[];
  total: number;
}

export interface ResolveModerationRequest {
  moderationId: ModerationId;
  resolution: 'no_action' | 'warning_issued' | 'content_removed' | 'user_suspended' | 'user_banned';
  notes: string;
}

export interface FlagReviewRequest {
  reviewId: ReviewId;
  reason: 'harassment' | 'false_information' | 'spam' | 'inappropriate' | 'other';
  details?: string;
}

export interface FlagReviewResponse {
  flagId: string;
  reviewStatus: 'flagged' | 'hidden';
}

export interface UserSanctionDetails {
  id: SanctionId;
  sanctionType: 'warning' | 'temporary_suspension' | 'permanent_ban' | 'feature_restriction';
  reason: string;
  issuedAt: Date;
  endsAt?: Date;
  restrictedFeatures?: Record<string, boolean>;
}

export interface UserModerationStatus {
  isSuspended: boolean;
  suspendedUntil?: Date;
  activeRestrictions: Record<string, boolean>;
  sanctions: UserSanctionDetails[];
  trustScore: number;
  reportsAgainst: number;
  reportsFiled: number;
}

export interface PhotoModerationRequest {
  photoUrl: string;
}

export interface PhotoModerationResponse {
  approved: boolean;
  requiresManualReview: boolean;
  reason?: string;
}
