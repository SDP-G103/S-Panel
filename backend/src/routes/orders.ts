import { Router, Response } from 'express';
import { z } from 'zod';
import prisma from '../db/prisma.js';
import { requireAuth, AuthenticatedRequest } from '../middleware/auth.js';
import { logSystemAction } from '../middleware/audit.js';
import { createOrder } from '../controllers/order.controller.js';

const router = Router();

// POST /api/orders - Create a new order with atomic balance deduction (Anti-Race Condition)
router.post('/', requireAuth, createOrder);


import { syncOrderStatus } from '../services/smmService.js';

// GET /api/orders - Get user's orders with filter & pagination
router.get('/', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { status, search } = req.query;

    const where: any = { userId };
    if (status && status !== 'all') {
      where.status = String(status);
    }
    if (search) {
      where.OR = [
        { id: { contains: String(search) } },
        { link: { contains: String(search) } },
        { service: { name: { contains: String(search) } } },
        { providerOrderId: { contains: String(search) } },
      ];
    }

    const rawOrders = await prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        service: {
          select: { name: true, category: true },
        },
      },
      take: 100,
    });

    const orders = rawOrders.map((o) => ({
      id: o.id,
      serviceName: o.service?.name || 'SMM Service',
      service: {
        name: o.service?.name || 'SMM Service',
        category: o.service?.category || 'SMM',
      },
      link: o.link,
      quantity: o.quantity,
      charge: o.charge,
      cost: o.cost,
      remains: o.remains,
      startCount: o.startCount,
      providerOrderId: o.providerOrderId,
      status: o.status,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
    }));

    res.json({ success: true, count: orders.length, orders });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// POST /api/orders/sync - Synchronize live status with SMMSpeed provider
router.post('/sync', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { orderIds } = req.body || {};

    const where: any = {
      userId,
      providerOrderId: { not: null },
    };

    if (Array.isArray(orderIds) && orderIds.length > 0) {
      where.OR = [
        { id: { in: orderIds.map(String) } },
        { providerOrderId: { in: orderIds.map(String) } },
      ];
    } else {
      where.status = { in: ['Pending', 'In_Progress', 'Processing'] };
    }

    const ordersToSync = await prisma.order.findMany({
      where,
      include: { service: true },
    });

    let updatedCount = 0;
    const syncResults: any[] = [];

    for (const order of ordersToSync) {
      if (!order.providerOrderId) continue;

      try {
        const statusData = await syncOrderStatus(order.providerOrderId);

        // Normalize status to our schema
        const newStatus = statusData.status;
        const newRemains = statusData.remains !== undefined ? statusData.remains : order.remains;
        const newStartCount = statusData.startCount !== undefined ? statusData.startCount : order.startCount;

        // Auto-refund balance if order was Canceled or Partial
        if (newStatus === 'Canceled' && order.status !== 'Canceled') {
          await prisma.$transaction([
            prisma.user.update({
              where: { id: userId },
              data: { balance: { increment: order.charge } },
            }),
            prisma.order.update({
              where: { id: order.id },
              data: {
                status: 'Canceled',
                remains: newRemains,
                startCount: newStartCount,
              },
            }),
            prisma.systemLog.create({
              data: {
                userId,
                action: 'SMM_ORDER_AUTO_REFUND_CANCELED',
                payload: JSON.stringify({
                  orderId: order.id,
                  providerOrderId: order.providerOrderId,
                  refundAmount: order.charge,
                }),
              },
            }),
          ]);
        } else if (newStatus === 'Partial' && order.status !== 'Partial' && newRemains > 0) {
          const refundRatio = Math.min(1, newRemains / order.quantity);
          const refundAmount = parseFloat((order.charge * refundRatio).toFixed(4));

          await prisma.$transaction([
            prisma.user.update({
              where: { id: userId },
              data: { balance: { increment: refundAmount } },
            }),
            prisma.order.update({
              where: { id: order.id },
              data: {
                status: 'Partial',
                remains: newRemains,
                startCount: newStartCount,
              },
            }),
            prisma.systemLog.create({
              data: {
                userId,
                action: 'SMM_ORDER_PARTIAL_REFUND',
                payload: JSON.stringify({
                  orderId: order.id,
                  providerOrderId: order.providerOrderId,
                  remains: newRemains,
                  refundAmount,
                }),
              },
            }),
          ]);
        } else {
          await prisma.order.update({
            where: { id: order.id },
            data: {
              status: newStatus,
              remains: newRemains,
              startCount: newStartCount,
            },
          });
        }

        updatedCount++;
        syncResults.push({
          id: order.id,
          providerOrderId: order.providerOrderId,
          status: newStatus,
          remains: newRemains,
        });
      } catch (syncErr: any) {
        console.warn(`[Sync] Could not sync order ${order.id} (${order.providerOrderId}):`, syncErr.message);
      }
    }

    // Fetch refreshed list
    const refreshedOrders = await prisma.order.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        service: {
          select: { name: true, category: true },
        },
      },
      take: 100,
    });

    const orders = refreshedOrders.map((o) => ({
      id: o.id,
      serviceName: o.service?.name || 'SMM Service',
      service: {
        name: o.service?.name || 'SMM Service',
        category: o.service?.category || 'SMM',
      },
      link: o.link,
      quantity: o.quantity,
      charge: o.charge,
      cost: o.cost,
      remains: o.remains,
      startCount: o.startCount,
      providerOrderId: o.providerOrderId,
      status: o.status,
      createdAt: o.createdAt.toISOString(),
      updatedAt: o.updatedAt.toISOString(),
    }));

    res.json({
      success: true,
      message: `Successfully synchronized ${updatedCount} orders with SMMSpeed.`,
      updatedCount,
      syncResults,
      orders,
    });
  } catch (err: any) {
    console.error('[Orders Sync] Error:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to sync orders.' });
  }
});

// POST /api/orders/:id/sync - Synchronize single order with provider
router.post('/:id/sync', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const order = await prisma.order.findFirst({
      where: { id, userId },
      include: { service: true },
    });

    if (!order) {
      res.status(404).json({ success: false, error: 'Order not found.' });
      return;
    }

    if (!order.providerOrderId) {
      res.json({ success: true, message: 'Internal order (no provider ID)', order });
      return;
    }

    const statusData = await syncOrderStatus(order.providerOrderId);
    const newStatus = statusData.status;
    const newRemains = statusData.remains !== undefined ? statusData.remains : order.remains;
    const newStartCount = statusData.startCount !== undefined ? statusData.startCount : order.startCount;

    const updated = await prisma.order.update({
      where: { id },
      data: {
        status: newStatus,
        remains: newRemains,
        startCount: newStartCount,
      },
      include: {
        service: {
          select: { name: true, category: true },
        },
      },
    });

    res.json({
      success: true,
      message: `Order status synchronized: ${newStatus}`,
      order: {
        ...updated,
        serviceName: updated.service?.name,
      },
    });
  } catch (err: any) {
    res.status(400).json({ success: false, error: err.message || 'Failed to check order status.' });
  }
});

// GET /api/orders/:id - Get order details
router.get('/:id', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const order = await prisma.order.findFirst({
      where: req.user!.role === 'admin' ? { id } : { id, userId },
      include: {
        service: true,
      },
    });

    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    res.json({ order });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/orders/:id/cancel - User cancellation & auto-refund if still Pending
router.post('/:id/cancel', requireAuth, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const userId = req.user!.id;

    const refunded = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: { id, userId, status: 'Pending' },
      });

      if (!order) {
        throw new Error('Order cannot be cancelled (not in Pending status or already dispatched).');
      }

      // Refund the user
      await tx.user.update({
        where: { id: userId },
        data: { balance: { increment: order.charge } },
      });

      // Update order status
      const updatedOrder = await tx.order.update({
        where: { id },
        data: { status: 'Canceled' },
      });

      return { order: updatedOrder, refundedAmount: order.charge };
    });

    await logSystemAction(req, 'ORDER_CANCEL_REFUND', userId, { orderId: id, amount: refunded.refundedAmount });
    res.json({ message: 'Order cancelled and balance refunded.', ...refunded });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
