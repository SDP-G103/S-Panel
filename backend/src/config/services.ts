/**
 * Centralized SMM Service Configuration & Provider Mapping (TypeScript)
 * Primary Provider: Khmer-SMM (https://khmer-smm.com/api/v2)
 */

export interface SmmServiceConfig {
  id: string;
  providerServiceId: number;
  name: string;
  category: string;
  pricePer1k: number;
  providerRatePer1k?: number;
  min: number;
  max: number;
  description: string;
  badge?: string;
  warningNotice?: string;
  refill: boolean;
}

export const SERVICES: SmmServiceConfig[] = [
  {
    id: '16937',
    providerServiceId: 16937,
    name: 'Facebook - All Type Profile/Page Followers ~ Instant',
    category: 'Facebook - Followers',
    pricePer1k: 0.4384,
    providerRatePer1k: 0.3812,
    min: 10,
    max: 1000000,
    description: 'Facebook Profile/Page Followers ~ Global Name ~ Max 1M ~ 100k/day ~ Instant ~ NO REFILL',
    badge: 'Speed: Instant | NO REFILL',
    warningNotice: 'NO REFILL - សេវានេះមិនធានាប៉ះប៉ូវឡើងវិញពេលធ្លាក់ចុះឡើយ',
    refill: false,
  },
];

/**
 * Helper to find a service by internal ID or providerServiceId
 */
export function findService(idOrProviderId: string | number | undefined | null): SmmServiceConfig | null {
  if (!idOrProviderId) return null;
  const strId = String(idOrProviderId).trim();
  return (
    SERVICES.find(
      (s) => s.id === strId || String(s.providerServiceId) === strId
    ) || null
  );
}

export default SERVICES;
