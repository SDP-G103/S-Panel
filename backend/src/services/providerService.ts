import {
  SmmService,
  smmService,
  SmmServiceItem,
  SmmAddOrderResult,
  SmmOrderStatusResult,
  SmmBalanceResult,
  NormalizedOrderStatus,
  normalizeStatus,
  getBalance,
  getServices,
  addOrder,
  getOrderStatus,
  syncOrderStatus,
} from './smmService.js';

/**
 * Provider Service Layer (Khmer-SMM Provider v2)
 * Default URL: process.env.PROVIDER_API_URL || 'https://khmer-smm.com/api/v2'
 * API Key: process.env.PROVIDER_API_KEY
 */
export class ProviderService extends SmmService {}

export const providerService = smmService;

export {
  SmmServiceItem,
  SmmAddOrderResult,
  SmmOrderStatusResult,
  SmmBalanceResult,
  NormalizedOrderStatus,
  normalizeStatus,
  getBalance,
  getServices,
  addOrder,
  getOrderStatus,
  syncOrderStatus,
};

export default providerService;
