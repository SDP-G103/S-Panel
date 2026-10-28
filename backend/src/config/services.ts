/**
 * Centralized SMM Service Configuration & Provider Mapping (TypeScript)
 * Provider: SMMSpeed (https://smmspeed.top/api/v2)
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
    id: 'fb-followers-fast',
    providerServiceId: 5215,
    name: 'Facebook Profile/Page Followers (ល្បឿនលឿន)',
    category: 'Facebook',
    pricePer1k: 0.65,
    providerRatePer1k: 0.3882,
    min: 100,
    max: 100000,
    description: 'គណនី Bot ល្បឿនលឿន 50k/day ~ NO REFILL',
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
