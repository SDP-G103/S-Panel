import { Response } from 'express';
import { z } from 'zod';
import prisma from '../db/prisma.js';
import { khmerSmmProvider, KhmerSmmAddResponse } from '../services/provider.js';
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
}

/**
 * Universal Order Placement Controller
 *
 * 1. Strict distinction between:
 *    - dbService.id: Internal database UUID
 *    - dbService.serviceId: Khmer-SMM original numeric service ID
 * 2. Recalculates totalCharge = (dbService.rate * quantity) / 1000 strictly on the server.
 * 3. Enforces min/max quantity bounds and URL format.
 * 4. Deducts balance inside atomic Prisma transaction.
 * 5. Dispatches to Khmer-SMM with URLSearchParams (key, action: 'add', service: String(dbService.serviceId), link, quantity).
 * 6. Detailed platform console logging.
 * 7. On provider error, rolls back balance immediately with increment: totalCharge and returns HTTP 400.
 */
export async function executeProtectedOrder(
  userId: string,
  rawServiceId: string | number,
  rawLink: string,
  rawQuantity: number,
  clientIp?: string
): Promise<ProtectedOrderResult> {
  const inputServiceId = String(rawServiceId).trim();
  const link = String(rawLink || '').trim();
  const quantity = parseInt(String(rawQuantity), 10);

  // 1. Strict Server-Side Validation: Link format
  if (!link || (!link.startsWith('http://') && !link.startsWith('https://'))) {
    return {
      success: false,
      error: 'Invalid link URL. Target link must begin with http:// or https://',
    };
  }

  // 2. Strict Server-Side Validation: Quantity
  if (isNaN(quantity) || quantity <= 0) {
    return {
      success: false,
      error: 'Quantity must be a positive integer.',
    };
  }

  // 3. Resolve Service strictly from database
  let dbService = await prisma.service.findFirst({
    where: {
      OR: [
        { id: inputServiceId },
        { serviceId: inputServiceId },
        { providerServiceId: inputServiceId },
      ],
    },
    include: { provider: true },
  });

  // Fallback to static config if not yet in database
  const serviceConfig = findService(inputServiceId);

  if (!dbService && !serviceConfig) {
    return {
      success: false,
      error: `Service "${inputServiceId}" not found or unsupported.`,
    };
  }

  // Ensure active status
  const isActive = dbService ? dbService.isActive : true;
  if (!isActive) {
    return {
      success: false,
      error: 'This service is currently unavailable or inactive.',
    };
  }

  // Determine selling rate and provider cost strictly on server
  const ratePer1k = dbService
    ? (dbService.rate > 0 ? dbService.rate : dbService.ratePer1k)
    : serviceConfig!.pricePer1k;
  const costPer1k = dbService
    ? (dbService.originalRate > 0 ? dbService.originalRate : (dbService.costPer1k || 0.3882))
    : (serviceConfig!.providerRatePer1k || 0.3882);

  // Determine Min/Max bounds strictly from DB
  const minQty = dbService
    ? (dbService.min > 0 ? dbService.min : (dbService.minQuantity || 10))
    : serviceConfig!.min;
  const maxQty = dbService
    ? (dbService.max > 0 ? dbService.max : (dbService.maxQuantity || 10000))
    : serviceConfig!.max;

  if (quantity < minQty || quantity > maxQty) {
    return {
      success: false,
      error: `Quantity must be between ${minQty.toLocaleString()} and ${maxQty.toLocaleString()}.`,
    };
  }

  // Recalculate totalCharge strictly on the backend: (dbService.rate * quantity) / 1000
  const totalCharge = parseFloat(((ratePer1k * quantity) / 1000).toFixed(4));
  const totalCost = parseFloat(((costPer1k * quantity) / 1000).toFixed(4));

  // Ensure DB service record exists with internal UUID
  if (!dbService && serviceConfig) {
    dbService = await prisma.service.upsert({
      where: { id: serviceConfig.id },
      update: {
        name: serviceConfig.name,
        category: serviceConfig.category,
        rate: serviceConfig.pricePer1k,
        ratePer1k: serviceConfig.pricePer1k,
        originalRate: serviceConfig.providerRatePer1k || 0.3882,
        costPer1k: serviceConfig.providerRatePer1k || 0.3882,
        min: serviceConfig.min,
        minQuantity: serviceConfig.min,
        max: serviceConfig.max,
        maxQuantity: serviceConfig.max,
        serviceId: String(serviceConfig.providerServiceId),
        providerServiceId: String(serviceConfig.providerServiceId),
        isActive: true,
      },
      create: {
        id: serviceConfig.id,
        name: serviceConfig.name,
        category: serviceConfig.category,
        rate: serviceConfig.pricePer1k,
        ratePer1k: serviceConfig.pricePer1k,
        originalRate: serviceConfig.providerRatePer1k || 0.3882,
        costPer1k: serviceConfig.providerRatePer1k || 0.3882,
        min: serviceConfig.min,
        minQuantity: serviceConfig.min,
        max: serviceConfig.max,
        maxQuantity: serviceConfig.max,
        serviceId: String(serviceConfig.providerServiceId),
        providerServiceId: String(serviceConfig.providerServiceId),
        isActive: true,
      },
      include: { provider: true },
    });
  }

  // Resolve Khmer-SMM original numeric service ID: MUST send String(dbService.serviceId), NEVER dbService.id
  const numericProviderServiceId =
    dbService!.serviceId ||
    dbService!.providerServiceId ||
    (serviceConfig ? String(serviceConfig.providerServiceId) : null);

  if (!numericProviderServiceId) {
    return {
      success: false,
      error: 'Service configuration error: Missing Khmer-SMM provider service ID.',
    };
  }

  // =========================================================================
  // ATOMIC PRISMA TRANSACTION: Check balance & Deduct balance immediately
  // =========================================================================
  let txResult: { order: any; remainingBalance: number };
  try {
    txResult = await prisma.$transaction(async (tx) => {
      // Step 1: Fetch user's latest balance from database
      const user = await tx.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        throw new Error('User not found.');
      }

      // Step 2: Validate user.balance >= totalCharge
      if (user.balance < totalCharge) {
        throw new Error(
          `Insufficient balance. Required: $${totalCharge.toFixed(4)}, Available: $${user.balance.toFixed(4)}`
        );
      }

      // Step 3: DEDUCT balance immediately using atomic decrement
      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: {
          balance: { decrement: totalCharge },
        },
      });

      // Safety check: balance cannot drop below zero
      if (updatedUser.balance < 0) {
        throw new Error('Transaction aborted: Balance would drop below zero.');
      }

      // Step 4: Record order in database (status: PENDING)
      const createdOrder = await tx.order.create({
        data: {
          userId,
          serviceId: dbService!.id, // Internal database UUID relation
          link,
          quantity,
          charge: totalCharge,
          cost: totalCost,
          remains: quantity,
          status: 'PENDING',
        },
        include: {
          service: {
            select: { name: true, category: true },
          },
        },
      });

      // Audit log
      await tx.systemLog.create({
        data: {
          userId,
          action: 'ORDER_BALANCE_DEDUCTED',
          ipAddress: clientIp,
          payload: JSON.stringify({
            orderId: createdOrder.id,
            serviceId: numericProviderServiceId,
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
    console.warn(`[Order Controller] Balance deduction rejected for user ${userId}:`, txError.message);
    return {
      success: false,
      error: txError.message || 'Insufficient balance',
    };
  }

  const { order, remainingBalance } = txResult;

  // =========================================================================
  // STEP 5: Universal Dispatch to Khmer-SMM API v2
  // =========================================================================
  let providerResponseData: KhmerSmmAddResponse | null = null;

  try {
    // Send numeric serviceId (e.g. "16937"), NEVER internal UUID
    const response = await khmerSmmProvider.addOrder(numericProviderServiceId, link, quantity);
    providerResponseData = response.data;

    // Detailed console logging for all platforms
    console.log(
      `[Universal Dispatch] Service: ${numericProviderServiceId} (${dbService!.name}) | Link: ${link} | Qty: ${quantity} | Provider Response:`,
      response.data
    );
  } catch (httpError: any) {
    const rawError = httpError.response?.data?.error || httpError.response?.data || httpError.message;
    const errorMsg = typeof rawError === 'string' ? rawError : JSON.stringify(rawError);
    providerResponseData = { error: errorMsg };
    console.error(`[Khmer-SMM Error on Add HTTP]:`, errorMsg);
  }

  // Handle Khmer-SMM response safely
  // Case A: Response contains error
  if (!providerResponseData || providerResponseData.error || !providerResponseData.order) {
    const errorMsg = providerResponseData?.error || 'No order ID returned by Khmer-SMM provider.';
    console.error('[Khmer-SMM Error on Add]:', errorMsg);

    // Rollback: Immediately refund user balance and mark order Canceled inside transaction
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { balance: { increment: totalCharge } },
      });

      await tx.order.update({
        where: { id: order.id },
        data: {
          status: 'Canceled',
          remains: quantity,
        },
      });

      await tx.systemLog.create({
        data: {
          userId,
          action: 'ORDER_DISPATCH_FAILED_AUTO_REFUND',
          ipAddress: clientIp,
          payload: JSON.stringify({
            orderId: order.id,
            serviceId: numericProviderServiceId,
            refundedAmount: totalCharge,
            providerError: errorMsg,
          }),
        },
      });
    });

    return {
      success: false,
      error: `Provider error: ${errorMsg}`,
    };
  }

  // Case B: Response contains { order: <numeric_id> }
  const providerOrderId = String(providerResponseData.order).trim();

  await prisma.order.update({
    where: { id: order.id },
    data: {
      providerOrderId,
      status: 'PROCESSING',
    },
  });

  return {
    success: true,
    orderId: order.id,
    providerOrderId,
    charge: totalCharge,
    remainingBalance,
    newBalance: remainingBalance,
    order: {
      ...order,
      providerOrderId,
      status: 'PROCESSING',
    },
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
      message: 'Order placed successfully and dispatched to Khmer-SMM.',
      order: result.order,
      orderId: result.orderId,
      providerOrderId: result.providerOrderId,
      charge: result.charge,
      remainingBalance: result.remainingBalance,
      newBalance: result.remainingBalance,
    });
  } catch (error: any) {
    console.error('[Order Controller] createOrder unexpected error:', error);
    res.status(500).json({ error: error.message || 'Internal server error while placing order.' });
  }
}

// Backward-compatibility alias
export const executeProtectedSmmOrder = executeProtectedOrder;
export default { executeProtectedOrder, executeProtectedSmmOrder, createOrder };
