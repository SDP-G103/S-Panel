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

import { syncActiveOrdersStatus } from '../services/provider.js';

// POST /api/orders/sync-status & POST /api/orders/sync - Universal Real-Time Status Synchronization
const handleOrdersSync = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user!.id;
    const { orderId } = req.body || {};

    const syncResult = await syncActiveOrdersStatus(orderId ? String(orderId) : undefined);

    // Fetch refreshed orders for the requesting user
    const rawOrders = await prisma.order.findMany({
      where: { userId },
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

    res.json({
      success: true,
      message: `Successfully synchronized ${syncResult.updatedCount} orders with Khmer-SMM.`,
      checkedCount: syncResult.checkedCount,
      updatedCount: syncResult.updatedCount,
      refundedCount: syncResult.refundedCount,
      totalRefunded: syncResult.totalRefunded,
      orders,
    });
  } catch (err: any) {
    console.error('[Orders Sync] Error:', err);
    res.status(500).json({ success: false, error: err.message || 'Failed to sync orders with Khmer-SMM.' });
  }
};

router.post('/sync-status', requireAuth, handleOrdersSync);
router.post('/sync', requireAuth, handleOrdersSync);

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

    await syncActiveOrdersStatus(id);

    const updated = await prisma.order.findUnique({
      where: { id },
      include: {
        service: {
          select: { name: true, category: true },
        },
      },
    });

    res.json({
      success: true,
      message: `Order status synchronized: ${updated?.status}`,
      order: {
        ...updated,
        serviceName: updated?.service?.name,
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err.message || 'Failed to sync order.' });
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
