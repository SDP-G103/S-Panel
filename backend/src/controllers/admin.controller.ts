import { Response } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { syncKhmerSmmServices } from '../services/providerSync.js';
import { logSystemAction } from '../middleware/audit.js';

/**
 * Controller to handle automated synchronization of Khmer-SMM services
 * with customizable profit margins.
 * 
 * Endpoint: POST /api/admin/services/sync
 * Body: { profitMargin?: number } (default: 15)
 */
export async function syncServicesHandler(req: AuthenticatedRequest, res: Response): Promise<void> {
  try {
    const rawProfit = req.body?.profitMargin ?? req.body?.profitPercentage;
    const profitMargin = rawProfit !== undefined && rawProfit !== null && !isNaN(Number(rawProfit))
      ? parseFloat(String(rawProfit))
      : 15;

    if (profitMargin < 0 || profitMargin > 1000) {
      res.status(400).json({
        success: false,
        error: 'Profit margin must be a realistic percentage between 0% and 1000%.',
      });
      return;
    }

    const result = await syncKhmerSmmServices(profitMargin);

    if (req.user?.id) {
      await logSystemAction(req, 'ADMIN_SYNC_KHMER_SMM_SERVICES', req.user.id, {
        profitMargin,
        syncedCount: result.count,
        totalFetched: result.totalFetched,
      });
    }

    res.status(200).json({
      success: true,
      message: result.message,
      count: result.count,
      profitPercentage: result.profitPercentage,
      totalFetched: result.totalFetched,
    });
  } catch (err: any) {
    console.error('[Admin Controller] syncServicesHandler error:', err.message);
    res.status(500).json({
      success: false,
      error: err.message || 'Failed to synchronize services from Khmer-SMM provider.',
    });
  }
}

export default {
  syncServicesHandler,
};
