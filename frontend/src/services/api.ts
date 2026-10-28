/**
 * Live Render Backend API Configuration & Request Handler
 * Directly routes all requests to https://s-panel.onrender.com
 * Never falls back to relative `/api` on Vercel deployment.
 */

export const API_BASE_URL = (
  (import.meta.env.VITE_API_BASE_URL && import.meta.env.VITE_API_BASE_URL.trim() !== '')
    ? import.meta.env.VITE_API_BASE_URL.trim()
    : 'https://s-panel.onrender.com'
).replace(/\/+$/, '');

/**
 * Builds a clean, fully-qualified URL pointing to the live Render backend.
 * Guarantees no double slashes and no duplicate /api segments.
 *
 * Examples:
 *  apiUrl('/api/auth/send-otp') -> 'https://s-panel.onrender.com/api/auth/send-otp'
 *  apiUrl('api/auth/send-otp')  -> 'https://s-panel.onrender.com/api/auth/send-otp'
 *  apiUrl('/auth/send-otp')      -> 'https://s-panel.onrender.com/api/auth/send-otp'
 */
export function apiUrl(endpoint: string): string {
  if (endpoint.startsWith('http://') || endpoint.startsWith('https://')) {
    return endpoint;
  }
  const cleanEndpoint = endpoint.trim().replace(/^\/+/, '');
  const pathWithApi = cleanEndpoint.startsWith('api/') ? cleanEndpoint : `api/${cleanEndpoint}`;
  return `${API_BASE_URL}/${pathWithApi}`;
}

export const getApiUrl = apiUrl;

/**
 * Standard fetch wrapper that automatically routes to the Render backend
 */
export async function apiFetch(endpoint: string, options: RequestInit = {}): Promise<Response> {
  const url = apiUrl(endpoint);
  return fetch(url, options);
}

export default {
  API_BASE_URL,
  apiUrl,
  getApiUrl,
  apiFetch,
};
