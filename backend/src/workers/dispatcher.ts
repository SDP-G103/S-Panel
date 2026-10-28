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

/**
 * Background Status Sync & Auto-Refund Worker (Worker B)
 * Synchronizes orders in Pending or In_Progress with external providers
 */
export async function runStatusSyncJob(): Promise<{ synced: number; refunded: number }> {
  let synced = 0;
  let refunded = 0;

  try {
    const activeOrders = await prisma.order.findMany({
      where: {
        status: { in: ['Pending', 'In_Progress'] },
        providerOrderId: { not: null },
      },
      include: {
        service: {
          include: { provider: true },
        },
        user: true,
      },
      take: 50,
    });

    for (const order of activeOrders) {
      if (!order.service.provider || !order.providerOrderId) continue;

      const provider = order.service.provider;
      const client = new SmmClient(provider.apiUrl, provider.apiKey);

      const statusRes = await client.getStatus(order.providerOrderId);
      if (statusRes.error) continue;

      const rawStatus = (statusRes.status || '').toLowerCase();
      const startCount = parseInt(statusRes.start_count || '0', 10) || order.startCount;
      const remains = parseInt(statusRes.remains || '0', 10);

      if (rawStatus === 'completed') {
        await prisma.order.update({
          where: { id: order.id },
          data: {
            status: 'Completed',
            startCount,
            remains: 0,
          },
        });
        synced++;
      } else if (rawStatus === 'canceled' || rawStatus === 'cancelled') {
        // Auto-Refund Full Charge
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
              action: 'ORDER_CANCELED_AUTO_REFUND',
              payload: JSON.stringify({
                orderId: order.id,
                refundAmount: order.charge,
              }),
            },
          });
        });
        refunded++;
      } else if (rawStatus === 'partial') {
        // Auto-Refund Remaining Portion: (Remains / Quantity) * Charge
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
              startCount,
              remains,
            },
          });

          await tx.systemLog.create({
            data: {
              userId: order.userId,
              action: 'ORDER_PARTIAL_AUTO_REFUND',
              payload: JSON.stringify({
                orderId: order.id,
                remains,
                quantity: order.quantity,
                refundAmount,
              }),
            },
          });
        });
        refunded++;
      } else if (rawStatus === 'in_progress' || rawStatus === 'processing' || rawStatus === 'in progress') {
        await prisma.order.update({
          where: { id: order.id },
          data: {
            status: 'In_Progress',
            startCount,
            remains,
          },
        });
        synced++;
      }
    }
  } catch (err: any) {
    console.error('[Status Sync Worker] Error syncing orders:', err.message);
  }

  return { synced, refunded };
}

// Start recurring cron runner every 60 seconds
export function initBackgroundWorkers(): void {
  console.log('[Worker] Initializing Order Dispatcher and Status Sync Worker...');
  setInterval(() => {
    runStatusSyncJob().catch((err) => {
      console.error('[Worker] Recurring sync error:', err.message);
    });
  }, 60000);
}
