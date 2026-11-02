import axios from 'axios';
import prisma from '../db/prisma.js';

export interface KhmerSmmRawService {
  service: number | string;
  name: string;
  type?: string;
  category: string;
  rate: string | number;
  min: number | string;
  max: number | string;
  refill?: boolean;
  cancel?: boolean;
  [key: string]: any;
}

export interface SyncResult {
  success: boolean;
  count: number;
  deactivatedCount: number;
  profitPercentage: number;
  totalFetched: number;
  message: string;
}

/**
 * Synchronize all live services directly from Khmer-SMM provider into our database.
 * 
 * Exact specification:
 * - serviceId: String(item.service)
 * - name: String(item.name)
 * - category: String(item.category)
 * - originalRate: parseFloat(String(item.rate))
 * - rate: parseFloat((parseFloat(String(item.rate)) * 1.15).toFixed(4))
 * - min: parseInt(String(item.min), 10)
 * - max: parseInt(String(item.max), 10)
 * - isActive: true
 * 
 * Obsolete services:
 * - Before inserting/updating, deactivates and purges all old services not in Khmer-SMM catalog.
 */
export async function syncKhmerSmmServices(profitPercentage: number = 15): Promise<SyncResult> {
  const apiUrl = (process.env.PROVIDER_API_URL || 'https://khmer-smm.com/api/v2').trim().replace(/^"|"$/g, '');
  const apiKey = (process.env.PROVIDER_API_KEY || '6c7f62cd3c7f82a5d97916ad72fb6eb0').trim().replace(/^"|"$/g, '');

  if (!apiKey) {
    throw new Error('PROVIDER_API_KEY is not configured in backend environment.');
  }

  const validProfitPercentage =
    typeof profitPercentage === 'number' && !isNaN(profitPercentage) && profitPercentage >= 0
      ? profitPercentage
      : 15;

  console.log(`[ProviderSync] Fetching live services directly from Khmer-SMM (${apiUrl})...`);

  // Build standard URLSearchParams payload
  const params = new URLSearchParams();
  params.append('key', apiKey);
  params.append('action', 'services');

  let rawServices: KhmerSmmRawService[] = [];

  try {
    const response = await axios.post<KhmerSmmRawService[] | { error: string }>(
      apiUrl,
      params.toString(),
      {
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
          'User-Agent': 'S-Panel/2.0 (Khmer-SMM Direct API Sync)',
        },
        timeout: 45000,
      }
    );

    if (
      response.data &&
      typeof response.data === 'object' &&
      !Array.isArray(response.data) &&
      (response.data as any).error
    ) {
      throw new Error(`Khmer-SMM returned an error: ${(response.data as any).error}`);
    }

    rawServices = Array.isArray(response.data) ? response.data : [];
  } catch (postErr: any) {
    console.warn('[ProviderSync] POST /services failed, attempting GET request fallback:', postErr.message);
    const getRes = await axios.get<KhmerSmmRawService[] | { error: string }>(
      `${apiUrl}?key=${encodeURIComponent(apiKey)}&action=services`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'S-Panel/2.0 (Khmer-SMM Direct API Sync)',
        },
        timeout: 45000,
      }
    );

    if (
      getRes.data &&
      typeof getRes.data === 'object' &&
      !Array.isArray(getRes.data) &&
      (getRes.data as any).error
    ) {
      throw new Error(`Khmer-SMM returned an error: ${(getRes.data as any).error}`);
    }

    rawServices = Array.isArray(getRes.data) ? getRes.data : [];
  }

  if (rawServices.length === 0) {
    throw new Error('No services received from Khmer-SMM provider API.');
  }

  console.log(`[ProviderSync] Successfully fetched ${rawServices.length} live services from Khmer-SMM.`);

  // 1. Collect all valid numeric live service IDs
  const liveServiceIds = new Set<string>();
  for (const item of rawServices) {
    if (item.service !== undefined && item.service !== null && String(item.service).trim().length > 0) {
      liveServiceIds.add(String(item.service).trim());
    }
  }

  // 2. PURGE OBSOLETE SERVICES IN DATABASE BEFORE INSERTING / UPDATING:
  // Deactivate any legacy/obsolete services not present in live Khmer-SMM catalog (e.g. #105, #101, fb-followers-fast)
  const obsoleteDeactivated = await prisma.service.updateMany({
    where: {
      OR: [
        { serviceId: null },
        { serviceId: { notIn: Array.from(liveServiceIds) } },
      ],
      isActive: true,
    },
    data: {
      isActive: false,
    },
  });

  // Delete obsolete services without orders
  await prisma.service.deleteMany({
    where: {
      OR: [
        { serviceId: null },
        { serviceId: { notIn: Array.from(liveServiceIds) } },
      ],
      orders: { none: {} },
    },
  });

  console.log(
    `[ProviderSync] Pre-sync purge complete: ${obsoleteDeactivated.count} obsolete services deactivated.`
  );

  // Find or link primary provider in database if available
  const provider = await prisma.provider.findFirst({
    where: {
      OR: [
        { apiUrl: { contains: 'khmer-smm' } },
        { name: { contains: 'Khmer-SMM' } },
      ],
    },
  });
  const providerId = provider?.id || null;

  // 3. Upsert live services in batches
  let syncedCount = 0;
  const CHUNK_SIZE = 50;

  for (let i = 0; i < rawServices.length; i += CHUNK_SIZE) {
    const chunk = rawServices.slice(i, i + CHUNK_SIZE);

    await Promise.all(
      chunk.map(async (item) => {
        if (!item.service && item.service !== 0) return;

        const serviceId = String(item.service).trim();
        const name = String(item.name || `Service #${serviceId}`).trim();
        const category = String(item.category || 'General').trim();
        const originalRate = parseFloat(String(item.rate)) || 0;
        const rate = parseFloat((originalRate * (1 + validProfitPercentage / 100)).toFixed(4)) || 0;
        const min = parseInt(String(item.min), 10) || 10;
        const max = parseInt(String(item.max), 10) || 10000;
        const type = String(item.type || 'Default').trim();

        await prisma.service.upsert({
          where: { serviceId },
          update: {
            name,
            category,
            originalRate,
            rate,
            min,
            max,
            type,
            isActive: true,
            // Schema legacy compatibility fields
            ratePer1k: rate,
            costPer1k: originalRate,
            minQuantity: min,
            maxQuantity: max,
            providerServiceId: serviceId,
            ...(providerId ? { providerId } : {}),
          },
          create: {
            serviceId,
            name,
            category,
            originalRate,
            rate,
            min,
            max,
            type,
            isActive: true,
            ratePer1k: rate,
            costPer1k: originalRate,
            minQuantity: min,
            maxQuantity: max,
            providerServiceId: serviceId,
            ...(providerId ? { providerId } : {}),
          },
        });

        syncedCount++;
      })
    );
  }

  console.log(
    `[ProviderSync] Live sync complete: ${syncedCount} active services synced from Khmer-SMM | ${obsoleteDeactivated.count} obsolete services deactivated.`
  );

  return {
    success: true,
    count: syncedCount,
    deactivatedCount: obsoleteDeactivated.count,
    profitPercentage: validProfitPercentage,
    totalFetched: rawServices.length,
    message: `Successfully synchronized ${syncedCount} live services from Khmer-SMM (${obsoleteDeactivated.count} obsolete services deactivated).`,
  };
}

export default syncKhmerSmmServices;
