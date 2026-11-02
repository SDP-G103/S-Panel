import prisma from '../db/prisma.js';
import { SmmClient } from '../utils/smmClient.js';

class OrderQueueDispatcher {
  private queue: string[] = [];
  private isProcessing = false;

  dispatch(orderId: string): void {
    this.queue.push(orderId);
    this.processNext();
  }

  private async processNext(): Promise<void> {
    if (this.isProcessing || this.queue.length === 0) {
      return;
    }

    this.isProcessing = true;
    const orderId = this.queue.shift();

    if (!orderId) {
      this.isProcessing = false;
      return;
    }

    try {
      await this.processOrder(orderId);
    } catch (err: any) {
      console.error(`[Order Dispatcher] Failed to process order ${orderId}:`, err.message);
    } finally {
      this.isProcessing = false;
      if (this.queue.length > 0) {
        setImmediate(() => this.processNext());
      }
    }
  }

  private async processOrder(orderId: string): Promise<void> {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        service: {
          include: { provider: true },
        },
        user: true,
      },
    });

    if (!order || order.status !== 'Pending') {
      return;
    }

    const { service } = order;
    if (!service.provider || !service.providerServiceId) {
      // Internal or no provider configured: mark In_Progress
      await prisma.order.update({
        where: { id: order.id },
        data: {
          status: 'In_Progress',
          providerOrderId: `INT-${Math.floor(100000 + Math.random() * 900000)}`,
        },
      });
      return;
    }

    const provider = service.provider;
    const client = new SmmClient(provider.apiUrl, provider.apiKey);

    const result = await client.addOrder(service.providerServiceId, order.link, order.quantity);

    if (result.error || !result.order) {
      console.error(`[Order Dispatcher] Provider rejected order ${order.id}:`, result.error);

      // Auto-Refund on dispatch failure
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
            action: 'DISPATCH_FAILURE_AUTO_REFUND',
            payload: JSON.stringify({
              orderId: order.id,
              charge: order.charge,
              reason: result.error || 'Provider rejected request',
            }),
          },
        });
      });
      return;
    }

    // Success: save providerOrderId and update status to In_Progress
    await prisma.order.update({
      where: { id: order.id },
      data: {
        providerOrderId: String(result.order),
        status: 'In_Progress',
      },
    });

    console.log(`[Order Dispatcher] Order ${order.id} sent to provider. Provider ID: ${result.order}`);
  }
}

export const orderQueueDispatcher = new OrderQueueDispatcher();

import { syncActiveOrdersStatus } from '../services/provider.js';

/**
 * Background Status Sync & Auto-Refund Worker (Worker B)
 * Synchronizes active orders with Khmer-SMM provider and executes automatic refunds
 */
export async function runStatusSyncJob(): Promise<{ synced: number; refunded: number }> {
  try {
    const result = await syncActiveOrdersStatus();
    return {
      synced: result.updatedCount,
      refunded: result.refundedCount,
    };
  } catch (err: any) {
    console.error('[Status Sync Worker] Error syncing orders via Khmer-SMM:', err.message);
    return { synced: 0, refunded: 0 };
  }
}

// Start recurring cron runner every 60 seconds
export function initBackgroundWorkers(): void {
  console.log('[Worker] Initializing Khmer-SMM Order Status Sync Worker (60s interval)...');
  setInterval(() => {
    runStatusSyncJob().catch((err) => {
      console.error('[Worker] Recurring sync error:', err.message);
    });
  }, 60000);
}
