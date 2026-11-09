import { Router, Response } from 'express';
import { z } from 'zod';
import prisma from '../db/prisma.js';
import { requireAuth, requireAdmin, AuthenticatedRequest, verifyMutationOrigin } from '../middleware/auth.js';
import { logSystemAction } from '../middleware/audit.js';
import { runStatusSyncJob } from '../workers/dispatcher.js';
import { runCampaignSync } from '../workers/campaignSync.worker.js';
import {
  approveDepositPayment,
  rejectDepositPayment,
  getPendingDeposits,
} from '../controllers/paymentController.js';
import { syncServicesHandler } from '../controllers/admin.controller.js';

const router = Router();

// Protect all admin routes
router.use(requireAuth);
router.use(requireAdmin);

// GET /api/admin/stats - Real-time Executive & Profit Tracking Dashboard
router.get('/stats', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const totalUsers = await prisma.user.count();
    const totalOrders = await prisma.order.count();
    
    // Status breakdown
    const pendingOrders = await prisma.order.count({ where: { status: 'Pending' } });
    const inProgressOrders = await prisma.order.count({ where: { status: 'In_Progress' } });
    const completedOrders = await prisma.order.count({ where: { status: 'Completed' } });
    const canceledOrders = await prisma.order.count({ where: { status: 'Canceled' } });
    const partialOrders = await prisma.order.count({ where: { status: 'Partial' } });

    // Campaign metrics (S-Panel v0.3 Targeted Growth Engine)
    const totalCampaigns = await prisma.campaign.count();
    const runningCampaigns = await prisma.campaign.count({ where: { status: 'RUNNING' } });
    const completedCampaigns = await prisma.campaign.count({ where: { status: 'COMPLETED' } });
    const pendingCampaigns = await prisma.campaign.count({ where: { status: 'PENDING' } });
    const failedCampaigns = await prisma.campaign.count({ where: { status: 'FAILED' } });

    const campaignFinancials = await prisma.campaign.aggregate({
      where: {
        status: { in: ['RUNNING', 'COMPLETED'] },
      },
      _sum: {
        cost: true,
        deliveredReach: true,
        targetReach: true,
      },
    });

    const campaignRevenue = campaignFinancials._sum.cost || 0;
    const totalDeliveredReach = campaignFinancials._sum.deliveredReach || 0;

    // Aggregated financial calculations in database
    const orderFinancials = await prisma.order.aggregate({
      where: {
        status: { in: ['Completed', 'In_Progress', 'Partial'] },
      },
      _sum: {
        charge: true,
        cost: true,
      },
    });

    const grossRevenue = (orderFinancials._sum.charge || 0) + campaignRevenue;
    const totalProviderCost = orderFinancials._sum.cost || 0;
    const netProfit = grossRevenue - totalProviderCost;

    // Aggregated Total Deposits directly in database
    const depositFinancials = await prisma.transaction.aggregate({
      where: { status: 'success' },
      _sum: {
        amount: true,
      },
    });
    const totalDeposits = depositFinancials._sum.amount || 0;

    res.json({
      overview: {
        totalUsers,
        totalOrders,
        totalCampaigns,
        campaignRevenue: parseFloat(campaignRevenue.toFixed(2)),
        totalDeliveredReach,
        grossRevenue: parseFloat(grossRevenue.toFixed(4)),
        totalProviderCost: parseFloat(totalProviderCost.toFixed(4)),
        netProfit: parseFloat(netProfit.toFixed(4)),
        totalDeposits: parseFloat(totalDeposits.toFixed(2)),
      },
      campaignStats: {
        total: totalCampaigns,
        running: runningCampaigns,
        completed: completedCampaigns,
        pending: pendingCampaigns,
        failed: failedCampaigns,
        deliveredReach: totalDeliveredReach,
      },
      orderStats: {
        pending: pendingOrders,
        inProgress: inProgressOrders,
        completed: completedOrders,
        partial: partialOrders,
        canceled: canceledOrders,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/users - List users
router.get('/users', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        balance: true,
        role: true,
        apiKey: true,
        createdAt: true,
        _count: {
          select: { orders: true, transactions: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    res.json({ users });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

const adjustBalanceSchema = z.object({
  amount: z.number(), // positive to add, negative to deduct
  reason: z.string().min(3),
});

// POST /api/admin/users/:id/balance - Manual balance adjustment with audit logging & atomic transaction
router.post('/users/:id/balance', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { amount, reason } = adjustBalanceSchema.parse(req.body);

    const { user, updatedUser } = await prisma.$transaction(async (tx) => {
      const u = await tx.user.findUnique({ where: { id } });
      if (!u) {
        throw new Error('User not found');
      }

      if (u.balance + amount < 0) {
        throw new Error('Cannot deduct more than user current balance.');
      }

      const updated = await tx.user.update({
        where: { id },
        data: {
          balance: { increment: amount },
        },
        select: { id: true, email: true, balance: true },
      });

      return { user: u, updatedUser: updated };
    });

    await logSystemAction(req, 'ADMIN_BALANCE_ADJUSTMENT', req.user!.id, {
      targetUserId: id,
      targetEmail: user.email,
      adjustedAmount: amount,
      previousBalance: user.balance,
      newBalance: updatedUser.balance,
      reason,
    });

    res.json({
      message: `Balance adjusted by $${amount.toFixed(4)}. New balance: $${updatedUser.balance.toFixed(4)}`,
      user: updatedUser,
    });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Providers Management
// GET /api/admin/providers
router.get('/providers', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const providers = await prisma.provider.findMany({
      include: {
        _count: { select: { services: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ providers });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

const providerSchema = z.object({
  name: z.string().min(1),
  apiUrl: z.string().url(),
  apiKey: z.string().min(1),
  status: z.enum(['active', 'inactive']).default('active'),
});

// POST /api/admin/providers
router.post('/providers', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const data = providerSchema.parse(req.body);
    const provider = await prisma.provider.create({ data });
    await logSystemAction(req, 'PROVIDER_CREATE', req.user!.id, { providerId: provider.id, name: provider.name });
    res.status(201).json({ message: 'Provider created successfully', provider });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// PUT /api/admin/providers/:id
router.put('/providers/:id', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const data = providerSchema.partial().parse(req.body);
    const provider = await prisma.provider.update({
      where: { id },
      data,
    });
    await logSystemAction(req, 'PROVIDER_UPDATE', req.user!.id, { providerId: id });
    res.json({ message: 'Provider updated', provider });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/admin/providers/:id
router.delete('/providers/:id', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    await prisma.provider.delete({ where: { id } });
    await logSystemAction(req, 'PROVIDER_DELETE', req.user!.id, { providerId: id });
    res.json({ message: 'Provider deleted' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/logs - View System Audit Trail
router.get('/logs', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const logs = await prisma.systemLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: { select: { email: true, role: true } },
      },
    });

    res.json({ logs });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/services/sync - Synchronize services from Khmer-SMM provider with profit margin
router.post('/services/sync', verifyMutationOrigin, syncServicesHandler);

// POST /api/admin/sync-orders - Trigger manual status sync & refund check
router.post('/sync-orders', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const result = await runStatusSyncJob();
    await logSystemAction(req, 'ADMIN_TRIGGER_STATUS_SYNC', req.user!.id, result);
    res.json({ message: 'Order status sync completed', ...result });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/orders - List all recent orders for admin overview
router.get('/orders', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const orders = await prisma.order.findMany({
      take: 100,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, email: true } },
        service: { select: { id: true, name: true, category: true } },
      },
    });
    res.json({ orders });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/campaigns - List all targeted campaigns for S-Panel v0.3
router.get('/campaigns', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const campaigns = await prisma.campaign.findMany({
      take: 150,
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, email: true, role: true } },
      },
    });
    res.json({ campaigns });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/sync-campaigns - Trigger real-time progress sync with Marketing APIs
router.post('/sync-campaigns', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const result = await runCampaignSync();
    if (req.user?.id) {
      await logSystemAction(req, 'ADMIN_TRIGGER_CAMPAIGN_SYNC', req.user.id, result);
    }
    res.json({ message: 'Campaign progress sync completed', ...result });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/admin/users/:id/role - Update user role
router.patch('/users/:id/role', async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { role } = req.body;
    if (!role || !['user', 'admin', 'USER', 'ADMIN'].includes(role)) {
      res.status(400).json({ error: 'Invalid role provided' });
      return;
    }
    const normalizedRole = role.toLowerCase();
    const updated = await prisma.user.update({
      where: { id },
      data: { role: normalizedRole },
      select: { id: true, email: true, role: true, balance: true },
    });
    await logSystemAction(req, 'ADMIN_UPDATE_ROLE', req.user!.id, { targetUserId: id, role: normalizedRole });
    res.json({ message: 'User role updated', user: updated });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Payments & Deposit Slip Review Management
router.get('/deposits', getPendingDeposits);
router.get('/deposits/pending', getPendingDeposits);
router.post('/deposits/:id/approve', approveDepositPayment);
router.post('/deposits/approve', approveDepositPayment);
router.post('/deposits/:id/reject', rejectDepositPayment);
router.post('/deposits/reject', rejectDepositPayment);

// Aliases for backward compatibility
router.get('/payments/pending', getPendingDeposits);
router.post('/payments/approve', approveDepositPayment);
router.post('/payments/reject', rejectDepositPayment);

export default router;
