import cron, { ScheduledTask } from 'node-cron';
import prisma from '../db/prisma.js';
import { japService } from '../services/japService.js';
import { mapJapStatus } from '../controllers/japController.js';

let isSyncRunning = false;

/**
 * Worker logic to poll JAP API for pending/in-progress orders and sync status with DB
 */
export const syncPendingOrders = async (): Promise<{ checked: number; updated: number; refunded: number }> => {
  if (isSyncRunning) {
    console.log('[Order Sync Job] Previous sync cycle is still active. Skipping concurrent run.');
    return { checked: 0, updated: 0, refunded: 0 };
  }

  isSyncRunning = true;
  console.log(`[Order Sync Job] [${new Date().toISOString()}] Starting order status synchronization worker...`);

  let checkedCount = 0;
  let updatedCount = 0;
  let refundedCount = 0;

  try {
    // Query all orders with status 'Pending' or 'In progress' that have a JAP order ID
    const pendingOrders = await prisma.order.findMany({
      where: {
        status: { in: ['Pending', 'pending', 'In progress', 'In_Progress', 'in_progress', 'Processing', 'processing'] },
        providerOrderId: { not: null },
      },
      include: {
        user: true,
      },
      orderBy: { createdAt: 'asc' },
      take: 100, // Batch limit to respect rate limits
    });

    checkedCount = pendingOrders.length;
    console.log(`[Order Sync Job] Found ${checkedCount} active order(s) awaiting provider status verification.`);

    for (const order of pendingOrders) {
      if (!order.providerOrderId) continue;

      try {
        const statusResponse = await japService.checkOrderStatus(order.providerOrderId);

        if (!statusResponse || statusResponse.error || !statusResponse.status) {
          console.warn(`[Order Sync Job] Could not fetch status for order ${order.id} (JAP #${order.providerOrderId}):`, statusResponse?.error || 'Empty status');
          continue;
        }

        const newStatus = mapJapStatus(statusResponse.status);
        const remains = statusResponse.remains !== undefined ? parseInt(String(statusResponse.remains), 10) : order.remains;
        const startCount = statusResponse.start_count !== undefined ? parseInt(String(statusResponse.start_count), 10) : order.startCount;

        // Check if status changed or remains updated
        const statusChanged = newStatus !== order.status;
        const remainsChanged = !isNaN(remains) && remains !== order.remains;

        if (!statusChanged && !remainsChanged) {
          continue;
        }

        // Handle Canceled / Partial refunds atomically
        if (newStatus === 'Canceled') {
          // Full refund if canceled by provider
          await prisma.$transaction(async (tx) => {
            await tx.user.update({
              where: { id: order.userId },
              data: { balance: { increment: order.charge } },
            });

            await tx.order.update({
              where: { id: order.id },
              data: {
                status: 'Canceled',
                remains: order.quantity,
              },
            });

            await tx.systemLog.create({
              data: {
                userId: order.userId,
                action: 'JAP_ORDER_AUTO_REFUND_CANCELED',
                payload: JSON.stringify({
                  orderId: order.id,
                  providerOrderId: order.providerOrderId,
                  refundAmount: order.charge,
                  reason: 'Order canceled by upstream provider (JAP)',
                }),
              },
            });
          });

          refundedCount++;
          updatedCount++;
          console.log(`[Order Sync Job] Order ${order.id} (JAP #${order.providerOrderId}) CANCELED -> Refunded $${order.charge.toFixed(4)} to user.`);
        } else if (newStatus === 'Partial' && !isNaN(remains) && remains > 0 && order.quantity > 0) {
          // Proportional refund for partial fulfillment
          const refundAmount = parseFloat(((remains / order.quantity) * order.charge).toFixed(4));

          await prisma.$transaction(async (tx) => {
            if (refundAmount > 0) {
              await tx.user.update({
                where: { id: order.userId },
                data: { balance: { increment: refundAmount } },
              });
            }

            await tx.order.update({
              where: { id: order.id },
              data: {
                status: 'Partial',
                remains,
                startCount: isNaN(startCount) ? order.startCount : startCount,
              },
            });

            await tx.systemLog.create({
              data: {
                userId: order.userId,
                action: 'JAP_ORDER_PARTIAL_REFUND',
                payload: JSON.stringify({
                  orderId: order.id,
                  providerOrderId: order.providerOrderId,
                  refundAmount,
                  remains,
                  totalQuantity: order.quantity,
                }),
              },
            });
          });

          refundedCount++;
          updatedCount++;
          console.log(`[Order Sync Job] Order ${order.id} (JAP #${order.providerOrderId}) PARTIAL (${remains}/${order.quantity} remains) -> Refunded $${refundAmount.toFixed(4)}.`);
        } else {
          // Standard status update (Completed, In_Progress, etc.)
          await prisma.order.update({
            where: { id: order.id },
            data: {
              status: newStatus,
              remains: isNaN(remains) ? order.remains : remains,
              startCount: isNaN(startCount) ? order.startCount : startCount,
            },
          });

          updatedCount++;
          console.log(`[Order Sync Job] Order ${order.id} (JAP #${order.providerOrderId}) updated status -> ${newStatus}`);
        }
      } catch (err: any) {
        console.error(`[Order Sync Job] Error processing order ${order.id}:`, err.message);
      }
    }

    console.log(`[Order Sync Job] Sync cycle finished. Checked: ${checkedCount}, Updated: ${updatedCount}, Refunded: ${refundedCount}`);
  } catch (globalErr: any) {
    console.error('[Order Sync Job] Global worker error:', globalErr.message);
  } finally {
    isSyncRunning = false;
  }

  return { checked: checkedCount, updated: updatedCount, refunded: refundedCount };
};

/**
 * Initialize node-cron schedule every 5 minutes (schedule: every 5 minutes)
 */
export const initOrderSyncJob = (): ScheduledTask => {
  console.log('[Order Sync Job] Initializing JustAnotherPanel (JAP) order sync cron job (schedule: */5 * * * *)...');

  // Schedule task every 5 minutes
  const task = cron.schedule('*/5 * * * *', async () => {
    await syncPendingOrders();
  });

  return task;
};

export default initOrderSyncJob;
