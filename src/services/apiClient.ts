/**
 * PackTec ERP & Operations - Clean API Client
 * Seamlessly interfaces with PHP / MySQL Backend with Automatic Mock Fallback
 */

export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data: T;
  timestamp?: string;
  errors?: Record<string, any>;
}

// Configurable via .env: VITE_API_BASE_URL (e.g. "http://localhost:8000/backend/api" or "/api")
const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ||
  (typeof window !== 'undefined' && window.location.hostname === 'localhost'
    ? 'http://localhost:8000/backend/api'
    : '/api');

// When true, uses local mock store if the PHP server is unreachable
const ENABLE_MOCK_FALLBACK = import.meta.env.VITE_ENABLE_MOCK_FALLBACK !== 'false';

export class ApiClient {
  private static baseUrl = API_BASE_URL;

  public static setBaseUrl(url: string) {
    this.baseUrl = url;
  }

  public static getBaseUrl(): string {
    return this.baseUrl;
  }

  public static isMockFallbackEnabled(): boolean {
    return ENABLE_MOCK_FALLBACK;
  }

  /**
   * Universal GET Request
   */
  public static async get<T>(endpoint: string, params?: Record<string, string>): Promise<ApiResponse<T>> {
    let url = `${this.baseUrl}/${endpoint.replace(/^\//, '')}`;
    if (params) {
      const searchParams = new URLSearchParams(params);
      url += `?${searchParams.toString()}`;
    }

    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
      });

      if (!res.ok) {
        throw new Error(`HTTP Error ${res.status}: ${res.statusText}`);
      }

      return (await res.json()) as ApiResponse<T>;
    } catch (err: any) {
      console.warn(`[ApiClient] GET ${endpoint} failed:`, err.message);
      throw err;
    }
  }

  /**
   * Universal POST Request
   */
  public static async post<T>(endpoint: string, payload: any): Promise<ApiResponse<T>> {
    const url = `${this.baseUrl}/${endpoint.replace(/^\//, '')}`;

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || `HTTP Error ${res.status}`);
      }

      return json as ApiResponse<T>;
    } catch (err: any) {
      console.warn(`[ApiClient] POST ${endpoint} failed:`, err.message);
      throw err;
    }
  }

  /**
   * Universal PUT Request
   */
  public static async put<T>(endpoint: string, payload: any): Promise<ApiResponse<T>> {
    const url = `${this.baseUrl}/${endpoint.replace(/^\//, '')}`;

    try {
      const res = await fetch(url, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.message || `HTTP Error ${res.status}`);
      }

      return json as ApiResponse<T>;
    } catch (err: any) {
      console.warn(`[ApiClient] PUT ${endpoint} failed:`, err.message);
      throw err;
    }
  }
}
