import { db } from '../db';
import { sql } from 'kysely';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import type { UserId } from '@pepper/shared';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export type PepperTransactionType =
  | 'earned'
  | 'spent'
  | 'refunded'
  | 'referral_bonus'
  | 'referral_signup_bonus'
  | 'admin_grant';

export interface PepperTransaction {
  userId: UserId;
  amount: number;
  type: PepperTransactionType;
  transactionType: string;
  relatedEntityId?: string;
  metadata?: Record<string, any>;
}

export class PepperService {
  async awardPeppers(
    userId: UserId,
    amount: number,
    transactionType: string,
    metadata?: Record<string, any>,
    trx: KyselyDatabase = db,
  ): Promise<number> {
    // Update user balance
    await trx
      .updateTable('users')
      .set({ pepper_balance: sql`pepper_balance + ${amount}` })
      .where('id', '=', userId)
      .execute();

    // Get new balance
    const user = await trx
      .selectFrom('users')
      .select('pepper_balance')
      .where('id', '=', userId)
      .executeTakeFirst();

    const newBalance = user?.pepper_balance || 0;

    // Record transaction
    const description = `${transactionType}`;
    await trx
      .insertInto('pepper_transactions')
      .values({
        user_id: userId,
        type: 'credit',
        amount,
        category: 'daily_task',
        description,
        metadata: metadata ? JSON.stringify(metadata) : null,
        balance_after: newBalance,
      })
      .execute();

    return newBalance;
  }

  async spendPeppers(
    userId: UserId,
    amount: number,
    transactionType: string,
    relatedEntityId?: string,
    metadata?: Record<string, any>,
    trx: KyselyDatabase = db,
  ): Promise<{ success: boolean; newBalance: number; error?: string }> {
    // Check current balance
    const user = await trx
      .selectFrom('users')
      .select('pepper_balance')
      .where('id', '=', userId)
      .executeTakeFirst();

    if (!user || user.pepper_balance < amount) {
      return {
        success: false,
        newBalance: user?.pepper_balance || 0,
        error: 'Insufficient pepper balance',
      };
    }

    // Deduct peppers
    await trx
      .updateTable('users')
      .set({ pepper_balance: sql`pepper_balance - ${amount}` })
      .where('id', '=', userId)
      .execute();

    // Record transaction
    const description = `${transactionType}${relatedEntityId ? ' (id: ' + relatedEntityId + ')' : ''}`;
    await trx
      .insertInto('pepper_transactions')
      .values({
        user_id: userId,
        type: 'debit',
        amount: amount,
        category: 'spice_up',
        description,
        metadata: metadata ? JSON.stringify(metadata) : null,
        balance_after: user.pepper_balance - amount,
      })
      .execute();

    return {
      success: true,
      newBalance: user.pepper_balance - amount,
    };
  }

  async refundPeppers(
    userId: UserId,
    amount: number,
    transactionType: string,
    relatedEntityId?: string,
    metadata?: Record<string, any>,
    trx: KyselyDatabase = db,
  ): Promise<number> {
    // Add peppers back
    await trx
      .updateTable('users')
      .set({ pepper_balance: sql`pepper_balance + ${amount}` })
      .where('id', '=', userId)
      .execute();

    // Get new balance
    const user = await trx
      .selectFrom('users')
      .select('pepper_balance')
      .where('id', '=', userId)
      .executeTakeFirst();

    const newBalance = user?.pepper_balance || 0;

    // Record refund transaction
    const description = `${transactionType}${relatedEntityId ? ' (id: ' + relatedEntityId + ')' : ''}`;
    await trx
      .insertInto('pepper_transactions')
      .values({
        user_id: userId,
        type: 'credit',
        amount,
        category: 'refund',
        description,
        metadata: metadata ? JSON.stringify(metadata) : null,
        balance_after: newBalance,
      })
      .execute();

    return newBalance;
  }

  async getBalance(userId: UserId, trx: KyselyDatabase = db): Promise<number> {
    const user = await trx
      .selectFrom('users')
      .select('pepper_balance')
      .where('id', '=', userId)
      .executeTakeFirst();

    return user?.pepper_balance || 0;
  }

  async getTransactionHistory(
    userId: UserId,
    limit: number = 20,
    offset: number = 0,
    trx: KyselyDatabase = db,
  ): Promise<
    Array<{
      id: string;
      amount: number;
      type: string;
      transactionType: string;
      createdAt: Date;
      metadata?: Record<string, any>;
    }>
  > {
    const transactions = await trx
      .selectFrom('pepper_transactions')
      .select(['id', 'amount', 'type', 'description', 'created_at', 'metadata', 'category'])
      .where('user_id', '=', userId)
      .orderBy('created_at', 'desc')
      .limit(limit)
      .offset(offset)
      .execute();

    return transactions.map((t) => {
      let metadata;
      if (t.metadata) {
        try {
          metadata = JSON.parse(t.metadata);
        } catch {
          metadata = undefined;
        }
      }
      return {
        id: t.id,
        amount: t.amount,
        type: t.type,
        transactionType: t.category,
        createdAt: t.created_at,
        metadata,
      };
    });
  }

  async getGroupedTransactions(
    userId: UserId,
    trx: KyselyDatabase = db,
  ): Promise<
    Array<{
      date: string;
      transactions: Array<{
        id: string;
        amount: number;
        type: string;
        transactionType: string;
        time: string;
        metadata?: Record<string, any>;
      }>;
      dailyTotal: number;
    }>
  > {
    const transactions = await this.getTransactionHistory(userId, 50, 0, trx);

    // Group by date
    const grouped = new Map<string, typeof transactions>();

    transactions.forEach((t) => {
      const date = t.createdAt.toISOString().split('T')[0];
      if (!grouped.has(date)) {
        grouped.set(date, []);
      }
      grouped.get(date)!.push(t);
    });

    // Convert to array with daily totals
    return Array.from(grouped.entries()).map(([date, txns]) => ({
      date,
      transactions: txns.map((t) => ({
        id: t.id,
        amount: t.amount,
        type: t.type,
        transactionType: t.transactionType,
        time: t.createdAt.toTimeString().split(' ')[0],
        metadata: t.metadata,
      })),
      dailyTotal: txns.reduce((sum, t) => sum + t.amount, 0),
    }));
  }
}
