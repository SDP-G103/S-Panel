import React from 'react';
import { CampaignDashboard, CampaignDashboardProps } from './CampaignDashboard';
import { User, Service } from '../types';

export interface NewOrderProps {
  services?: Service[];
  currentUser: User | null;
  onOrderSuccess?: (deductedCharge?: number, remainingBalance?: number) => void;
  onOpenDeposit: () => void;
  onOpenAuth: () => void;
  initialServiceId?: string;
  onUpdateUserBalance?: (remainingBalance: number) => void;
  currency?: 'USD' | 'KHR';
}

/**
 * Main S-Panel v0.3 Targeted Campaign Dispatcher
 * Completely retires legacy SMM reseller dropdowns and provides targeted social growth engine.
 */
export const NewOrder: React.FC<NewOrderProps> = ({
  currentUser,
  onOpenDeposit,
  onOpenAuth,
  onOrderSuccess,
  onUpdateUserBalance,
  currency = 'USD',
}) => {
  return (
    <CampaignDashboard
      currentUser={currentUser}
      currency={currency}
      onOpenDeposit={onOpenDeposit}
      onOpenAuth={onOpenAuth}
      onCampaignSuccess={(newBal) => {
        if (onOrderSuccess) onOrderSuccess(undefined, newBal);
      }}
      onUpdateUserBalance={onUpdateUserBalance}
    />
  );
};

export default NewOrder;
