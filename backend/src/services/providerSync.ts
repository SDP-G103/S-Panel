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
  profitPercentage: number;
  totalFetched: number;
  message: string;
}

/**
 * Synchronize all live services from Khmer-SMM provider into our database with customizable profit markup.
 * 
 * Formula:
 * ourRate = Number((Number(item.rate) * (1 + profitPercentage / 100)).toFixed(4));
 * 
 * @param profitPercentage Markup percentage to apply (default: 15%)
 */
export async function syncKhmerSmmServices(profitPercentage: number = 15): Promise<SyncResult> {
  const apiUrl = (process.env.PROVIDER_API_URL || 'https://khmer-smm.com/api/v2').trim();
  const apiKey = (process.env.PROVIDER_API_KEY || '6c7f62cd3c7f82a5d97916ad72fb6eb0').trim();

  if (!apiKey) {
    throw new Error('PROVIDER_API_KEY is not configured in backend environment.');
  }

  const validProfitPercentage = typeof profitPercentage === 'number' && !isNaN(profitPercentage) && profitPercentage >= 0
    ? profitPercentage
    : 15;

  console.log(`[ProviderSync] Fetching services catalog from Khmer-SMM (${apiUrl})...`);

  // Request services list from provider
  const response = await axios.post<KhmerSmmRawService[] | { error: string }>(
    apiUrl,
    {
      key: apiKey,
      action: 'services',
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'User-Agent': 'S-Panel/2.0 (Khmer-SMM Sync Engine)',
      },
      timeout: 30000,
    }
  );

  if (response.data && typeof response.data === 'object' && !Array.isArray(response.data) && (response.data as any).error) {
    throw new Error(`Khmer-SMM returned an error: ${(response.data as any).error}`);
  }

  const rawServices: KhmerSmmRawService[] = Array.isArray(response.data) ? response.data : [];

  if (rawServices.length === 0) {
    throw new Error('No services received from Khmer-SMM provider API.');
  }

  console.log(`[ProviderSync] Received ${rawServices.length} services. Upserting into Neon Database with ${validProfitPercentage}% markup...`);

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

  let syncedCount = 0;
  const CHUNK_SIZE = 25;

  for (let i = 0; i < rawServices.length; i += CHUNK_SIZE) {
    const chunk = rawServices.slice(i, i + CHUNK_SIZE);

    await Promise.all(
      chunk.map(async (item) => {
        if (!item.service && item.service !== 0) return;

        const serviceId = String(item.service).trim();
        const originalRate = parseFloat(String(item.rate || '0')) || 0;
        const ourRate = Number((originalRate * (1 + validProfitPercentage / 100)).toFixed(4));
        const min = parseInt(String(item.min || '10'), 10) || 10;
        const max = parseInt(String(item.max || '10000'), 10) || 10000;
        const name = String(item.name || `Service #${serviceId}`).trim();
        const category = String(item.category || 'General').trim();
        const type = String(item.type || 'Default').trim();

        await prisma.service.upsert({
          where: { serviceId },
          update: {
            name,
            category,
            originalRate,
            rate: ourRate,
            min,
            max,
            type,
            isActive: true,
            // Sync legacy compatibility fields
            ratePer1k: ourRate,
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
            rate: ourRate,
            min,
            max,
            type,
            isActive: true,
            ratePer1k: ourRate,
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

  console.log(`[ProviderSync] Successfully synced ${syncedCount} of ${rawServices.length} services with ${validProfitPercentage}% profit margin.`);

  return {
    success: true,
    count: syncedCount,
    profitPercentage: validProfitPercentage,
    totalFetched: rawServices.length,
    message: `Successfully synchronized ${syncedCount} services from Khmer-SMM with a ${validProfitPercentage}% profit markup.`,
  };
}

export default syncKhmerSmmServices;
