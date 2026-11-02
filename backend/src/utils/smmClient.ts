import axios from 'axios';
import { SmmAddOrderResponse, SmmStatusResponse, SmmServiceResponse, SmmBalanceResponse } from '../types/index.js';

export class SmmClient {
  private apiUrl: string;
  private apiKey: string;

  constructor(apiUrl?: string, apiKey?: string) {
    this.apiUrl = (apiUrl || process.env.PROVIDER_API_URL || 'https://khmer-smm.com/api/v2').trim();
    this.apiKey = (apiKey || process.env.PROVIDER_API_KEY || '').trim();
  }

  /**
   * Action: add
   * Place an order to the external real SMM provider API
   */
  async addOrder(serviceId: string | number, link: string, quantity: number): Promise<SmmAddOrderResponse> {
    if (!this.apiUrl || !this.apiKey) {
      return { error: 'SMM Provider API URL or API key is not configured.' };
    }

    try {
      const params = new URLSearchParams();
      params.append('key', this.apiKey);
      params.append('action', 'add');
      params.append('service', String(serviceId));
      params.append('link', link);
      params.append('quantity', String(quantity));

      const response = await axios.post<SmmAddOrderResponse>(this.apiUrl, params, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 15000,
      });

      return response.data;
    } catch (error: any) {
      const errorMsg = error?.response?.data?.error || error.message || 'Failed to communicate with SMM provider';
      console.error('[SMM Client] addOrder upstream error:', errorMsg);
      return { error: errorMsg };
    }
  }

  /**
   * Action: status
   * Check live status of an order directly from provider
   */
  async getStatus(providerOrderId: string | number): Promise<SmmStatusResponse> {
    if (!this.apiUrl || !this.apiKey) {
      return { error: 'SMM Provider API URL or API key is not configured.' };
    }

    try {
      const params = new URLSearchParams();
      params.append('key', this.apiKey);
      params.append('action', 'status');
      params.append('order', String(providerOrderId));

      const response = await axios.post<SmmStatusResponse>(this.apiUrl, params, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 10000,
      });

      return response.data;
    } catch (error: any) {
      const errorMsg = error?.response?.data?.error || error.message || 'Failed to fetch status from provider';
      console.error('[SMM Client] getStatus upstream error:', errorMsg);
      return { error: errorMsg };
    }
  }

  /**
   * Action: services
   * Retrieve all live services from provider
   */
  async getServices(): Promise<SmmServiceResponse[]> {
    if (!this.apiUrl || !this.apiKey) {
      return [];
    }

    try {
      const params = new URLSearchParams();
      params.append('key', this.apiKey);
      params.append('action', 'services');

      const response = await axios.post<SmmServiceResponse[]>(this.apiUrl, params, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 20000,
      });

      if (Array.isArray(response.data)) {
        return response.data;
      }
      return [];
    } catch (error: any) {
      console.error('[SMM Client] getServices upstream error:', error?.response?.data || error.message);
      return [];
    }
  }

  /**
   * Action: balance
   * Check real provider account balance
   */
  async getBalance(): Promise<SmmBalanceResponse> {
    if (!this.apiUrl || !this.apiKey) {
      return { error: 'SMM Provider API URL or API key is not configured.' };
    }

    try {
      const params = new URLSearchParams();
      params.append('key', this.apiKey);
      params.append('action', 'balance');

      const response = await axios.post<SmmBalanceResponse>(this.apiUrl, params, {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 10000,
      });

      return response.data;
    } catch (error: any) {
      return { error: error?.response?.data?.error || error.message || 'Failed to retrieve balance' };
    }
  }
}
