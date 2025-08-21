import { useCallback, useState } from 'react';
import { usePepperContext } from '../contexts/PepperContext';
import { apiClient } from '../services/api';
import { useToast } from './useToast';
import type { 
  PepperTransaction,
  SpiceMessageRequest,
  PepperPurchaseRequest 
} from '@pepper/shared/types/pepper';

export function usePepper() {
  const { balance, refreshBalance, updateBalance } = usePepperContext();
  const { showToast } = useToast();
  const [isProcessing, setIsProcessing] = useState(false);

  const sendSpiceMessage = useCallback(async (
    userId: string, 
    message: string
  ): Promise<void> => {
    if (balance < 1) {
      showToast('Insufficient pepper balance', 'error');
      throw new Error('Insufficient balance');
    }

    setIsProcessing(true);
    try {
      const request: SpiceMessageRequest = {
        recipientId: userId,
        message,
        pepperAmount: 1,
      };

      await apiClient.sendSpiceMessage(request);
      
      // Optimistically update balance
      updateBalance(-1);
      
      showToast('Spice message sent! 🌶️', 'success');
      
      // Refresh actual balance in background
      setTimeout(() => refreshBalance(), 1000);
    } catch (error) {
      showToast('Failed to send spice message', 'error');
      throw error;
    } finally {
      setIsProcessing(false);
    }
  }, [balance, updateBalance, refreshBalance, showToast]);

  const purchasePepper = useCallback(async (
    packageId: string,
    amount: number,
    price: number
  ): Promise<void> => {
    setIsProcessing(true);
    try {
      const request: PepperPurchaseRequest = {
        packageId,
        amount,
        price,
        platform: 'ios', // Or detect platform
      };

      await apiClient.purchasePepper(request);
      
      // Update balance
      updateBalance(amount);
      
      showToast(`Added ${amount} peppers to your balance! 🎉`, 'success');
      
      // Refresh actual balance
      setTimeout(() => refreshBalance(), 1000);
    } catch (error) {
      showToast('Purchase failed', 'error');
      throw error;
    } finally {
      setIsProcessing(false);
    }
  }, [updateBalance, refreshBalance, showToast]);

  const getTransactionHistory = useCallback(async (
    page: number = 1,
    limit: number = 20
  ): Promise<PepperTransaction[]> => {
    try {
      const response = await apiClient.getPepperTransactions({ page, limit });
      return response.transactions;
    } catch (error) {
      showToast('Failed to load transaction history', 'error');
      throw error;
    }
  }, [showToast]);

  const checkSpiceRefund = useCallback(async (
    messageId: string
  ): Promise<boolean> => {
    try {
      const response = await apiClient.checkSpiceRefund(messageId);
      if (response.refunded) {
        updateBalance(1);
        showToast('Pepper refunded! They didn\'t respond in time.', 'info');
      }
      return response.refunded;
    } catch (error) {
      console.error('Failed to check refund:', error);
      return false;
    }
  }, [updateBalance, showToast]);

  return {
    balance,
    isProcessing,
    sendSpiceMessage,
    purchasePepper,
    getTransactionHistory,
    checkSpiceRefund,
    refreshBalance,
  };
}