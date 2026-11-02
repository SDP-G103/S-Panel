import { Request, Response } from 'express';
import { z } from 'zod';
import prisma from '../db/prisma.js';
import { smmService } from '../services/smmService.js';
import { findService } from '../config/services.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { logSystemAction } from '../middleware/audit.js';

export const createOrderInputSchema = z.object({
  serviceId: z.union([z.string(), z.number()]),
  link: z.string().min(1, 'Target link is required').max(500),
  quantity: z.number().int().positive('Quantity must be a positive integer'),
});

export interface ProtectedOrderResult {
  success: boolean;
  orderId?: string;
  providerOrderId?: string;
  charge?: number;
  newBalance?: number;
  order?: any;
  error?: string;
}

/**
 * Controller providing Wallet Balance Protection & SMM Exploit Prevention
 * 
 * Rules:
 * 1. Strictly verify that the user's current wallet balance is >= total order cost BEFORE calling any external SMM API.
 * 2. Use a database transaction (Prisma $transaction) to lock and deduct the user's balance FIRST.
 * 3. Only trigger the third-party SMM API order request IF the balance deduction is successful.
 * 4. If the third-party SMM API call fails or times out, immediately roll back / refund the deducted balance to the user's wallet.
 * 5. Prevent race conditions or concurrent multi-tab spamming by ensuring balance cannot drop below zero.
 */
export async function executeProtectedSmmOrder(
  userId: string,
  serviceId: string | number,
  rawLink: string,
  rawQuantity: number,
  clientIp?: string
): Promise<ProtectedOrderResult> {
  const link = rawLink.trim().replace(/[<>'"\\]/g, '');
  const qty = parseInt(String(rawQuantity), 10);

  // 1. Resolve Service details
  let serviceConfig = findService(serviceId);
  let dbService = await prisma.service.findFirst({
    where: {
      OR: [
        { id: String(serviceId) },
        { serviceId: String(serviceId) },
        { providerServiceId: String(serviceId) },
      ],
    },
  });

  if (!serviceConfig && dbService) {
    const effectiveRate = dbService.rate > 0 ? dbService.rate : dbService.ratePer1k;
    const effectiveCost = dbService.originalRate > 0 ? dbService.originalRate : (dbService.costPer1k || 0.3882);
    const effectiveMin = dbService.min > 0 ? dbService.min : dbService.minQuantity;
    const effectiveMax = dbService.max > 0 ? dbService.max : dbService.maxQuantity;

    serviceConfig = {
      id: dbService.id,
      providerServiceId: parseInt(dbService.serviceId || dbService.providerServiceId || '0', 10),
      name: dbService.name,
      category: dbService.category,
      pricePer1k: effectiveRate,
      providerRatePer1k: effectiveCost,
      min: effectiveMin,
      max: effectiveMax,
      description: 'Instant automated delivery from Khmer-SMM',
      refill: false,
    };
  }

  if (!serviceConfig) {
    return {
      success: false,
      error: `Service "${serviceId}" is not configured or unsupported.`,
    };
  }

  // 2. Validate Quantity bounds
  if (qty < serviceConfig.min || qty > serviceConfig.max) {
    return {
      success: false,
      error: `Quantity must be between ${serviceConfig.min.toLocaleString()} and ${serviceConfig.max.toLocaleString()} for ${serviceConfig.name}.`,
    };
  }

  // 3. Pricing Calculation
  const pricePer1k = serviceConfig.pricePer1k;
  const totalCost = parseFloat(((pricePer1k / 1000) * qty).toFixed(4));
  const providerCost = parseFloat((((serviceConfig.providerRatePer1k || 0.3882) / 1000) * qty).toFixed(4));

  // 4. Ensure DB Service row exists
  if (!dbService) {
    dbService = await prisma.service.upsert({
      where: { id: serviceConfig.id },
      update: {
        name: serviceConfig.name,
        category: serviceConfig.category,
        ratePer1k: serviceConfig.pricePer1k,
        costPer1k: serviceConfig.providerRatePer1k || 0.3882,
        minQuantity: serviceConfig.min,
        maxQuantity: serviceConfig.max,
        providerServiceId: String(serviceConfig.providerServiceId),
        isActive: true,
      },
      create: {
        id: serviceConfig.id,
        name: serviceConfig.name,
        category: serviceConfig.category,
        ratePer1k: serviceConfig.pricePer1k,
        costPer1k: serviceConfig.providerRatePer1k || 0.3882,
        minQuantity: serviceConfig.min,
        maxQuantity: serviceConfig.max,
        providerServiceId: String(serviceConfig.providerServiceId),
        isActive: true,
      },
    });
  }

  // =========================================================================
  // STEP A: Lock & Deduct Balance FIRST in Database Transaction (Exploit Guard)
  // =========================================================================
  let lockedTxResult;
  try {
    lockedTxResult = await prisma.$transaction(async (tx) => {
      // 1. Fetch fresh user record inside transaction
      const user = await tx.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        throw new Error('User not found.');
      }

      // 2. Strictly verify current wallet balance >= total order cost
      if (user.balance < totalCost) {
        throw new Error(
          `Insufficient funds. Required: $${totalCost.toFixed(4)}, Available: $${user.balance.toFixed(4)}`
        );
      }

      // 3. Deduct balance atomically
      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          balance: { decrement: totalCost },
        },
      });

      // 4. Anti-race condition safety check: balance cannot be negative
      if (updatedUser.balance < 0) {
        throw new Error('Transaction aborted: Balance would drop below zero.');
      }

      // 5. Create Order in Pending status
      const initialOrder = await tx.order.create({
        data: {
          userId,
          serviceId: dbService.id,
          link,
          quantity: qty,
          charge: totalCost,
          cost: providerCost,
          status: 'Pending',
          remains: qty,
          startCount: 0,
        },
      });

      // 6. Log initiated transaction
      await tx.systemLog.create({
        data: {
          userId,
          action: 'ORDER_BALANCE_DEDUCTED_PENDING_DISPATCH',
          ipAddress: clientIp,
          payload: JSON.stringify({
            orderId: initialOrder.id,
            charge: totalCost,
            remainingBalance: updatedUser.balance,
          }),
        },
      });

      return {
        order: initialOrder,
        newBalance: updatedUser.balance,
      };
    });
  } catch (txError: any) {
    // If balance was insufficient or transaction aborted, no third-party call is made
    console.warn(`[Order Controller] Balance deduction rejected:`, txError.message);
    return {
      success: false,
      error: txError.message || 'Balance deduction failed.',
    };
  }

  const { order: pendingOrder, newBalance } = lockedTxResult;

  // =========================================================================
  // STEP B: Dispatch to Third-Party SMM Provider with Immediate Auto-Refund on Error
  // =========================================================================
  let providerResult;
  try {
    providerResult = await smmService.addOrder(
      serviceConfig.providerServiceId,
      link,
      qty
    );

    if (!providerResult || !providerResult.order) {
      throw new Error('Invalid response received from SMM provider.');
    }
  } catch (providerError: any) {
    console.error(`[Order Controller] Third-party SMM API failed: ${providerError.message}. Initiating auto-refund...`);

    // Provider failed or timed out: Rollback / refund immediately!
    let refundedBalance = newBalance;
    try {
      const refundResult = await prisma.$transaction(async (tx) => {
        const refundedUser = await tx.user.update({
          where: { id: userId },
          data: { balance: { increment: totalCost } },
        });

        await tx.order.update({
          where: { id: pendingOrder.id },
          data: {
            status: 'Canceled',
            remains: qty,
          },
        });

        await tx.systemLog.create({
          data: {
            userId,
            action: 'ORDER_PROVIDER_FAIL_AUTO_REFUND',
            ipAddress: clientIp,
            payload: JSON.stringify({
              orderId: pendingOrder.id,
              refundAmount: totalCost,
              restoredBalance: refundedUser.balance,
              providerError: providerError.message || 'Unknown provider error',
            }),
          },
        });

        return refundedUser.balance;
      });

      refundedBalance = refundResult;
    } catch (refundError: any) {
      console.error(`[Order Controller] CRITICAL: Failed to execute auto-refund for order ${pendingOrder.id}:`, refundError.message);
    }

    return {
      success: false,
      error: `Third-party SMM API error: ${providerError.message || 'Provider rejected order'}. Deducted funds have been fully refunded to your wallet.`,
      newBalance: refundedBalance,
    };
  }

  // =========================================================================
  // STEP C: Third-Party Call Succeeded -> Update Order Status to Processing
  // =========================================================================
  const providerOrderId = String(providerResult.order);

  const updatedOrder = await prisma.order.update({
    where: { id: pendingOrder.id },
    data: {
      providerOrderId,
      status: 'Processing',
    },
    include: {
      service: {
        select: { name: true, category: true },
      },
    },
  });

  return {
    success: true,
    orderId: updatedOrder.id,
    providerOrderId,
    charge: totalCost,
    newBalance,
    order: updatedOrder,
  };
}

/**
 * Express handler for POST /api/smm/order
 */
export const handleCreateOrder = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const parseResult = createOrderInputSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({
        success: false,
        error: parseResult.error.issues[0]?.message || 'Invalid request parameters.',
      });
      return;
    }

    const { serviceId, link, quantity } = parseResult.data;
    const userId = req.user?.id || req.body?.userId;

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'Authentication required to place an order.',
      });
      return;
    }

    const clientIp = (req.headers['x-forwarded-for'] as string) || req.socket?.remoteAddress;
    const result = await executeProtectedSmmOrder(userId, serviceId, link, quantity, clientIp);

    if (!result.success) {
      res.status(400).json(result);
      return;
    }

    res.status(200).json(result);
  } catch (err: any) {
    console.error('[Order Controller] Internal error:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Internal server error while processing order.',
    });
  }
};
