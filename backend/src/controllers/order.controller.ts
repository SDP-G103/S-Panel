import { Response } from 'express';
import { z } from 'zod';
import prisma from '../db/prisma.js';
import { smmService } from '../services/smmService.js';
import { findService } from '../config/services.js';
import { AuthenticatedRequest } from '../middleware/auth.js';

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
  remainingBalance?: number;
  newBalance?: number;
  order?: any;
  error?: string;
  details?: string;
}

/**
 * Controller providing Wallet Balance Protection & SMM Order Execution
 *
 * Rules:
 * 1. Strictly recalculate totalCharge on the server based on the database rate, NEVER trusting client prices.
 * 2. Wrap balance check, balance deduction, and order creation in an atomic Prisma transaction ($transaction).
 * 3. Step 1: Fetch user's latest balance from DB (tx.user.findUnique).
 * 4. Step 2: Validate that user.balance >= totalCharge. If insufficient, immediately abort with HTTP 400.
 * 5. Step 3: Deduct the balance immediately using atomic decrement (tx.user.update { decrement: totalCharge }).
 * 6. Step 4: Record the order in the database (tx.order.create).
 * 7. Step 5: Dispatch the order to Khmer-SMM provider API. If fatal error occurs, safely mark order as FAILED or refund.
 */
export async function executeProtectedOrder(
  userId: string,
  rawServiceId: string | number,
  rawLink: string,
  rawQuantity: number,
  clientIp?: string
): Promise<ProtectedOrderResult> {
  const serviceId = String(rawServiceId).trim();
  const link = String(rawLink).trim().replace(/[<>'"\\]/g, '').slice(0, 500);
  const qty = parseInt(String(rawQuantity), 10);

  if (!link || (!link.startsWith('http://') && !link.startsWith('https://'))) {
    return {
      success: false,
      error: 'Target link must be a valid URL starting with http:// or https://',
    };
  }

  if (isNaN(qty) || qty <= 0) {
    return {
      success: false,
      error: 'Quantity must be a positive integer',
    };
  }

  // 1. Resolve Service strictly from Database or Centralized Configuration
  let dbService = await prisma.service.findFirst({
    where: {
      OR: [
        { id: serviceId },
        { serviceId: serviceId },
        { providerServiceId: serviceId },
      ],
    },
    include: { provider: true },
  });

  let serviceConfig = findService(serviceId);

  if (!dbService && !serviceConfig) {
    return {
      success: false,
      error: `Service "${serviceId}" is not configured or unsupported.`,
    };
  }

  // Determine active status
  const isActive = dbService ? dbService.isActive : true;
  if (!isActive) {
    return {
      success: false,
      error: 'Service is currently unavailable or inactive.',
    };
  }

  // Determine min and max bounds
  const minQty = dbService
    ? (dbService.min > 0 ? dbService.min : dbService.minQuantity)
    : serviceConfig!.min;
  const maxQty = dbService
    ? (dbService.max > 0 ? dbService.max : dbService.maxQuantity)
    : serviceConfig!.max;

  if (qty < minQty || qty > maxQty) {
    return {
      success: false,
      error: `Quantity must be between ${minQty.toLocaleString()} and ${maxQty.toLocaleString()}.`,
    };
  }

  // 2. Strict Server-Side Rate Recalculation (NEVER trust client price)
  const ratePer1k = dbService
    ? (dbService.rate > 0 ? dbService.rate : dbService.ratePer1k)
    : serviceConfig!.pricePer1k;
  const costPer1k = dbService
    ? (dbService.originalRate > 0 ? dbService.originalRate : (dbService.costPer1k || 0.3882))
    : (serviceConfig!.providerRatePer1k || 0.3882);

  const totalCharge = parseFloat(((ratePer1k / 1000) * qty).toFixed(4));
  const totalCost = parseFloat(((costPer1k / 1000) * qty).toFixed(4));

  // Ensure DB service record exists with UUID id if using config-only fallback
  if (!dbService && serviceConfig) {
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
      include: { provider: true },
    });
  }

  // =========================================================================
  // ATOMIC PRISMA TRANSACTION: Steps 1 - 4
  // =========================================================================
  let txResult: { order: any; remainingBalance: number };
  try {
    txResult = await prisma.$transaction(async (tx) => {
      // Step 1: Fetch user's latest balance directly from the database
      const user = await tx.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        throw new Error('User not found.');
      }

      // Step 2: Validate that user.balance >= totalCharge
      if (user.balance < totalCharge) {
        throw new Error(
          `Insufficient balance. Required: $${totalCharge.toFixed(4)}, Available: $${user.balance.toFixed(4)}`
        );
      }

      // Step 3: DEDUCT the balance immediately using atomic decrement
      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          balance: { decrement: totalCharge },
        },
      });

      // Anti-race condition safety guard: balance cannot drop below zero
      if (updatedUser.balance < 0) {
        throw new Error('Transaction aborted: Balance would drop below zero.');
      }

      // Step 4: Record the order in the database in Pending status
      const createdOrder = await tx.order.create({
        data: {
          userId,
          serviceId: dbService!.id,
          link,
          quantity: qty,
          charge: totalCharge,
          cost: totalCost,
          remains: qty,
          status: 'Pending',
        },
        include: {
          service: {
            select: { name: true, category: true },
          },
        },
      });

      // Record system audit log inside the transaction
      await tx.systemLog.create({
        data: {
          userId,
          action: 'ORDER_BALANCE_DEDUCTED',
          ipAddress: clientIp,
          payload: JSON.stringify({
            orderId: createdOrder.id,
            charge: totalCharge,
            remainingBalance: updatedUser.balance,
          }),
        },
      });

      return {
        order: createdOrder,
        remainingBalance: updatedUser.balance,
      };
    });
  } catch (txError: any) {
    console.warn(`[Order Controller] Order placement rejected for user ${userId}:`, txError.message);
    return {
      success: false,
      error: txError.message || 'Insufficient balance',
    };
  }

  const { order, remainingBalance } = txResult;

  // =========================================================================
  // STEP 5: Dispatch the order to Khmer-SMM provider API
  // =========================================================================
  const providerServiceId =
    dbService!.serviceId ||
    dbService!.providerServiceId ||
    (serviceConfig ? String(serviceConfig.providerServiceId) : null);

  let providerOrderId: string | undefined = undefined;

  if (providerServiceId) {
    try {
      console.log(`[Order Controller] Dispatching order #${order.id} to Khmer-SMM (service: ${providerServiceId}, qty: ${qty})...`);
      const providerRes = await smmService.addOrder(providerServiceId, link, qty);

      if (providerRes && providerRes.order) {
        providerOrderId = String(providerRes.order);
        await prisma.order.update({
          where: { id: order.id },
          data: {
            status: 'In_Progress',
            providerOrderId,
          },
        });
        console.log(`[Order Controller] Khmer-SMM successfully accepted order #${order.id} as #${providerOrderId}`);
      } else {
        throw new Error('Khmer-SMM returned invalid response: missing order ID.');
      }
    } catch (providerError: any) {
      console.error(
        `[Order Controller] Khmer-SMM provider API dispatch failed for order #${order.id}:`,
        providerError.message
      );

      // Provider failed with fatal error: safely mark order as Failed in DB
      await prisma.order.update({
        where: { id: order.id },
        data: {
          status: 'Failed',
        },
      });

      await prisma.systemLog.create({
        data: {
          userId,
          action: 'ORDER_DISPATCH_FAILED',
          ipAddress: clientIp,
          payload: JSON.stringify({
            orderId: order.id,
            charge: totalCharge,
            error: providerError.message,
          }),
        },
      });
    }
  }

  return {
    success: true,
    orderId: order.id,
    providerOrderId,
    charge: totalCharge,
    remainingBalance,
    newBalance: remainingBalance,
    order,
  };
}

/**
 * Express Route Handler for POST /api/orders
 */
export async function createOrder(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const parseResult = createOrderInputSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues[0].message });
      return;
    }

    const { serviceId, link, quantity } = parseResult.data;
    const userId = req.user?.id || (req as any).userId;

    if (!userId) {
      res.status(401).json({ error: 'Authentication required. Please log in.' });
      return;
    }

    const clientIp = (req.headers['x-forwarded-for'] as string) || req.socket?.remoteAddress;
    const result = await executeProtectedOrder(userId, serviceId, link, quantity, clientIp);

    if (!result.success) {
      res.status(400).json({ error: result.error || 'Failed to place order.' });
      return;
    }

    res.status(201).json({
      success: true,
      message: 'Order placed successfully.',
      order: result.order,
      orderId: result.orderId,
      providerOrderId: result.providerOrderId,
      charge: result.charge,
      remainingBalance: result.remainingBalance,
      newBalance: result.remainingBalance,
    });
  } catch (error: any) {
    console.error('[Order Controller] Uncaught error in createOrder:', error);
    res.status(500).json({ error: error.message || 'Internal server error while placing order.' });
  }
}

// Backward-compatibility alias
export const executeProtectedSmmOrder = executeProtectedOrder;
export default { executeProtectedOrder, executeProtectedSmmOrder, createOrder };
