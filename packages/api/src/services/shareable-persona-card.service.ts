import type { db } from '../db';
import type { Transaction } from 'kysely';
import type { Database, PersonaType } from '../db/types';
import { sql } from 'kysely';

export interface PersonaCard {
  id: string;
  userId: string;
  personaType: PersonaType;
  theme: string;
  shareCode: string;
  qrData: string | null;
  imageUrl: string | null;
  shareCount: number;
  referralCount: number;
  createdAt: Date;
  expiresAt: Date | null;
}

export interface CardGenerationRequest {
  userId: string;
  personaType: PersonaType;
  theme?: string;
  includeQR?: boolean;
  customTagline?: string;
}

export interface ShareTrackingData {
  shareCode: string;
  platform: string;
  referredUserId?: string;
  metadata?: Record<string, any>;
}

export const ShareablePersonaCardService = {
  async generateCard(
    db: typeof db | Transaction<Database>,
    request: CardGenerationRequest,
  ): Promise<PersonaCard> {
    const shareCode = this.generateShareCode();
    const theme = request.theme || 'default';
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 90); // 90 days expiry

    const qrData = request.includeQR ? this.generateQRData(shareCode, request.personaType) : null;

    const result = await db
      .insertInto('persona_cards')
      .values({
        user_id: request.userId,
        persona_type: request.personaType,
        card_theme: theme,
        share_code: shareCode,
        qr_data: qrData,
        expires_at: expiresAt,
      })
      .returning([
        'id',
        'user_id',
        'persona_type',
        'card_theme',
        'share_code',
        'qr_data',
        'image_url',
        'share_count',
        'referral_count',
        'created_at',
        'expires_at',
      ])
      .executeTakeFirstOrThrow();

    // Generate card image
    const imageUrl = await this.generateCardImage(result, request.customTagline);

    await db
      .updateTable('persona_cards')
      .set({ image_url: imageUrl })
      .where('id', '=', result.id)
      .execute();

    return {
      id: result.id,
      userId: result.user_id,
      personaType: result.persona_type,
      theme: result.card_theme,
      shareCode: result.share_code,
      qrData: result.qr_data,
      imageUrl,
      shareCount: result.share_count,
      referralCount: result.referral_count,
      createdAt: result.created_at,
      expiresAt: result.expires_at,
    };
  },

  async getCardByShareCode(
    db: typeof db | Transaction<Database>,
    shareCode: string,
  ): Promise<PersonaCard | null> {
    const result = await db
      .selectFrom('persona_cards')
      .selectAll()
      .where('share_code', '=', shareCode)
      .where((eb) => eb.or([eb('expires_at', 'is', null), eb('expires_at', '>', sql`NOW()`)]))
      .executeTakeFirst();

    if (!result) return null;

    return {
      id: result.id,
      userId: result.user_id,
      personaType: result.persona_type,
      theme: result.card_theme,
      shareCode: result.share_code,
      qrData: result.qr_data,
      imageUrl: result.image_url,
      shareCount: result.share_count,
      referralCount: result.referral_count,
      createdAt: result.created_at,
      expiresAt: result.expires_at,
    };
  },

  async getUserCards(
    db: typeof db | Transaction<Database>,
    userId: string,
    limit = 10,
  ): Promise<PersonaCard[]> {
    const results = await db
      .selectFrom('persona_cards')
      .selectAll()
      .where('user_id', '=', userId)
      .orderBy('created_at', 'desc')
      .limit(limit)
      .execute();

    return results.map((result) => ({
      id: result.id,
      userId: result.user_id,
      personaType: result.persona_type,
      theme: result.card_theme,
      shareCode: result.share_code,
      qrData: result.qr_data,
      imageUrl: result.image_url,
      shareCount: result.share_count,
      referralCount: result.referral_count,
      createdAt: result.created_at,
      expiresAt: result.expires_at,
    }));
  },

  async trackShare(
    db: typeof db | Transaction<Database>,
    data: ShareTrackingData,
  ): Promise<void> {
    await db.transaction().execute(async (trx) => {
      // Increment share count
      await trx
        .updateTable('persona_cards')
        .set({
          share_count: sql`share_count + 1`,
        })
        .where('share_code', '=', data.shareCode)
        .execute();

      // Record share event
      const card = await trx
        .selectFrom('persona_cards')
        .select(['user_id', 'persona_type'])
        .where('share_code', '=', data.shareCode)
        .executeTakeFirst();

      if (card) {
        await trx
          .insertInto('share_events')
          .values({
            user_id: card.user_id,
            platform: data.platform as any,
            share_type: 'persona_card',
            metadata: sql`${JSON.stringify({
              share_code: data.shareCode,
              persona_type: card.persona_type,
              ...data.metadata,
            })}::jsonb`,
          })
          .execute();
      }
    });
  },

  async trackReferral(
    db: typeof db | Transaction<Database>,
    shareCode: string,
    newUserId: string,
  ): Promise<void> {
    await db.transaction().execute(async (trx) => {
      // Increment referral count
      await trx
        .updateTable('persona_cards')
        .set({
          referral_count: sql`referral_count + 1`,
        })
        .where('share_code', '=', shareCode)
        .execute();

      // Record referral
      const card = await trx
        .selectFrom('persona_cards')
        .select('user_id')
        .where('share_code', '=', shareCode)
        .executeTakeFirst();

      if (card) {
        await trx
          .insertInto('referrals')
          .values({
            referrer_id: card.user_id,
            referee_id: newUserId,
            referral_code: shareCode,
            share_link_id: shareCode,
          })
          .execute();
      }
    });
  },

  async regenerateCard(
    db: typeof db | Transaction<Database>,
    userId: string,
    cardId: string,
    newTheme?: string,
  ): Promise<PersonaCard> {
    const existingCard = await db
      .selectFrom('persona_cards')
      .selectAll()
      .where('id', '=', cardId)
      .where('user_id', '=', userId)
      .executeTakeFirst();

    if (!existingCard) {
      throw new Error('Card not found or access denied');
    }

    const newShareCode = this.generateShareCode();
    const theme = newTheme || existingCard.card_theme;

    const result = await db
      .updateTable('persona_cards')
      .set({
        share_code: newShareCode,
        card_theme: theme,
        share_count: 0,
        referral_count: 0,
        image_url: null,
        created_at: sql`NOW()`,
      })
      .where('id', '=', cardId)
      .returning([
        'id',
        'user_id',
        'persona_type',
        'card_theme',
        'share_code',
        'qr_data',
        'image_url',
        'share_count',
        'referral_count',
        'created_at',
        'expires_at',
      ])
      .executeTakeFirstOrThrow();

    // Generate new card image
    const imageUrl = await this.generateCardImage(result);

    await db
      .updateTable('persona_cards')
      .set({ image_url: imageUrl })
      .where('id', '=', result.id)
      .execute();

    return {
      id: result.id,
      userId: result.user_id,
      personaType: result.persona_type,
      theme: result.card_theme,
      shareCode: result.share_code,
      qrData: result.qr_data,
      imageUrl,
      shareCount: result.share_count,
      referralCount: result.referral_count,
      createdAt: result.created_at,
      expiresAt: result.expires_at,
    };
  },

  async getCardStats(
    db: typeof db | Transaction<Database>,
    userId: string,
  ): Promise<{
    totalCards: number;
    totalShares: number;
    totalReferrals: number;
    topPerformingCard: PersonaCard | null;
    sharesByPlatform: Record<string, number>;
  }> {
    const cardStats = await db
      .selectFrom('persona_cards')
      .select([
        sql<number>`COUNT(*)`.as('total_cards'),
        sql<number>`SUM(share_count)`.as('total_shares'),
        sql<number>`SUM(referral_count)`.as('total_referrals'),
        sql<string>`share_code`.as('top_share_code'),
      ])
      .where('user_id', '=', userId)
      .groupBy('share_code')
      .orderBy(sql`share_count + referral_count`, 'desc')
      .limit(1)
      .executeTakeFirst();

    const platformStats = await db
      .selectFrom('share_events')
      .select(['platform', sql<number>`COUNT(*)`.as('count')])
      .where('user_id', '=', userId)
      .where('share_type', '=', 'persona_card')
      .groupBy('platform')
      .execute();

    const topCard = cardStats?.top_share_code
      ? await this.getCardByShareCode(db, cardStats.top_share_code)
      : null;

    const sharesByPlatform = platformStats.reduce(
      (acc, stat) => {
        acc[stat.platform] = Number(stat.count);
        return acc;
      },
      {} as Record<string, number>,
    );

    return {
      totalCards: Number(cardStats?.total_cards || 0),
      totalShares: Number(cardStats?.total_shares || 0),
      totalReferrals: Number(cardStats?.total_referrals || 0),
      topPerformingCard: topCard,
      sharesByPlatform,
    };
  },

  generateShareCode(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    const length = 8;
    let result = '';

    for (let i = 0; i < length; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    return result;
  },

  generateQRData(shareCode: string, personaType: PersonaType): string {
    const baseUrl = process.env.APP_BASE_URL || 'https://app.pepper.com';
    return `${baseUrl}/persona/${shareCode}?type=${personaType}`;
  },

  async generateCardImage(cardData: any, customTagline?: string): Promise<string> {
    // In a real implementation, this would call an image generation service
    // For now, return a placeholder URL
    const personaEmojis: Record<PersonaType, string> = {
      thrill_chaser: '🎢',
      focus_flame: '🎯',
      spark_connector: '🔥',
      easy_breezy: '🌊',
      steady_anchor: '🧱',
      plan_flare: '📍',
      undeclared: '❓',
    };

    const personaNames: Record<PersonaType, string> = {
      thrill_chaser: 'Thrill Chaser',
      focus_flame: 'Focus Flame',
      spark_connector: 'Spark Connector',
      easy_breezy: 'Easy Breezy',
      steady_anchor: 'Steady Anchor',
      plan_flare: 'Plan Flare',
      undeclared: 'Undeclared',
    };

    const persona = cardData.persona_type as PersonaType;
    const emoji = personaEmojis[persona];
    const name = personaNames[persona];
    const theme = cardData.card_theme;

    // Simulate image generation with a predictable URL
    const imageId = `${persona}_${theme}_${Date.now()}`;
    return `https://cdn.pepper.com/persona-cards/${imageId}.png`;
  },

  getPersonaColors(personaType: PersonaType): { primary: string; secondary: string } {
    const colorMap: Record<PersonaType, { primary: string; secondary: string }> = {
      thrill_chaser: { primary: '#FF6B6B', secondary: '#FF8E8E' },
      focus_flame: { primary: '#4ECDC4', secondary: '#70E5DC' },
      spark_connector: { primary: '#FFE66D', secondary: '#FFF195' },
      easy_breezy: { primary: '#95E1D3', secondary: '#B8EAE0' },
      steady_anchor: { primary: '#B983FF', secondary: '#D1A8FF' },
      plan_flare: { primary: '#FFA502', secondary: '#FFB833' },
      undeclared: { primary: '#A8A8A8', secondary: '#C4C4C4' },
    };

    return colorMap[personaType];
  },

  async cleanupExpiredCards(db: typeof db | Transaction<Database>): Promise<number> {
    const result = await db
      .deleteFrom('persona_cards')
      .where('expires_at', '<', sql`NOW()`)
      .executeTakeFirst();

    return Number(result.numDeletedRows || 0);
  },
};
