import axios from 'axios';
import prisma from '../db/prisma.js';

export interface KhmerSmmAddResponse {
  order?: number | string;
  error?: string;
  [key: string]: any;
}

export interface KhmerSmmStatusResponse {
  charge?: string | number;
  start_count?: string | number;
  status?: string;
  remains?: string | number;
  currency?: string;
  error?: string;
  [key: string]: any;
}

export interface SyncStatusResult {
  checkedCount: number;
  updatedCount: number;
  refundedCount: number;
  totalRefunded: number;
  results: Array<{
    orderId: string;
    providerOrderId: string;
    oldStatus: string;
    newStatus: string;
    refunded?: number;
    remains?: number;
    error?: string;
  }>;
}

export class KhmerSmmProvider {
  private defaultApiUrl = 'https://khmer-smm.com/api/v2';
  private defaultApiKey = '6c7f62cd3c7f82a5d97916ad72fb6eb0';

  getApiUrl(): string {
    return (process.env.PROVIDER_API_URL || this.defaultApiUrl).trim().replace(/^"|"$/g, '');
  }

  getApiKey(): string {
    return (process.env.PROVIDER_API_KEY || this.defaultApiKey).trim().replace(/^"|"$/g, '');
  }

  /**
   * Action: 'add'
   * Builds request body using URLSearchParams (application/x-www-form-urlencoded)
   * MUST send service: String(numericServiceId), NEVER internal UUID
   */
  async addOrder(
    numericServiceId: string | number,
    link: string,
    quantity: number
  ): Promise<{ data: KhmerSmmAddResponse }> {
    const url = this.getApiUrl();
    const key = this.getApiKey();

    if (!key) {
      throw new Error('PROVIDER_API_KEY is not configured in backend environment.');
    }

    const trimmedLink = String(link).trim();
    const serviceStr = String(numericServiceId).trim();
    const qtyStr = String(Math.floor(quantity));

    const params = new URLSearchParams();
    params.append('key', key);
    params.append('action', 'add');
    params.append('service', serviceStr);
    params.append('link', trimmedLink);
    params.append('quantity', qtyStr);

    const response = await axios.post<KhmerSmmAddResponse>(url, params.toString(), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
        'User-Agent': 'S-Panel/2.0 (Khmer-SMM Direct API)',
      },
      timeout: 25000,
    });

    return response;
  }

  /**
   * Action: 'status' (Single Order)
   */
  async getOrderStatus(providerOrderId: string | number): Promise<{ data: KhmerSmmStatusResponse }> {
    const url = this.getApiUrl();
    const key = this.getApiKey();

    const params = new URLSearchParams();
    params.append('key', key);
    params.append('action', 'status');
    params.append('order', String(providerOrderId).trim());

    const response = await axios.post<KhmerSmmStatusResponse>(url, params.toString(), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
      },
      timeout: 15000,
    });

    return response;
  }

  /**
   * Action: 'status' (Batch Orders)
   */
  async getMultipleOrderStatus(
    providerOrderIds: (string | number)[]
  ): Promise<{ data: Record<string, KhmerSmmStatusResponse> }> {
    const url = this.getApiUrl();
    const key = this.getApiKey();

    const idsStr = providerOrderIds.map((id) => String(id).trim()).join(',');
    const params = new URLSearchParams();
    params.append('key', key);
    params.append('action', 'status');
    params.append('orders', idsStr);

    const response = await axios.post<Record<string, KhmerSmmStatusResponse>>(url, params.toString(), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Accept': 'application/json',
      },
      timeout: 25000,
    });

    return response;
  }
}

export const khmerSmmProvider = new KhmerSmmProvider();

/**
 * Normalizes upstream Khmer-SMM status to standard system status
 */
export function mapProviderStatus(
  rawStatus?: string
): 'Completed' | 'In progress' | 'Partial' | 'Canceled' | 'Pending' {
  const s = String(rawStatus || '').toLowerCase().trim();
  if (s === 'completed') return 'Completed';
  if (s === 'in progress' || s === 'in_progress' || s === 'processing') return 'In progress';
  if (s === 'partial') return 'Partial';
  if (s === 'canceled' || s === 'cancelled' || s === 'refunded' || s === 'failed') return 'Canceled';
  return 'Pending';
}

/**
 * Universal automated order status synchronization engine.
 *
 * 1. Queries all orders in DB with status PENDING, PROCESSING, or In progress with providerOrderId.
 * 2. Checks status against Khmer-SMM API.
 * 3. Updates DB statuses: Completed, In progress, Partial, Canceled.
 * 4. Automatically calculates and refunds wallet balances for Canceled and Partial orders inside Prisma transactions.
 */
export async function syncActiveOrdersStatus(orderIdFilter?: string): Promise<SyncStatusResult> {
  const whereClause: any = {
    providerOrderId: { not: null },
  };

  if (orderIdFilter) {
    whereClause.id = orderIdFilter;
  } else {
    // Look for pending or processing orders
    whereClause.status = {
      in: [
        'PENDING',
        'Pending',
        'pending',
        'PROCESSING',
        'Processing',
        'processing',
        'In progress',
        'In_Progress',
        'in_progress',
        'inprogress',
      ],
    };
  }

  const activeOrders = await prisma.order.findMany({
    where: whereClause,
    include: {
      user: true,
      service: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 100, // Process up to 100 orders per cycle
  });

  const summary: SyncStatusResult = {
    checkedCount: activeOrders.length,
    updatedCount: 0,
    refundedCount: 0,
    totalRefunded: 0,
    results: [],
  };

  if (activeOrders.length === 0) {
    return summary;
  }

  console.log(`[Status Sync] Checking live status for ${activeOrders.length} active order(s) via Khmer-SMM...`);

  // Try batch status query first
  const providerIds = activeOrders.map((o) => o.providerOrderId!).filter(Boolean);
  let batchStatusMap: Record<string, KhmerSmmStatusResponse> = {};

  try {
    const batchRes = await khmerSmmProvider.getMultipleOrderStatus(providerIds);
    if (batchRes.data && typeof batchRes.data === 'object' && !Array.isArray(batchRes.data)) {
      batchStatusMap = batchRes.data;
    }
  } catch (batchErr: any) {
    console.warn('[Status Sync] Batch query failed, falling back to individual checks:', batchErr.message);
  }

  for (const order of activeOrders) {
    const provId = order.providerOrderId!;
    let statusData: KhmerSmmStatusResponse | undefined = batchStatusMap[provId];

    if (!statusData || (statusData as any).error) {
      try {
        const singleRes = await khmerSmmProvider.getOrderStatus(provId);
        statusData = singleRes.data;
      } catch (singleErr: any) {
        summary.results.push({
          orderId: order.id,
          providerOrderId: provId,
          oldStatus: order.status,
          newStatus: order.status,
          error: singleErr.message,
        });
        continue;
      }
    }

    if (!statusData || statusData.error) {
      console.warn(`[Status Sync] Provider returned error for order #${order.id} (#${provId}):`, statusData?.error);
      continue;
    }

    const rawStatus = String(statusData.status || '').trim();
    const newStatus = mapProviderStatus(rawStatus);
    const remains = statusData.remains !== undefined ? parseInt(String(statusData.remains), 10) : order.remains;
    const startCount = statusData.start_count !== undefined ? parseInt(String(statusData.start_count), 10) : order.startCount;

    // Check if status changed or remains changed
    const statusChanged = newStatus !== order.status;
    const remainsChanged = !isNaN(remains) && remains !== order.remains;

    if (!statusChanged && !remainsChanged) {
      continue;
    }

    let refundAmount = 0;

    // Handle Canceled / Partial automatic refunds inside atomic transaction
    if (newStatus === 'Canceled' && order.status !== 'Canceled') {
      // Full refund if canceled by provider
      refundAmount = order.charge;

      await prisma.$transaction(async (tx) => {
        if (refundAmount > 0) {
          await tx.user.update({
            where: { id: order.userId },
            data: { balance: { increment: refundAmount } },
          });
        }

        await tx.order.update({
          where: { id: order.id },
          data: {
            status: 'Canceled',
            remains: order.quantity,
          },
        });

        await tx.systemLog.create({
          data: {
            userId: order.userId,
            action: 'KHMER_SMM_ORDER_AUTO_REFUND_CANCELED',
            payload: JSON.stringify({
              orderId: order.id,
              providerOrderId: provId,
              refundAmount,
              rawStatus,
            }),
          },
        });
      });

      summary.refundedCount++;
      summary.totalRefunded += refundAmount;
      summary.updatedCount++;
      console.log(`[Status Sync] Order #${order.id} (Provider #${provId}) CANCELED -> Refunded $${refundAmount.toFixed(4)} to user.`);
    } else if (newStatus === 'Partial' && order.status !== 'Partial') {
      // Proportional refund for partial delivery
      const unfulfilledQty = Math.max(0, !isNaN(remains) ? remains : 0);
      if (unfulfilledQty > 0 && order.quantity > 0) {
        const unitRate = order.charge / order.quantity;
        refundAmount = parseFloat((unitRate * unfulfilledQty).toFixed(4));
      }

      await prisma.$transaction(async (tx) => {
        if (refundAmount > 0) {
          await tx.user.update({
            where: { id: order.userId },
            data: { balance: { increment: refundAmount } },
          });
        }

        await tx.order.update({
          where: { id: order.id },
          data: {
            status: 'Partial',
            remains: unfulfilledQty,
            startCount: isNaN(startCount) ? order.startCount : startCount,
          },
        });

        await tx.systemLog.create({
          data: {
            userId: order.userId,
            action: 'KHMER_SMM_ORDER_PARTIAL_REFUND',
            payload: JSON.stringify({
              orderId: order.id,
              providerOrderId: provId,
              refundAmount,
              remains: unfulfilledQty,
              totalQuantity: order.quantity,
              rawStatus,
            }),
          },
        });
      });

      if (refundAmount > 0) {
        summary.refundedCount++;
        summary.totalRefunded += refundAmount;
      }
      summary.updatedCount++;
      console.log(`[Status Sync] Order #${order.id} (Provider #${provId}) PARTIAL (${unfulfilledQty}/${order.quantity}) -> Refunded $${refundAmount.toFixed(4)}.`);
    } else {
      // Standard status transition (Completed, In progress, etc.)
      await prisma.order.update({
        where: { id: order.id },
        data: {
          status: newStatus,
          remains: isNaN(remains) ? order.remains : remains,
          startCount: isNaN(startCount) ? order.startCount : startCount,
        },
      });
      summary.updatedCount++;
      console.log(`[Status Sync] Order #${order.id} (Provider #${provId}) updated from ${order.status} -> ${newStatus}.`);
    }

    summary.results.push({
      orderId: order.id,
      providerOrderId: provId,
      oldStatus: order.status,
      newStatus,
      refunded: refundAmount > 0 ? refundAmount : undefined,
      remains,
    });
  }

  return summary;
}

export default khmerSmmProvider;
