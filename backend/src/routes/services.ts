import { Router, Request, Response } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import prisma from '../db/prisma.js';
import { requireAuth, requireAdmin, AuthenticatedRequest, verifyMutationOrigin } from '../middleware/auth.js';
import { SmmClient } from '../utils/smmClient.js';
import { logSystemAction } from '../middleware/audit.js';
import { syncServicesHandler } from '../controllers/admin.controller.js';
import { SERVICES, findService } from '../config/services.js';

const router = Router();

/**
 * Rate Limiter for public catalog endpoint to prevent automated bot scraping & DoS
 * Allows maximum 60 requests per minute per IP.
 */
export const servicesScrapeLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many catalog requests. Please slow down and try again in 1 minute.',
  },
});

/**
 * Strict query schema to prevent SQL/NoSQL injection and unexpected query payloads
 */
const getServicesQuerySchema = z.object({
  category: z.string().max(100).regex(/^[a-zA-Z0-9\s\-_()&|.+]*$/, 'Invalid category characters').optional(),
  search: z.string().max(100).regex(/^[a-zA-Z0-9\s\-_()&|.+*#~]*$/, 'Invalid search characters').optional(),
  limit: z.coerce.number().int().min(1).max(3000).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

// GET /api/services - Public/Client list of services with rate limiting and strict query validation
router.get('/', servicesScrapeLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const queryValidation = getServicesQuerySchema.safeParse(req.query);
    if (!queryValidation.success) {
      res.status(400).json({
        error: 'Invalid query parameters: ' + queryValidation.error.issues.map((i) => i.message).join(', '),
      });
      return;
    }

    const { category, search, limit, offset } = queryValidation.data;

    const whereClause: any = { isActive: true, serviceId: { not: null } };
    if (category && category !== 'All') {
      whereClause.category = category;
    }
    if (search) {
      whereClause.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { category: { contains: search, mode: 'insensitive' } },
        { serviceId: { contains: search } },
        { providerServiceId: { contains: search } },
      ];
    }

    const rawServices = await prisma.service.findMany({
      where: whereClause,
      orderBy: [{ category: 'asc' }, { rate: 'asc' }],
      take: limit,
      skip: offset,
      select: {
        id: true,
        serviceId: true,
        category: true,
        name: true,
        rate: true,
        originalRate: true,
        min: true,
        max: true,
        type: true,
        ratePer1k: true,
        costPer1k: true,
        minQuantity: true,
        maxQuantity: true,
        providerServiceId: true,
        isActive: true,
      },
    });

    // Enrich each service with config metadata (badge, description, warningNotice)
    const services = rawServices.map((svc) => {
      const config = findService(svc.id) || findService(svc.providerServiceId) || findService(svc.serviceId);
      const effectiveRate = svc.rate > 0 ? svc.rate : svc.ratePer1k;
      const effectiveCost = svc.originalRate > 0 ? svc.originalRate : (svc.costPer1k || 0);
      const effectiveMin = svc.min > 0 ? svc.min : svc.minQuantity;
      const effectiveMax = svc.max > 0 ? svc.max : svc.maxQuantity;

      return {
        ...svc,
        rate: effectiveRate,
        ratePer1k: effectiveRate,
        originalRate: effectiveCost,
        costPer1k: effectiveCost,
        min: effectiveMin,
        minQuantity: effectiveMin,
        max: effectiveMax,
        maxQuantity: effectiveMax,
        description: config?.description || '',
        badge: config?.badge || '',
        warningNotice: config?.warningNotice || '',
        refill: config?.refill ?? true,
      };
    });

    // Group services by category
    const categories: Record<string, typeof services> = {};
    for (const service of services) {
      if (!categories[service.category]) {
        categories[service.category] = [];
      }
      categories[service.category].push(service);
    }

    res.json({ services, categories });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/services/admin - Full service list for admin (including cost and provider info)
router.get('/admin', requireAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const services = await prisma.service.findMany({
      include: {
        provider: {
          select: { id: true, name: true, apiUrl: true, status: true },
        },
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });

    res.json({ services });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

const serviceSchema = z.object({
  category: z.string().min(1),
  name: z.string().min(1),
  providerId: z.string().optional().nullable(),
  providerServiceId: z.string().optional().nullable(),
  ratePer1k: z.number().positive(),
  costPer1k: z.number().min(0).default(0),
  minQuantity: z.number().int().positive(),
  maxQuantity: z.number().int().positive(),
  isActive: z.boolean().default(true),
});

// POST /api/services/admin - Create service
router.post('/admin', verifyMutationOrigin, requireAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const data = serviceSchema.parse(req.body);
    const service = await prisma.service.create({ data });
    await logSystemAction(req, 'SERVICE_CREATE', req.user!.id, { serviceId: service.id, name: service.name });
    res.status(201).json({ message: 'Service created successfully', service });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// PUT /api/services/admin/:id - Update service
router.put('/admin/:id', verifyMutationOrigin, requireAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const data = serviceSchema.partial().parse(req.body);
    const service = await prisma.service.update({
      where: { id },
      data,
    });
    await logSystemAction(req, 'SERVICE_UPDATE', req.user!.id, { serviceId: id });
    res.json({ message: 'Service updated', service });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/services/admin/:id - Delete service
router.delete('/admin/:id', verifyMutationOrigin, requireAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    await prisma.service.delete({ where: { id } });
    await logSystemAction(req, 'SERVICE_DELETE', req.user!.id, { serviceId: id });
    res.json({ message: 'Service removed' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/services/sync - Sync services from Khmer-SMM provider with profit margin
router.post('/sync', verifyMutationOrigin, requireAuth, requireAdmin, syncServicesHandler);

// POST /api/services/sync/:providerId - Sync services from Provider API
router.post('/sync/:providerId', verifyMutationOrigin, requireAuth, requireAdmin, async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const { providerId } = req.params;
    const provider = await prisma.provider.findUnique({ where: { id: providerId } });
    if (!provider) {
      res.status(404).json({ error: 'Provider not found' });
      return;
    }

    const client = new SmmClient(provider.apiUrl, provider.apiKey);
    const remoteServices = await client.getServices();

    if (!Array.isArray(remoteServices) || remoteServices.length === 0) {
      res.status(400).json({ error: 'No services returned by provider or API error' });
      return;
    }

    let syncedCount = 0;
    // Default profit margin 30% markup over cost
    const markupMultiplier = 1.3;

    for (const remote of remoteServices) {
      const cost = parseFloat(remote.rate) || 0.1;
      const sellingRate = parseFloat((cost * markupMultiplier).toFixed(4));
      const minQty = parseInt(remote.min, 10) || 100;
      const maxQty = parseInt(remote.max, 10) || 10000;

      // Upsert service
      const existing = await prisma.service.findFirst({
        where: {
          providerId: provider.id,
          providerServiceId: String(remote.service),
        },
      });

      if (existing) {
        await prisma.service.update({
          where: { id: existing.id },
          data: {
            name: remote.name,
            category: remote.category || 'General',
            costPer1k: cost,
            minQuantity: minQty,
            maxQuantity: maxQty,
          },
        });
      } else {
        await prisma.service.create({
          data: {
            name: remote.name,
            category: remote.category || 'General',
            providerId: provider.id,
            providerServiceId: String(remote.service),
            costPer1k: cost,
            ratePer1k: sellingRate,
            minQuantity: minQty,
            maxQuantity: maxQty,
            isActive: true,
          },
        });
      }
      syncedCount++;
    }

    await logSystemAction(req, 'PROVIDER_SYNC_SERVICES', req.user!.id, { providerId, count: syncedCount });
    res.json({ message: `Successfully synced ${syncedCount} services from provider`, count: syncedCount });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
