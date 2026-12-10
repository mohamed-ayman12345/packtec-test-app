import { auth } from '../lib/firebase';

export interface BackendApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  details?: string;
  [key: string]: unknown;
}

export function getBackendApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE_URL;
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
}

export function isBackendApiConfigured(): boolean {
  return getBackendApiBaseUrl().length > 0;
}

async function resolveBearerToken(): Promise<string | null> {
  const currentUser = auth?.currentUser;
  if (!currentUser) return null;
  try {
    return await currentUser.getIdToken();
  } catch {
    return null;
  }
}

export async function backendApiRequest<T = unknown>(
  endpoint: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
    query?: Record<string, string | number | boolean | undefined>;
    signal?: AbortSignal;
  } = {}
): Promise<BackendApiResponse<T>> {
  const baseUrl = getBackendApiBaseUrl();
  if (!baseUrl) {
    return {
      success: false,
      error: 'PHP Backend API base URL (VITE_API_BASE_URL) is not configured.',
    };
  }

  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  const url = new URL(`${baseUrl}/${cleanEndpoint}`, window.location.origin);
  if (options.query) {
    for (const [key, val] of Object.entries(options.query)) {
      if (val !== undefined && val !== '') {
        url.searchParams.set(key, String(val));
      }
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const token = await resolveBearerToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(url.toString(), {
    method: options.method || 'GET',
    headers,
    credentials: 'include',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  });

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? ((await response.json()) as BackendApiResponse<T>)
    : ({ success: response.ok, error: await response.text() } as BackendApiResponse<T>);

  if (!response.ok || payload.success === false) {
    const errMessage =
      typeof payload.error === 'string' && payload.error.trim()
        ? payload.error
        : `Backend API request failed (${response.status})`;
    throw new Error(errMessage);
  }

  return payload;
}

export const backendApiClient = {
  isConfigured: isBackendApiConfigured,
  auth: {
    me: () => backendApiRequest('/api/auth/me', { method: 'GET' }),
  },
  users: {
    list: () => backendApiRequest('/api/users', { method: 'GET' }),
    create: (payload: Record<string, unknown>) => backendApiRequest('/api/users', { method: 'POST', body: payload }),
    update: (id: string, payload: Record<string, unknown>) =>
      backendApiRequest(`/api/users/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  },
  roles: {
    list: () => backendApiRequest('/api/roles', { method: 'GET' }),
    assign: (payload: Record<string, unknown>) => backendApiRequest('/api/roles', { method: 'POST', body: payload }),
  },
  permissions: {
    list: () => backendApiRequest('/api/permissions', { method: 'GET' }),
  },
  customers: {
    list: () => backendApiRequest('/api/customers', { method: 'GET' }),
    create: (payload: Record<string, unknown>) => backendApiRequest('/api/customers', { method: 'POST', body: payload }),
  },
  salesOrders: {
    list: (filters?: { status?: string; search?: string }) =>
      backendApiRequest('/api/sales-orders', { method: 'GET', query: filters }),
    create: (payload: Record<string, unknown>) => backendApiRequest('/api/sales-orders', { method: 'POST', body: payload }),
    update: (id: string, payload: Record<string, unknown>) =>
      backendApiRequest(`/api/sales-orders/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  },
  jobOrders: {
    list: (filters?: { search?: string }) =>
      backendApiRequest('/api/job-orders', { method: 'GET', query: filters }),
    dossier: (jobOrderNumber: string) =>
      backendApiRequest(`/api/job-orders/${encodeURIComponent(jobOrderNumber)}/dossier`, { method: 'GET' }),
    allocate: (payload: Record<string, unknown>) =>
      backendApiRequest('/api/job-orders', { method: 'POST', body: payload }),
  },
  products: {
    list: () => backendApiRequest('/api/products', { method: 'GET' }),
    upsert: (payload: Record<string, unknown>) => backendApiRequest('/api/products', { method: 'POST', body: payload }),
  },
  artwork: {
    list: (jobOrderNumber?: string) =>
      backendApiRequest('/api/artwork', { method: 'GET', query: jobOrderNumber ? { jobOrderNumber } : undefined }),
    save: (payload: Record<string, unknown>) => backendApiRequest('/api/artwork', { method: 'POST', body: payload }),
  },
  approvals: {
    list: (orderId?: string) =>
      backendApiRequest('/api/approvals', { method: 'GET', query: orderId ? { orderId } : undefined }),
    decide: (payload: Record<string, unknown>) => backendApiRequest('/api/approvals', { method: 'POST', body: payload }),
  },
  production: {
    list: (jobOrderNumber?: string) =>
      backendApiRequest('/api/production', { method: 'GET', query: jobOrderNumber ? { jobOrderNumber } : undefined }),
    recordShift: (payload: Record<string, unknown>) =>
      backendApiRequest('/api/production', { method: 'POST', body: payload }),
  },
  mrp: {
    list: () => backendApiRequest('/api/mrp', { method: 'GET' }),
    upsert: (payload: Record<string, unknown>) => backendApiRequest('/api/mrp', { method: 'POST', body: payload }),
  },
  purchasing: {
    list: () => backendApiRequest('/api/purchasing', { method: 'GET' }),
    create: (payload: Record<string, unknown>) => backendApiRequest('/api/purchasing', { method: 'POST', body: payload }),
  },
  inventory: {
    balances: (warehouseId?: string) =>
      backendApiRequest('/api/inventory/balances', { method: 'GET', query: warehouseId ? { warehouseId } : undefined }),
    receive: (payload: Record<string, unknown>) => backendApiRequest('/api/inventory/receive', { method: 'POST', body: payload }),
    issue: (payload: Record<string, unknown>) => backendApiRequest('/api/inventory/issue', { method: 'POST', body: payload }),
    hold: (payload: Record<string, unknown>) => backendApiRequest('/api/inventory/hold', { method: 'POST', body: payload }),
    releaseHold: (payload: Record<string, unknown>) =>
      backendApiRequest('/api/inventory/release-hold', { method: 'POST', body: payload }),
    scrap: (payload: Record<string, unknown>) => backendApiRequest('/api/inventory/scrap', { method: 'POST', body: payload }),
  },
  quality: {
    dashboard: () => backendApiRequest('/api/quality/dashboard', { method: 'GET' }),
    aqlPlan: (lotSize: number, level = 'II') =>
      backendApiRequest('/api/quality/aql-plan', { method: 'GET', query: { lotSize, level } }),
    standards: () => backendApiRequest('/api/quality/standards', { method: 'GET' }),
    plans: () => backendApiRequest('/api/quality/plans', { method: 'GET' }),
    holds: () => backendApiRequest('/api/quality/holds', { method: 'GET' }),
    placeHold: (payload: Record<string, unknown>) => backendApiRequest('/api/quality/holds', { method: 'POST', body: payload }),
    dispositionHold: (id: string, payload: Record<string, unknown>) =>
      backendApiRequest(`/api/quality/holds/${encodeURIComponent(id)}/disposition`, { method: 'POST', body: payload }),
    rework: () => backendApiRequest('/api/quality/rework', { method: 'GET' }),
    suppliers: () => backendApiRequest('/api/quality/suppliers', { method: 'GET' }),
    complaints: () => backendApiRequest('/api/quality/complaints', { method: 'GET' }),
    settings: () => backendApiRequest('/api/quality/settings', { method: 'GET' }),
  },
  inspections: {
    list: (stage?: string) =>
      backendApiRequest('/api/inspections', { method: 'GET', query: stage ? { stage } : undefined }),
    create: (payload: Record<string, unknown>) => backendApiRequest('/api/inspections', { method: 'POST', body: payload }),
    transition: (id: string, payload: Record<string, unknown>) =>
      backendApiRequest(`/api/inspections/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  },
  ncr: {
    list: (status?: string) =>
      backendApiRequest('/api/ncr', { method: 'GET', query: status ? { status } : undefined }),
    create: (payload: Record<string, unknown>) => backendApiRequest('/api/ncr', { method: 'POST', body: payload }),
    transition: (id: string, payload: Record<string, unknown>) =>
      backendApiRequest(`/api/ncr/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  },
  capa: {
    list: (status?: string) =>
      backendApiRequest('/api/capa', { method: 'GET', query: status ? { status } : undefined }),
    save: (payload: Record<string, unknown>) => backendApiRequest('/api/capa', { method: 'POST', body: payload }),
    update: (id: string, payload: Record<string, unknown>) =>
      backendApiRequest(`/api/capa/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  },
  qualityReleases: {
    list: (jobOrderNumber?: string) =>
      backendApiRequest('/api/quality-releases', {
        method: 'GET',
        query: jobOrderNumber ? { jobOrderNumber } : undefined,
      }),
    createOrApprove: (payload: Record<string, unknown>) =>
      backendApiRequest('/api/quality-releases', { method: 'POST', body: payload }),
    revoke: (id: string, payload: Record<string, unknown>) =>
      backendApiRequest(`/api/quality-releases/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
    issueCoa: (id: string, payload: Record<string, unknown>) =>
      backendApiRequest(`/api/quality-releases/${encodeURIComponent(id)}/coa`, { method: 'POST', body: payload }),
  },
  finishedGoods: {
    list: () => backendApiRequest('/api/finished-goods', { method: 'GET' }),
    receive: (payload: Record<string, unknown>) =>
      backendApiRequest('/api/finished-goods', { method: 'POST', body: payload }),
  },
  shipping: {
    list: () => backendApiRequest('/api/shipping', { method: 'GET' }),
    dispatch: (payload: Record<string, unknown>) => backendApiRequest('/api/shipping', { method: 'POST', body: payload }),
  },
  reports: {
    summary: () => backendApiRequest('/api/reports', { method: 'GET' }),
  },
  audit: {
    list: (jobOrderNumber?: string) =>
      backendApiRequest('/api/audit', { method: 'GET', query: jobOrderNumber ? { jobOrderNumber } : undefined }),
  },
  // Legacy standalone PHP module endpoints
  orders: {
    list: (filters?: { status?: string; search?: string }) =>
      backendApiRequest('/orders.php', { method: 'GET', query: filters }),
    create: (payload: Record<string, unknown>) =>
      backendApiRequest('/orders.php', { method: 'POST', body: payload }),
    update: (payload: Record<string, unknown>) =>
      backendApiRequest('/orders.php', { method: 'PUT', body: payload }),
  },
  planning: {
    list: () => backendApiRequest('/planning.php', { method: 'GET' }),
    updateBatch: (payload: Record<string, unknown>) =>
      backendApiRequest('/planning.php', { method: 'POST', body: payload }),
  },
  shifts: {
    list: (jobId?: string) =>
      backendApiRequest('/shifts.php', { method: 'GET', query: jobId ? { job_id: jobId } : undefined }),
    recordShift: (payload: Record<string, unknown>) =>
      backendApiRequest('/shifts.php', { method: 'POST', body: payload }),
  },
  warehouse: {
    list: () => backendApiRequest('/warehouse.php', { method: 'GET' }),
    reserveForJob: (payload: Record<string, unknown>) =>
      backendApiRequest('/warehouse.php', { method: 'POST', body: payload }),
  },
};
