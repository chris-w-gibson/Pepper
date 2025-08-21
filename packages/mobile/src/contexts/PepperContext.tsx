import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { apiClient } from '../services/api';
import type { PepperBalance } from '@pepper/shared/types/pepper';

interface PepperContextValue {
  balance: number;
  isLoading: boolean;
  error: Error | null;
  refreshBalance: () => Promise<void>;
  updateBalance: (amount: number) => void;
}

const PepperContext = createContext<PepperContextValue | undefined>(undefined);

interface PepperProviderProps {
  children: ReactNode;
}

export function PepperProvider({ children }: PepperProviderProps) {
  const [balance, setBalance] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchBalance = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await apiClient.getPepperBalance();
      setBalance(data.balance);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch balance'));
      console.error('Failed to fetch pepper balance:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const updateBalance = useCallback((amount: number) => {
    setBalance(prev => Math.max(0, prev + amount));
  }, []);

  const refreshBalance = useCallback(async () => {
    await fetchBalance();
  }, [fetchBalance]);

  useEffect(() => {
    fetchBalance();

    // Refresh balance every 30 seconds
    const interval = setInterval(fetchBalance, 30000);

    // Listen for app becoming active to refresh balance
    const handleAppStateChange = (state: string) => {
      if (state === 'active') {
        fetchBalance();
      }
    };

    return () => {
      clearInterval(interval);
    };
  }, [fetchBalance]);

  const value: PepperContextValue = {
    balance,
    isLoading,
    error,
    refreshBalance,
    updateBalance,
  };

  return <PepperContext.Provider value={value}>{children}</PepperContext.Provider>;
}

export function usePepperContext() {
  const context = useContext(PepperContext);
  if (!context) {
    throw new Error('usePepperContext must be used within a PepperProvider');
  }
  return context;
}