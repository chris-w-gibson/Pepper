import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PepperWalletService } from './pepper-wallet.service';
import { WebSocketService } from './websocket.service';
import { redisService } from './redis.service';
import type { UserId } from '@pepper/shared';

vi.mock('./websocket.service');
vi.mock('./redis.service', () => ({
  redisService: {
    get: vi.fn(),
    set: vi.fn(),
    del: vi.fn(),
  },
}));

describe('PepperWalletService', () => {
  let service: PepperWalletService;
  let mockWsService: any;

  beforeEach(() => {
    service = new PepperWalletService();
    mockWsService = (service as any).wsService;
    vi.clearAllMocks();
  });

  describe('getBalance', () => {
    const userId = 'user123' as UserId;

    it('returns cached balance if available', async () => {
      vi.mocked(redisService.get).mockResolvedValue('100');

      const balance = await service.getBalance(userId);

      expect(balance).toBe(100);
      expect(redisService.get).toHaveBeenCalledWith('pepper_balance:user123');
    });

    it('fetches from database if not cached', async () => {
      vi.mocked(redisService.get).mockResolvedValue(null);

      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({ pepper_balance: 50 }),
      };

      const balance = await service.getBalance(userId, mockDb as any);

      expect(balance).toBe(50);
      expect(redisService.set).toHaveBeenCalledWith('pepper_balance:user123', '50', 60);
    });
  });

  describe('getLedger', () => {
    const userId = 'user123' as UserId;

    it('returns transactions and groups them', async () => {
      const mockTransactions = [
        {
          id: '1',
          user_id: userId,
          type: 'credit',
          amount: 5,
          category: 'daily_task',
          description: 'Completed daily login',
          metadata: null,
          created_at: new Date('2024-01-15T10:00:00Z'),
          balance_after: 105,
        },
        {
          id: '2',
          user_id: userId,
          type: 'credit',
          amount: 5,
          category: 'daily_task',
          description: 'Completed daily login',
          metadata: null,
          created_at: new Date('2024-01-14T10:00:00Z'),
          balance_after: 100,
        },
        {
          id: '3',
          user_id: userId,
          type: 'debit',
          amount: 1,
          category: 'spice_up',
          description: 'Sent spice up message',
          metadata: { recipient: 'user456' },
          created_at: new Date('2024-01-13T15:00:00Z'),
          balance_after: 95,
        },
      ];

      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        selectAll: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        orderBy: vi.fn().mockReturnThis(),
        limit: vi.fn().mockReturnThis(),
        offset: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({ pepper_balance: 105 }),
        execute: vi.fn().mockResolvedValue(mockTransactions),
      };

      const ledger = await service.getLedger(userId, 20, 0, mockDb as any);

      expect(ledger.currentBalance).toBe(105);
      expect(ledger.transactions).toHaveLength(3);
      expect(ledger.groupedTransactions).toHaveLength(2); // Daily tasks grouped together
      expect(ledger.groupedTransactions[0].count).toBe(2);
      expect(ledger.groupedTransactions[0].totalAmount).toBe(10);
    });
  });

  describe('addTransaction', () => {
    const userId = 'user123' as UserId;

    it('credits peppers successfully', async () => {
      vi.mocked(redisService.get).mockResolvedValue(null);
      mockWsService.sendToUser = vi.fn();

      const mockTxn = {
        isTransaction: true,
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({ pepper_balance: 100 }),
        updateTable: vi.fn().mockReturnThis(),
        set: vi.fn().mockReturnThis(),
        execute: vi.fn(),
        insertInto: vi.fn().mockReturnThis(),
        values: vi.fn().mockReturnThis(),
        returning: vi.fn().mockReturnThis(),
        executeTakeFirstOrThrow: vi.fn().mockResolvedValue({
          id: 'tx123',
          created_at: new Date(),
        }),
      };

      const transaction = await service.addTransaction(
        userId,
        'credit',
        10,
        'daily_task',
        'Completed daily login',
        undefined,
        mockTxn as any,
      );

      expect(transaction.amount).toBe(10);
      expect(transaction.balance_after).toBe(110);
      expect(redisService.del).toHaveBeenCalledWith('pepper_balance:user123');
      expect(mockWsService.sendToUser).toHaveBeenCalledWith(userId, {
        type: 'pepper_balance_update',
        data: {
          newBalance: 110,
          transaction: expect.any(Object),
        },
      });
    });

    it('prevents negative balance', async () => {
      vi.mocked(redisService.get).mockResolvedValue(null);

      const mockDb = {
        isTransaction: false,
        selectFrom: vi.fn().mockReturnThis(),
        select: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        executeTakeFirst: vi.fn().mockResolvedValue({ pepper_balance: 5 }),
      };

      await expect(
        service.addTransaction(
          userId,
          'debit',
          10,
          'spice_up',
          'Send message',
          undefined,
          mockDb as any,
        ),
      ).rejects.toThrow('Insufficient pepper balance');
    });
  });

  describe('getTransactionStats', () => {
    it('calculates statistics correctly', async () => {
      const mockTransactions = [
        { type: 'credit', amount: 10, category: 'daily_task' },
        { type: 'credit', amount: 5, category: 'daily_task' },
        { type: 'credit', amount: 20, category: 'referral' },
        { type: 'debit', amount: 1, category: 'spice_up' },
        { type: 'debit', amount: 1, category: 'spice_up' },
      ];

      const mockDb = {
        selectFrom: vi.fn().mockReturnThis(),
        selectAll: vi.fn().mockReturnThis(),
        where: vi.fn().mockReturnThis(),
        execute: vi.fn().mockResolvedValue(mockTransactions),
      };

      const stats = await service.getTransactionStats('user123' as UserId, 30, mockDb as any);

      expect(stats.totalEarned).toBe(35);
      expect(stats.totalSpent).toBe(2);
      expect(stats.netChange).toBe(33);
      expect(stats.earningsByCategory.daily_task).toBe(15);
      expect(stats.earningsByCategory.referral).toBe(20);
      expect(stats.spendingByCategory.spice_up).toBe(2);
    });
  });
});
