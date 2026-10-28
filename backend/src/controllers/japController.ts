import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../db/prisma.js';
import { japService } from '../services/japService.js';
import { AuthenticatedRequest } from '../middleware/auth.js';

const placeOrderSchema = z.object({
  userId: z.string().optional(),
  serviceId: z.union([z.string(), z.number()]),
  link: z.string().min(1, 'Target link is required'),
  quantity: z.number().int().positive('Quantity must be a positive integer'),
  price: z.number().min(0, 'Price must be a non-negative number'),
});

/**
 * POST /api/smm/order
 * Place a new SMM order through JustAnotherPanel with balance check & atomic DB update
 */
export const handlePlaceSmmOrder = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const parseResult = placeOrderSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.issues[0]?.message || 'Invalid request body',
        details: parseResult.error.issues,
      });
      return;
    }

    const { serviceId, link, quantity, price } = parseResult.data;
    // User ID can come from body or authenticated session
    const targetUserId = parseResult.data.userId || req.user?.id;

    if (!targetUserId) {
      res.status(400).json({
        success: false,
        error: 'Missing userId parameter in request body or authentication header.',
      });
      return;
    }

    // 1. Check if user exists
    const user = await prisma.user.findUnique({
      where: { id: targetUserId },
    });

    if (!user) {
      res.status(404).json({
        success: false,
        error: `User not found with ID: ${targetUserId}`,
      });
      return;
    }

    // 2. Check user balance
    const orderCost = parseFloat(Number(price).toFixed(4));
    if (user.balance < orderCost) {
      res.status(400).json({
        success: false,
        error: `Insufficient balance. Required: $${orderCost.toFixed(4)}, Available: $${user.balance.toFixed(4)}`,
        currentBalance: user.balance,
        requiredAmount: orderCost,
      });
      return;
    }

    // 3. Resolve Service in database to respect foreign key constraint
    let localService = await prisma.service.findFirst({
      where: {
        OR: [
          { id: String(serviceId) },
          { providerServiceId: String(serviceId) },
        ],
      },
    });

    const japServiceId = localService?.providerServiceId || serviceId;

    if (!localService) {
      localService = await prisma.service.create({
        data: {
          category: 'JustAnotherPanel',
          name: `JAP Service #${serviceId}`,
          providerServiceId: String(serviceId),
          ratePer1k: orderCost > 0 ? parseFloat(((orderCost / Number(quantity)) * 1000).toFixed(4)) : 1.0,
          costPer1k: orderCost > 0 ? parseFloat(((orderCost / Number(quantity)) * 1000).toFixed(4)) : 0.8,
          minQuantity: 1,
          maxQuantity: 1000000,
          isActive: true,
        },
      });
    }

    // 4. STEP A: Atomic DB Transaction - Deduct balance and create pending order FIRST
    let lockedTxResult;
    try {
      lockedTxResult = await prisma.$transaction(async (tx) => {
        const txUser = await tx.user.findUnique({ where: { id: user.id } });
        if (!txUser) {
          throw new Error('User not found.');
        }

        if (txUser.balance < orderCost) {
          throw new Error(`Insufficient balance. Required: $${orderCost.toFixed(4)}, Available: $${txUser.balance.toFixed(4)}`);
        }

        const updatedUser = await tx.user.update({
          where: { id: user.id },
          data: {
            balance: { decrement: orderCost },
          },
        });

        if (updatedUser.balance < 0) {
          throw new Error('Atomic transaction rolled back: Balance would drop below zero.');
        }

        const newOrder = await tx.order.create({
          data: {
            userId: user.id,
            serviceId: localService.id,
            link: String(link).trim(),
            quantity: Number(quantity),
            charge: orderCost,
            cost: localService.costPer1k > 0 ? parseFloat(((localService.costPer1k / 1000) * Number(quantity)).toFixed(4)) : orderCost,
            status: 'Pending',
            remains: Number(quantity),
            startCount: 0,
          },
        });

        await tx.systemLog.create({
          data: {
            userId: user.id,
            action: 'JAP_ORDER_PENDING_DISPATCH',
            payload: JSON.stringify({
              orderId: newOrder.id,
              charge: orderCost,
              newBalance: updatedUser.balance,
            }),
          },
        });

        return { newOrder, updatedUser };
      });
    } catch (txErr: any) {
      res.status(400).json({
        success: false,
        error: txErr.message || 'Balance deduction failed.',
      });
      return;
    }

    const { newOrder: pendingOrder, updatedUser } = lockedTxResult;

    // 5. STEP B: Place order to JAP via Service Layer (With Auto-Refund on Failure)
    let japOrderId: string | number;
    try {
      japOrderId = await japService.placeOrder(japServiceId, link, quantity);
    } catch (japErr: any) {
      console.error('[JAP Controller] JAP API order dispatch failed. Rolling back/refunding balance...', japErr.message);

      // Rollback: Immediately refund balance
      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: { balance: { increment: orderCost } },
        });

        await tx.order.update({
          where: { id: pendingOrder.id },
          data: {
            status: 'Canceled',
            remains: Number(quantity),
          },
        });

        await tx.systemLog.create({
          data: {
            userId: user.id,
            action: 'JAP_ORDER_FAILED_AUTO_REFUND',
            payload: JSON.stringify({
              orderId: pendingOrder.id,
              refundAmount: orderCost,
              reason: japErr.message || 'JAP dispatch failed',
            }),
          },
        });
      });

      res.status(502).json({
        success: false,
        error: `JustAnotherPanel provider error: ${japErr.message || 'Failed to place order'}. Deducted funds have been refunded to your wallet.`,
      });
      return;
    }

    // 6. STEP C: JAP order succeeded -> Update order with providerOrderId
    const finalizedOrder = await prisma.order.update({
      where: { id: pendingOrder.id },
      data: {
        providerOrderId: String(japOrderId),
        status: 'In_Progress',
      },
    });

    res.status(201).json({
      success: true,
      message: 'Order successfully placed with JustAnotherPanel.',
      order: {
        id: finalizedOrder.id,
        userId: finalizedOrder.userId,
        serviceId: finalizedOrder.serviceId,
        link: finalizedOrder.link,
        quantity: finalizedOrder.quantity,
        charge: finalizedOrder.charge,
        status: finalizedOrder.status,
        providerOrderId: finalizedOrder.providerOrderId,
        createdAt: finalizedOrder.createdAt,
      },
      newBalance: updatedUser.balance,
    });
  } catch (error: any) {
    console.error('[JAP Controller] handlePlaceSmmOrder error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Internal server error while placing order.',
    });
  }
};

/**
 * GET /api/smm/services
 * Fetch all available services from JustAnotherPanel
 */
export const handleGetSmmServices = async (_req: Request, res: Response): Promise<void> => {
  try {
    const services = await japService.getServices();
    res.status(200).json({
      success: true,
      count: services.length,
      services,
    });
  } catch (error: any) {
    console.error('[JAP Controller] handleGetSmmServices error:', error.message);
    res.status(502).json({
      success: false,
      error: error.message || 'Failed to fetch services from JustAnotherPanel.',
    });
  }
};

/**
 * GET /api/smm/order-status/:orderId
 * Check live order status from JustAnotherPanel
 */
export const handleGetSmmOrderStatus = async (req: Request, res: Response): Promise<void> => {
  try {
    const { orderId } = req.params;

    if (!orderId) {
      res.status(400).json({ success: false, error: 'Missing orderId parameter.' });
      return;
    }

    // Check if orderId matches local Order ID or providerOrderId in DB
    const localOrder = await prisma.order.findFirst({
      where: {
        OR: [
          { id: orderId },
          { providerOrderId: orderId },
        ],
      },
    });

    const targetProviderOrderId = localOrder?.providerOrderId || orderId;

    const statusData = await japService.checkOrderStatus(targetProviderOrderId);

    // If local order exists, update DB status dynamically
    if (localOrder && statusData.status) {
      const normalizedStatus = mapJapStatus(statusData.status);
      const remains = statusData.remains !== undefined ? parseInt(String(statusData.remains), 10) : localOrder.remains;
      const startCount = statusData.start_count !== undefined ? parseInt(String(statusData.start_count), 10) : localOrder.startCount;

      await prisma.order.update({
        where: { id: localOrder.id },
        data: {
          status: normalizedStatus,
          remains: isNaN(remains) ? localOrder.remains : remains,
          startCount: isNaN(startCount) ? localOrder.startCount : startCount,
        },
      });
    }

    res.status(200).json({
      success: true,
      orderId: targetProviderOrderId,
      localOrderId: localOrder?.id || null,
      ...statusData,
    });
  } catch (error: any) {
    console.error('[JAP Controller] handleGetSmmOrderStatus error:', error.message);
    res.status(502).json({
      success: false,
      error: error.message || 'Failed to fetch order status from JustAnotherPanel.',
    });
  }
};

/**
 * GET /api/smm/balance
 * Check current JAP account balance
 */
export const handleGetSmmBalance = async (_req: Request, res: Response): Promise<void> => {
  try {
    const balanceData = await japService.checkBalance();
    res.status(200).json({
      success: true,
      ...balanceData,
    });
  } catch (error: any) {
    console.error('[JAP Controller] handleGetSmmBalance error:', error.message);
    res.status(502).json({
      success: false,
      error: error.message || 'Failed to fetch balance from JustAnotherPanel.',
    });
  }
};

/**
 * Helper to normalize JAP status to S-Panel database status
 */
export function mapJapStatus(japStatus: string): string {
  const s = String(japStatus).toLowerCase().trim();
  if (s === 'completed') return 'Completed';
  if (s === 'in progress' || s === 'in_progress' || s === 'processing') return 'In_Progress';
  if (s === 'canceled' || s === 'cancelled' || s === 'refunded') return 'Canceled';
  if (s === 'partial') return 'Partial';
  if (s === 'pending') return 'Pending';
  return japStatus;
}
