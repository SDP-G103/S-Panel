/**
 * Centralized SMM Service Configuration for Frontend UI
 * Matches Backend SMMSpeed Provider Configuration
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

export function findConfigService(idOrProviderId: string | number): SmmServiceConfig | undefined {
  const str = String(idOrProviderId).trim();
  return SERVICES.find((s) => s.id === str || String(s.providerServiceId) === str);
}

export default SERVICES;
