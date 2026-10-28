import { Router, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../db/prisma.js';
import { smmService } from '../services/smmService.js';
import { SERVICES, findService } from '../config/services.js';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_jwt_key_production_grade_min32chars';

/**
 * Helper to resolve user from Bearer Token or userId parameter
 */
async function resolveUser(req: Request) {
  let userId = req.body?.userId;

  // 1. Try Bearer token in Authorization header
  const authHeader = req.headers.authorization;
  if (!userId && authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const decoded: any = jwt.verify(token, JWT_SECRET);
      userId = decoded.userId || decoded.id;
    } catch {
      // Token verification failed, fallback to next checks
    }
  }

  // 2. Try Cookie if present
  if (!userId && req.headers.cookie) {
    const match = req.headers.cookie.match(/token=([^;]+)/);
    if (match) {
      try {
        const decoded: any = jwt.verify(match[1], JWT_SECRET);
        userId = decoded.userId || decoded.id;
      } catch {}
    }
  }

  if (!userId) {
    return null;
  }

  return await prisma.user.findUnique({ where: { id: String(userId) } });
}

/**
 * GET /api/smm/balance
 * Returns provider balance info from SMMSpeed
 */
router.get('/balance', async (_req: Request, res: Response): Promise<void> => {
  try {
    const balanceData = await smmService.getBalance();
    res.status(200).json({
      success: true,
      balance: balanceData.balance,
      currency: balanceData.currency || 'USD',
      data: balanceData,
    });
  } catch (error: any) {
    console.error('[SMM Route] GET /balance error:', error.message);
    const isBadGateway = error.message.includes('Network') || error.message.includes('timeout') || error.message.includes('ECONN');
    res.status(isBadGateway ? 502 : 400).json({
      success: false,
      error: error.message || 'Failed to retrieve SMMSpeed balance.',
    });
  }
});

/**
 * GET /api/smm/services
 * Returns available mapped services list with provider configuration
 */
router.get('/services', async (_req: Request, res: Response): Promise<void> => {
  try {
    res.status(200).json({
      success: true,
      count: SERVICES.length,
      services: SERVICES,
    });
  } catch (error: any) {
    console.error('[SMM Route] GET /services error:', error.message);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to retrieve SMM services.',
    });
  }
});

/**
 * GET /api/smm/services/provider
 * Returns raw services catalog fetched from SMMSpeed
 */
router.get('/services/provider', async (_req: Request, res: Response): Promise<void> => {
  try {
    const services = await smmService.getServices();
    res.status(200).json({
      success: true,
      count: services.length,
      services,
    });
  } catch (error: any) {
    console.error('[SMM Route] GET /services/provider error:', error.message);
    const isBadGateway = error.message.includes('Network') || error.message.includes('timeout') || error.message.includes('ECONN');
    res.status(isBadGateway ? 502 : 400).json({
      success: false,
      error: error.message || 'Failed to retrieve SMMSpeed services.',
    });
  }
});

/**
 * POST /api/smm/order
 * - Receives { serviceId, link, quantity }
 * - Validates service existence and min/max quantity limits
 * - Calculates total cost and verifies user balance
 * - Dispatches request to SMMSpeed: { key, action: "add", service, link, quantity }
 * - On success: Deducts user balance, creates local order with status "Processing"
 * - On failure: Returns provider error gracefully without deducting funds
 */
router.post('/order', async (req: Request, res: Response): Promise<void> => {
  try {
    const { serviceId, link, quantity } = req.body;

    // 1. Validate inputs
    if (!serviceId && serviceId !== 0) {
      res.status(400).json({
        success: false,
        error: 'serviceId is required.',
      });
      return;
    }

    if (!link || typeof link !== 'string' || !link.trim()) {
      res.status(400).json({
        success: false,
        error: 'Target link is required and cannot be empty.',
      });
      return;
    }

    const qty = parseInt(String(quantity), 10);
    if (isNaN(qty) || qty <= 0) {
      res.status(400).json({
        success: false,
        error: 'Quantity must be a positive integer.',
      });
      return;
    }

    // 2. Validate Service exists in configuration or database
    let serviceConfig = findService(serviceId);
    let dbService = await prisma.service.findFirst({
      where: {
        OR: [
          { id: String(serviceId) },
          { providerServiceId: String(serviceId) },
        ],
      },
    });

    if (!serviceConfig && dbService) {
      serviceConfig = {
        id: dbService.id,
        providerServiceId: parseInt(dbService.providerServiceId || '5215', 10),
        name: dbService.name,
        category: dbService.category,
        pricePer1k: dbService.ratePer1k,
        providerRatePer1k: dbService.costPer1k || 0.3882,
        min: dbService.minQuantity,
        max: dbService.maxQuantity,
        description: 'Instant automated delivery',
        refill: false,
      };
    }

    if (!serviceConfig) {
      res.status(400).json({
        success: false,
        error: `Service "${serviceId}" is not configured or unsupported.`,
      });
      return;
    }

    // 3. Validate Quantity Range
    if (qty < serviceConfig.min || qty > serviceConfig.max) {
      res.status(400).json({
        success: false,
        error: `Quantity must be between ${serviceConfig.min.toLocaleString()} and ${serviceConfig.max.toLocaleString()} for ${serviceConfig.name}.`,
      });
      return;
    }

    // 4. Calculate Total Price
    const pricePer1k = serviceConfig.pricePer1k;
    const totalCost = parseFloat(((pricePer1k / 1000) * qty).toFixed(4));
    const providerCost = parseFloat((((serviceConfig.providerRatePer1k || 0.3882) / 1000) * qty).toFixed(4));

    // 5. Authenticate user and verify sufficient balance
    const user = await resolveUser(req);
    if (!user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required. Please log in or provide a valid session token.',
      });
      return;
    }

    if (user.balance < totalCost) {
      res.status(400).json({
        success: false,
        error: `Insufficient balance. Required: $${totalCost.toFixed(4)}, Available: $${user.balance.toFixed(4)}. Please deposit funds.`,
      });
      return;
    }

    // 6. Ensure Service is synced into SQLite DB (satisfying Order foreign key constraint)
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

    // 7. Dispatch Order to SMMSpeed API (POST to https://smmspeed.top/api/v2)
    // Payload: { key, action: "add", service: 5215, link, quantity }
    let providerResult;
    try {
      providerResult = await smmService.addOrder(
        serviceConfig.providerServiceId,
        link.trim(),
        qty
      );
    } catch (providerError: any) {
      // Handle provider error WITHOUT deducting user balance
      console.warn(`[SMM Route] Order rejected by SMMSpeed:`, providerError.message);
      res.status(400).json({
        success: false,
        error: providerError.message || 'SMMSpeed provider rejected the order request.',
      });
      return;
    }

    const providerOrderId = providerResult.order;

    // 8. Atomic Database Transaction: Deduct user balance & Save Order with status "Processing"
    const [updatedUser, order] = await prisma.$transaction([
      prisma.user.update({
        where: { id: user.id },
        data: { balance: { decrement: totalCost } },
      }),
      prisma.order.create({
        data: {
          userId: user.id,
          serviceId: dbService.id,
          link: link.trim(),
          quantity: qty,
          charge: totalCost,
          cost: providerCost,
          providerOrderId: String(providerOrderId),
          status: 'Processing',
        },
      }),
      prisma.systemLog.create({
        data: {
          userId: user.id,
          action: 'SMM_ORDER_DISPATCHED',
          payload: JSON.stringify({
            providerOrderId,
            serviceId: serviceConfig.id,
            providerServiceId: serviceConfig.providerServiceId,
            quantity: qty,
            charge: totalCost,
          }),
        },
      }),
    ]);

    // 9. Return success response
    res.status(200).json({
      success: true,
      orderId: order.id,
      providerOrderId: String(providerOrderId),
      charge: totalCost,
      newBalance: updatedUser.balance,
      order: {
        id: order.id,
        serviceId: dbService.id,
        serviceName: serviceConfig.name,
        link: order.link,
        quantity: order.quantity,
        charge: order.charge,
        status: order.status,
        providerOrderId: order.providerOrderId,
        createdAt: order.createdAt,
      },
    });
  } catch (error: any) {
    console.error('[SMM Route] Order placement critical error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Internal server error while processing order.',
    });
  }
});

/**
 * GET /api/smm/order/:orderId
 * Checks order status from SMMSpeed
 */
router.get('/order/:orderId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { orderId } = req.params;

    if (!orderId || !String(orderId).trim()) {
      res.status(400).json({
        success: false,
        error: 'orderId parameter is required in URL.',
      });
      return;
    }

    const statusData = await smmService.getOrderStatus(orderId.trim());

    res.status(200).json({
      success: true,
      orderId: orderId.trim(),
      ...statusData,
    });
  } catch (error: any) {
    console.error(`[SMM Route] GET /order/${req.params.orderId} error:`, error.message);
    const isBadGateway = error.message.includes('Network') || error.message.includes('timeout') || error.message.includes('ECONN');
    res.status(isBadGateway ? 502 : 400).json({
      success: false,
      error: error.message || `Failed to fetch status for order ${req.params.orderId}.`,
    });
  }
});

/**
 * Alias: GET /api/smm/order-status/:orderId
 * For backward compatibility
 */
router.get('/order-status/:orderId', async (req: Request, res: Response): Promise<void> => {
  try {
    const { orderId } = req.params;
    const statusData = await smmService.getOrderStatus(orderId.trim());
    res.status(200).json({
      success: true,
      orderId: orderId.trim(),
      ...statusData,
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      error: error.message || 'Failed to check order status.',
    });
  }
});

/**
 * GET /api/smm/orders
 * Fetch orders of the logged-in user sorted newest first
 */
router.get('/orders', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await resolveUser(req);
    if (!user) {
      res.status(401).json({ success: false, error: 'Authentication required.' });
      return;
    }

    const rawOrders = await prisma.order.findMany({
      where: { userId: user.id },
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
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/smm/orders/sync
 * Query provider status for pending/in-progress orders, update status and remains in DB
 */
router.post('/orders/sync', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await resolveUser(req);
    if (!user) {
      res.status(401).json({ success: false, error: 'Authentication required.' });
      return;
    }

    const { orderIds } = req.body || {};

    const where: any = {
      userId: user.id,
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
        const statusData = await smmService.syncOrderStatus(order.providerOrderId);
        const newStatus = statusData.status;
        const newRemains = statusData.remains !== undefined ? statusData.remains : order.remains;
        const newStartCount = statusData.startCount !== undefined ? statusData.startCount : order.startCount;

        await prisma.order.update({
          where: { id: order.id },
          data: {
            status: newStatus,
            remains: newRemains,
            startCount: newStartCount,
          },
        });

        updatedCount++;
        syncResults.push({
          id: order.id,
          providerOrderId: order.providerOrderId,
          status: newStatus,
          remains: newRemains,
        });
      } catch (syncErr: any) {
        console.warn(`[SMM Sync] Failed syncing order ${order.id}:`, syncErr.message);
      }
    }

    const refreshedOrders = await prisma.order.findMany({
      where: { userId: user.id },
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
      message: `Synchronized ${updatedCount} order(s) with SMMSpeed.`,
      updatedCount,
      syncResults,
      orders,
    });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;

