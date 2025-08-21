// Database type overrides for incorrect auto-generated types
// This file handles cases where the auto-generated database types don't match the actual database schema

export interface PepperTransactionsOverride {
  // The generated type has 'category' as a specific union, but in some places we use additional types
  category: 'daily_task' | 'spice_up' | 'refund' | 'referral' | 'milestone' | 'purchase' | 'earned' | 'spent' | 'refunded';
  // Adding 'reason' as an optional field for legacy support
  reason?: string;
}