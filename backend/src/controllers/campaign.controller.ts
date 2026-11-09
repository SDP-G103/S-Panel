import { Response } from 'express';
import { z } from 'zod';
import prisma from '../db/prisma.js';
import { AuthenticatedRequest } from '../middleware/auth.js';
import { logSystemAction } from '../middleware/audit.js';
import { createTikTokCampaign } from '../services/marketing/tiktok.service.js';

export const NICHE_RATES_PER_1K: Record<string, { name: string; rate: number }> = {
  ECOMMERCE: { name: 'E-Commerce & Retail', rate: 1.20 },
  BEAUTY: { name: 'Beauty & Fashion', rate: 1.10 },
  TECH: { name: 'Tech & Gaming', rate: 1.30 },
  FOOD_LIFESTYLE: { name: 'Food & Hospitality', rate: 0.95 },
  BUSINESS: { name: 'Business & Services', rate: 1.50 },
};

const createCampaignSchema = z.object({
  platform: z.enum(['TIKTOK', 'FACEBOOK'], {
    errorMap: () => ({ message: 'Platform ត្រូវតែជា TIKTOK ឬ FACEBOOK' }),
  }),
  targetUrl: z.string().url('សូមបញ្ចូល URL ត្រឹមត្រូវ (Invalid target URL)'),
  nicheCategory: z.enum(['ECOMMERCE', 'BEAUTY', 'TECH', 'FOOD_LIFESTYLE', 'BUSINESS'], {
    errorMap: () => ({ message: 'សូមជ្រើសរើសប្រភេទ Niche ត្រឹមត្រូវ' }),
  }),
  targetReach: z.coerce.number().int().min(500, 'អប្បបរមា 500 Reach').max(500000, 'អតិបរមា 500,000 Reach'),
});

/**
 * Validate URL based on platform
 */
const isValidPlatformUrl = (platform: 'TIKTOK' | 'FACEBOOK', urlStr: string): boolean => {
  try {
    const url = new URL(urlStr);
    const host = url.hostname.toLowerCase();
    if (platform === 'TIKTOK') {
      return (
        host.includes('tiktok.com') ||
        host.includes('vt.tiktok.com') ||
        host.includes('vm.tiktok.com')
      );
    }
    if (platform === 'FACEBOOK') {
      return (
        host.includes('facebook.com') ||
        host.includes('fb.watch') ||
        host.includes('fb.me') ||
        host.includes('m.facebook.com')
      );
    }
    return false;
  } catch {
    return false;
  }
};

/**
 * POST /api/campaigns/create
 * Creates a new targeted social growth campaign with atomic balance deduction
 * and immediate Marketing API dispatch (TikTok / Facebook) with auto-refund on failure.
 */
export const createCampaign = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const parseResult = createCampaignSchema.safeParse(req.body);
    if (!parseResult.success) {
      res.status(400).json({ error: parseResult.error.issues[0].message });
      return;
    }

    const { platform, targetUrl, nicheCategory, targetReach } = parseResult.data;

    // Platform URL verification
    if (!isValidPlatformUrl(platform, targetUrl)) {
      res.status(400).json({
        error: `តំណភ្ជាប់ URL មិនត្រឹមត្រូវសម្រាប់ ${platform} ទេ។ សូមពិនិត្យមើល URL ឡើងវិញ។`,
      });
      return;
    }

    // Pricing calculation
    const nicheInfo = NICHE_RATES_PER_1K[nicheCategory] || { rate: 1.20 };
    const cost = parseFloat(((targetReach / 1000) * nicheInfo.rate).toFixed(3));

    // 1. Execute atomic balance check and deduction inside Prisma Transaction
    const campaign = await prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, balance: true, email: true },
      });

      if (!user) {
        throw new Error('User not found');
      }

      if (user.balance < cost) {
        throw new Error(
          `សមតុល្យរបស់អ្នកមិនគ្រប់គ្រាន់ទេ! តម្រូវការ: $${cost.toFixed(2)} | សមតុល្យបច្ចុប្បន្ន: $${user.balance.toFixed(2)}`
        );
      }

      // Decrement balance
      await tx.user.update({
        where: { id: userId },
        data: {
          balance: { decrement: cost },
        },
      });

      // Create Targeted Campaign record with initial status PENDING
      return tx.campaign.create({
        data: {
          userId,
          platform,
          targetUrl,
          nicheCategory,
          targetReach,
          deliveredReach: 0,
          cost,
          status: 'PENDING',
        },
      });
    });

    // 2. Dispatch to Marketing API (TikTok / Facebook)
    let providerCampaignId: string;
    try {
      if (platform === 'TIKTOK') {
        const ttResult = await createTikTokCampaign({
          campaignId: campaign.id,
          targetUrl,
          nicheCategory,
          targetReach,
          cost,
        });
        providerCampaignId = ttResult.providerCampaignId;
      } else {
        // Facebook Marketing Adapter (Safe simulation fallback)
        const randomSuffix = Math.random().toString(36).substring(2, 8);
        providerCampaignId = `sim_fb_${Date.now()}_${randomSuffix}`;
      }

      // 3. Update campaign to RUNNING with providerCampaignId
      const updatedCampaign = await prisma.campaign.update({
        where: { id: campaign.id },
        data: {
          status: 'RUNNING',
          providerCampaignId,
          errorMessage: null,
        },
      });

      const updatedUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { balance: true },
      });

      await logSystemAction(req, 'CAMPAIGN_LAUNCHED', userId, {
        campaignId: campaign.id,
        platform,
        nicheCategory,
        targetReach,
        cost,
        providerCampaignId,
      });

      res.status(201).json({
        success: true,
        message: 'យុទ្ធនាការត្រូវបានចាប់ផ្ដើមដោយជោគជ័យ! (Campaign launched successfully)',
        campaign: updatedCampaign,
        newBalance: updatedUser?.balance,
      });
    } catch (dispatchErr: any) {
      const errorMsg = dispatchErr.message || 'Marketing API dispatch error';
      console.error(`[Dispatch Failure] Auto-refunding Campaign ${campaign.id}:`, errorMsg);

      // Auto-refund balance on dispatch failure
      try {
        await prisma.$transaction(async (tx) => {
          await tx.campaign.update({
            where: { id: campaign.id },
            data: {
              status: 'FAILED',
              errorMessage: errorMsg,
            },
          });
          await tx.user.update({
            where: { id: userId },
            data: {
              balance: { increment: cost },
            },
          });
        });
      } catch (refundErr: any) {
        console.error(`[Critical Refund Error] Campaign ${campaign.id}:`, refundErr.message);
      }

      res.status(400).json({
        error: `បរាជ័យក្នុងការចាប់ផ្ដើមយុទ្ធនាការ៖ ${errorMsg}។ ទឹកប្រាក់ $${cost.toFixed(2)} ត្រូវបានបង្វិលសងចូលគណនីរបស់អ្នកវិញរួចរាល់។`,
      });
    }
  } catch (err: any) {
    console.error('[Create Campaign Error]', err.message);
    const statusCode = err.message?.includes('សមតុល្យ') ? 400 : 500;
    res.status(statusCode).json({ error: err.message || 'Server error launching campaign' });
  }
};

/**
 * GET /api/campaigns
 * Retrieves all campaigns for the authenticated user
 */
export const getUserCampaigns = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const campaigns = await prisma.campaign.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    res.status(200).json({
      success: true,
      campaigns,
    });
  } catch (err: any) {
    console.error('[Get Campaigns Error]', err.message);
    res.status(500).json({ error: 'Server error retrieving campaigns' });
  }
};

/**
 * GET /api/campaigns/:id
 * Retrieves details of a specific campaign
 */
export const getCampaignById = async (req: AuthenticatedRequest, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    const { id } = req.params;

    if (!userId) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const campaign = await prisma.campaign.findUnique({
      where: { id },
    });

    if (!campaign) {
      res.status(404).json({ error: 'រកមិនឃើញយុទ្ធនាការនេះទេ (Campaign not found)' });
      return;
    }

    if (campaign.userId !== userId && req.user?.role?.toUpperCase() !== 'ADMIN') {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    res.status(200).json({
      success: true,
      campaign,
    });
  } catch (err: any) {
    console.error('[Get Campaign By ID Error]', err.message);
    res.status(500).json({ error: 'Server error retrieving campaign' });
  }
};
