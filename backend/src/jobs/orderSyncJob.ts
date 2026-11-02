import cron, { ScheduledTask } from 'node-cron';
import { syncActiveOrdersStatus } from '../services/provider.js';

let isSyncRunning = false;

/**
 * Worker logic to poll Khmer-SMM API for pending/processing orders and synchronize status with DB
 */
export const syncPendingOrders = async () => {
  if (isSyncRunning) {
    console.log('[Order Sync Job] Previous Khmer-SMM sync cycle is still active. Skipping run.');
    return { checked: 0, updated: 0, refunded: 0 };
  }

  isSyncRunning = true;
  try {
    const result = await syncActiveOrdersStatus();
    return {
      checked: result.checkedCount,
      updated: result.updatedCount,
      refunded: result.refundedCount,
    };
  } catch (err: any) {
    console.error('[Order Sync Job] Error in syncActiveOrdersStatus:', err.message);
    return { checked: 0, updated: 0, refunded: 0 };
  } finally {
    isSyncRunning = false;
  }
};

/**
 * Initialize node-cron schedule: runs every 2 minutes
 */
export const initOrderSyncJob = (): ScheduledTask => {
  console.log('[Order Sync Job] Initializing Khmer-SMM real-time order status sync worker (schedule: */2 * * * *)...');

  // Schedule task every 2 minutes
  const task = cron.schedule('*/2 * * * *', async () => {
    await syncPendingOrders();
  });

  return task;
};

export default initOrderSyncJob;
