import { FastifyPluginAsync } from 'fastify';
import { PepperWalletService } from '../services/pepper-wallet.service';

const pepperWalletService = new PepperWalletService();

interface WalletBalanceResponse {
  balance: number;
  lastUpdated: string;
}

interface TransactionHistoryResponse {
  transactions: Array<{
    id: string;
    amount: number;
    type: 'earned' | 'spent' | 'refunded';
    transactionType: string;
    description: string;
    createdAt: string;
    metadata?: Record<string, any>;
  }>;
  groupedTransactions: Array<{
    date: string;
    transactions: Array<{
      id: string;
      amount: number;
      type: string;
      transactionType: string;
      description: string;
      time: string;
    }>;
    dailyTotal: number;
  }>;
  hasMore: boolean;
}

interface WalletStatsResponse {
  balance: number;
  totalEarned: number;
  totalSpent: number;
  totalRefunded: number;
  averageDailyEarnings: number;
  currentStreak: number;
  transactionCounts: {
    earned: number;
    spent: number;
    refunded: number;
  };
}

const pepperWalletRoutes: FastifyPluginAsync = async (fastify) => {
  // Get current balance (US-008 AC1: Top-nav badge shows real-time balance)
  fastify.get<{ Reply: WalletBalanceResponse }>(
    '/balance',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      // Use the new wallet service which handles caching internally
      const balance = await pepperWalletService.getBalance(userId);

      return reply.send({
        balance,
        lastUpdated: new Date().toISOString(),
      });
    },
  );

  // Get transaction history (US-008 AC2: Tap opens ledger with last 20 transactions)
  fastify.get<{
    Querystring: { limit?: number; offset?: number; grouped?: boolean };
    Reply: TransactionHistoryResponse;
  }>(
    '/transactions',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;
      const { limit = 20, offset = 0, grouped = true } = request.query;

      // Use the new wallet service
      const ledger = await pepperWalletService.getLedger(userId, limit, offset);

      if (grouped) {
        // US-008 AC3: Groups identical events for readability
        return reply.send({
          transactions: [],
          groupedTransactions: ledger.groupedTransactions.map((group) => ({
            date: group.lastOccurrence.toISOString().split('T')[0],
            transactions: group.transactions.map((t) => ({
              id: t.id,
              amount: t.amount,
              type: t.type === 'credit' ? 'earned' : 'spent',
              transactionType: t.category,
              description: t.description,
              time: t.createdAt.toISOString().split('T')[1].split('.')[0],
            })),
            dailyTotal: group.totalAmount,
          })),
          hasMore: ledger.hasMore,
        });
      }

      // Get regular transaction list
      const formattedTransactions = ledger.transactions.map((t) => ({
        id: t.id,
        amount: t.amount,
        type: t.type === 'credit' ? 'earned' : t.category === 'refund' ? 'refunded' : 'spent',
        transactionType: t.category,
        description: t.description,
        createdAt: t.createdAt.toISOString(),
        metadata: t.metadata,
      }));

      return reply.send({
        transactions: formattedTransactions,
        groupedTransactions: [],
        hasMore: ledger.hasMore,
      });
    },
  );

  // Get wallet statistics
  fastify.get<{ Reply: WalletStatsResponse }>(
    '/stats',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      // Get current balance
      const balance = await pepperWalletService.getBalance(userId);

      // Get transaction statistics from the new service
      const stats = await pepperWalletService.getTransactionStats(userId, 30);

      // Calculate current earning streak
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const dailyEarnings = await fastify.db
        .selectFrom('pepper_transactions')
        .select([
          fastify.db.raw<string>('DATE(created_at)').as('date'),
          fastify.db.raw<number>('SUM(amount)').as('dailyTotal'),
        ])
        .where('user_id', '=', userId)
        .where('type', '=', 'credit')
        .where('created_at', '>=', thirtyDaysAgo)
        .groupBy(fastify.db.raw('DATE(created_at)'))
        .execute();

      const averageDailyEarnings =
        dailyEarnings.length > 0
          ? dailyEarnings.reduce((sum, d) => sum + d.dailyTotal, 0) / dailyEarnings.length
          : 0;

      // Calculate current earning streak
      let currentStreak = 0;
      const today = new Date().toISOString().split('T')[0];
      const checkDate = new Date();

      while (true) {
        const dateStr = checkDate.toISOString().split('T')[0];
        const hasEarning = dailyEarnings.some((d) => d.date === dateStr);

        if (!hasEarning && dateStr !== today) break;
        if (hasEarning) currentStreak++;

        checkDate.setDate(checkDate.getDate() - 1);
        if (currentStreak > 30) break; // Safety limit
      }

      return reply.send({
        balance,
        totalEarned: stats.totalEarned,
        totalSpent: stats.totalSpent,
        totalRefunded: stats.earningsByCategory.refund || 0,
        averageDailyEarnings,
        currentStreak,
        transactionCounts: {
          earned: Object.values(stats.earningsByCategory).length,
          spent: Object.values(stats.spendingByCategory).length,
          refunded: stats.earningsByCategory.refund ? 1 : 0,
        },
      });
    },
  );

  // Subscribe to real-time balance updates (US-008 AC4: Balance updates within <2s)
  fastify.get(
    '/subscribe',
    {
      onRequest: [fastify.authenticate],
    },
    async (request, reply) => {
      const userId = request.user.id;

      // US-008 AC1: Top-nav badge shows real-time balance via WebSocket
      // US-008 AC4: Balance updates within <2s after events
      // In production, this uses WebSocket for real-time updates
      return reply.send({
        subscribed: true,
        userId,
        websocketUrl: `/ws/pepper-balance/${userId}`,
        pollingInterval: 2000, // 2 seconds fallback for non-WebSocket clients
      });
    },
  );
};

// Helper function to generate human-readable descriptions
function getTransactionDescription(
  transactionType: string,
  metadata?: Record<string, any>,
): string {
  switch (transactionType) {
    case 'task_completion':
      return `Completed daily task: ${metadata?.taskTitle || 'Task'}`;
    case 'spice_message':
      return `Sent a Spice Up message to ${metadata?.recipientUsername || 'someone'}`;
    case 'spice_refund':
      return `Spice Up message refunded (no response)`;
    case 'referral_bonus':
      return `Referral bonus: ${metadata?.refereeUsername || 'Friend'} joined Pepper!`;
    case 'referral_signup_bonus':
      return `Welcome bonus from ${metadata?.referrerUsername || 'a friend'}`;
    case 'admin_grant':
      return `Special reward: ${metadata?.reason || 'Admin grant'}`;
    case 'profile_completion':
      return 'Profile completion milestone';
    case 'streak_bonus':
      return `${metadata?.days || 7}-day streak bonus!`;
    default:
      return transactionType.replace(/_/g, ' ');
  }
}

export default pepperWalletRoutes;
