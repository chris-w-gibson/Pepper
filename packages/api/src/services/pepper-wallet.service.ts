import { db } from '../db';
import type { UserId } from '@pepper/shared';
import type { Kysely, Transaction } from 'kysely';
import type { Database } from '../db/types';
import { redisService } from './redis.service';
import { WebSocketService } from './websocket.service';

type KyselyDatabase = Kysely<Database> | Transaction<Database>;

export interface PepperTransaction {
  id: string;
  userId: UserId;
  type: 'credit' | 'debit';
  amount: number;
  category: 'daily_task' | 'spice_up' | 'refund' | 'referral' | 'milestone' | 'purchase';
  description: string;
  metadata?: Record<string, any>;
  createdAt: Date;
  balance_after: number;
}

export interface GroupedTransaction {
  category: string;
  description: string;
  totalAmount: number;
  count: number;
  transactions: PepperTransaction[];
  firstOccurrence: Date;
  lastOccurrence: Date;
}

export interface PepperLedger {
  currentBalance: number;
  transactions: PepperTransaction[];
  groupedTransactions: GroupedTransaction[];
  hasMore: boolean;
}

export class PepperWalletService {
  private wsService: WebSocketService;
  private readonly CACHE_KEY_PREFIX = 'pepper_balance:';
  private readonly CACHE_TTL = 60; // 1 minute for balance cache

  constructor() {
    this.wsService = new WebSocketService();
  }

  // Get current pepper balance (AC1: Real-time balance)
  async getBalance(userId: UserId, trx: KyselyDatabase = db): Promise<number> {
    // Check cache first
    const cacheKey = `${this.CACHE_KEY_PREFIX}${userId}`;
    const cached = await redisService.get(cacheKey);

    if (cached !== null) {
      return parseInt(cached, 10);
    }

    // Get from database
    const user = await trx
      .selectFrom('users')
      .select('pepper_balance')
      .where('id', '=', userId)
      .executeTakeFirst();

    const balance = user?.pepper_balance || 0;

    // Cache the result
    await redisService.set(cacheKey, balance.toString(), this.CACHE_TTL);

    return balance;
  }

  // Get pepper transaction ledger (AC2: Last 20 transactions)
  async getLedger(
    userId: UserId,
    limit: number = 20,
    offset: number = 0,
    trx: KyselyDatabase = db,
  ): Promise<PepperLedger> {
    // Get current balance
    const currentBalance = await this.getBalance(userId, trx);

    // Get transactions
    const transactions = await trx
      .selectFrom('pepper_transactions')
      .selectAll()
      .where('user_id', '=', userId)
      .orderBy('created_at', 'desc')
      .limit(limit + 1) // Get one extra to check hasMore
      .offset(offset)
      .execute();

    const hasMore = transactions.length > limit;
    const displayTransactions = transactions.slice(0, limit);

    // Convert to proper types
    const formattedTransactions: PepperTransaction[] = displayTransactions.map((t) => ({
      id: t.id,
      userId: t.user_id as UserId,
      type: t.type as 'credit' | 'debit',
      amount: t.amount,
      category: t.category as PepperTransaction['category'],
      description: t.description,
      metadata: t.metadata ? (JSON.parse(t.metadata) as Record<string, any>) : undefined,
      createdAt: t.created_at,
      balance_after: t.balance_after,
    }));

    // AC3: Group identical events for readability
    const groupedTransactions = this.groupTransactions(formattedTransactions);

    return {
      currentBalance,
      transactions: formattedTransactions,
      groupedTransactions,
      hasMore,
    };
  }

  // Group transactions by category and description (AC3)
  private groupTransactions(transactions: PepperTransaction[]): GroupedTransaction[] {
    const groups = new Map<string, GroupedTransaction>();

    transactions.forEach((transaction) => {
      const key = `${transaction.category}:${transaction.description}`;

      if (!groups.has(key)) {
        groups.set(key, {
          category: transaction.category,
          description: transaction.description,
          totalAmount: 0,
          count: 0,
          transactions: [],
          firstOccurrence: transaction.createdAt,
          lastOccurrence: transaction.createdAt,
        });
      }

      const group = groups.get(key)!;
      group.totalAmount += transaction.type === 'credit' ? transaction.amount : -transaction.amount;
      group.count++;
      group.transactions.push(transaction);

      if (transaction.createdAt < group.firstOccurrence) {
        group.firstOccurrence = transaction.createdAt;
      }
      if (transaction.createdAt > group.lastOccurrence) {
        group.lastOccurrence = transaction.createdAt;
      }
    });

    // Sort by last occurrence (most recent first)
    return Array.from(groups.values()).sort(
      (a, b) => b.lastOccurrence.getTime() - a.lastOccurrence.getTime(),
    );
  }

  // Add pepper transaction and update balance (AC4: Updates within 2s)
  async addTransaction(
    userId: UserId,
    type: 'credit' | 'debit',
    amount: number,
    category: PepperTransaction['category'],
    description: string,
    metadata?: Record<string, any>,
    trx: KyselyDatabase = db,
  ): Promise<PepperTransaction> {
    // Get current balance
    const currentBalance = await this.getBalance(userId, trx);

    // Calculate new balance
    const newBalance = type === 'credit' ? currentBalance + amount : currentBalance - amount;

    // Prevent negative balance
    if (newBalance < 0) {
      throw new Error('Insufficient pepper balance');
    }

    // Start transaction if not already in one
    const executeInTransaction = async (txn: KyselyDatabase) => {
      // Update user balance
      await txn
        .updateTable('users')
        .set({ pepper_balance: newBalance })
        .where('id', '=', userId)
        .execute();

      // Insert transaction record
      const result = await txn
        .insertInto('pepper_transactions')
        .values({
          user_id: userId,
          type,
          amount,
          category,
          description,
          metadata: metadata ? JSON.stringify(metadata) : undefined,
          balance_after: newBalance,
        })
        .returning('id')
        .returning('created_at')
        .executeTakeFirstOrThrow();

      return {
        id: result.id,
        userId,
        type,
        amount,
        category,
        description,
        metadata,
        createdAt: result.created_at,
        balance_after: newBalance,
      } as PepperTransaction;
    };

    const transaction = trx.isTransaction
      ? await executeInTransaction(trx)
      : await db.transaction().execute(async (txn) => executeInTransaction(txn));

    // Clear balance cache
    await redisService.del(`${this.CACHE_KEY_PREFIX}${userId}`);

    // Send real-time update via WebSocket (AC4)
    await this.wsService.sendToUser(userId, {
      type: 'pepper_balance_update',
      data: {
        newBalance,
        transaction,
      },
    });

    return transaction;
  }

  // Credit peppers to user
  async creditPeppers(
    userId: UserId,
    amount: number,
    category: PepperTransaction['category'],
    description: string,
    metadata?: Record<string, any>,
    trx?: KyselyDatabase,
  ): Promise<PepperTransaction> {
    return this.addTransaction(userId, 'credit', amount, category, description, metadata, trx);
  }

  // Debit peppers from user
  async debitPeppers(
    userId: UserId,
    amount: number,
    category: PepperTransaction['category'],
    description: string,
    metadata?: Record<string, any>,
    trx?: KyselyDatabase,
  ): Promise<PepperTransaction> {
    return this.addTransaction(userId, 'debit', amount, category, description, metadata, trx);
  }

  // Get transaction statistics
  async getTransactionStats(
    userId: UserId,
    days: number = 30,
    trx: KyselyDatabase = db,
  ): Promise<{
    totalEarned: number;
    totalSpent: number;
    netChange: number;
    earningsByCategory: Record<string, number>;
    spendingByCategory: Record<string, number>;
  }> {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const transactions = await trx
      .selectFrom('pepper_transactions')
      .selectAll()
      .where('user_id', '=', userId)
      .where('created_at', '>=', startDate)
      .execute();

    let totalEarned = 0;
    let totalSpent = 0;
    const earningsByCategory: Record<string, number> = {};
    const spendingByCategory: Record<string, number> = {};

    transactions.forEach((t) => {
      if (t.type === 'credit') {
        totalEarned += t.amount;
        earningsByCategory[t.category] = (earningsByCategory[t.category] || 0) + t.amount;
      } else {
        totalSpent += t.amount;
        spendingByCategory[t.category] = (spendingByCategory[t.category] || 0) + t.amount;
      }
    });

    return {
      totalEarned,
      totalSpent,
      netChange: totalEarned - totalSpent,
      earningsByCategory,
      spendingByCategory,
    };
  }

  // Batch update balances (for admin operations)
  async batchUpdateBalances(
    updates: Array<{ userId: UserId; amount: number; reason: string }>,
    trx: KyselyDatabase = db,
  ): Promise<void> {
    await db.transaction().execute(async (txn) => {
      for (const update of updates) {
        if (update.amount > 0) {
          await this.creditPeppers(
            update.userId,
            update.amount,
            'milestone',
            update.reason,
            undefined,
            txn,
          );
        } else if (update.amount < 0) {
          await this.debitPeppers(
            update.userId,
            Math.abs(update.amount),
            'purchase',
            update.reason,
            undefined,
            txn,
          );
        }
      }
    });
  }
}
