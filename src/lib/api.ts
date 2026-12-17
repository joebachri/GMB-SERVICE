import type {
  AuditSummary,
  AuthUser,
  BusinessProfile,
  GridSize,
  RadiusKm,
  Trade,
  VisibilityScan,
  WeeklyMissionTemplate,
} from '../types';

let inMemoryToken: string | null = null;

export function setApiToken(token: string | null): void {
  inMemoryToken = token;
}

export async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'BusinessProLocal');
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Une erreur est survenue.');
  }
  return data;
}

export async function registerAccount(payload: {
  email: string;
  fullName: string;
  password: string;
}): Promise<{ user: AuthUser; token: string }> {
  const result = await apiRequest<{ user: AuthUser; token: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setApiToken(result.token);
  return result;
}

export async function loginAccount(payload: {
  email: string;
  password: string;
}): Promise<{ user: AuthUser; token: string }> {
  const result = await apiRequest<{ user: AuthUser; token: string }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setApiToken(result.token);
  return result;
}

export async function logoutAccount(): Promise<void> {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST' });
  } finally {
    setApiToken(null);
  }
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const res = await apiRequest<{ user: AuthUser }>('/api/auth/me');
    return res.user;
  } catch {
    return null;
  }
}

export async function fetchBusinesses(): Promise<BusinessProfile[]> {
  const res = await apiRequest<{ businesses: BusinessProfile[] }>('/api/businesses');
  return res.businesses;
}

export async function createBusiness(payload: {
  name: string;
  tradeId: string;
  city: string;
  address?: string;
  phone: string;
  whatsappNumber?: string;
  websiteUrl?: string;
  hasNoWebsite?: boolean;
  googleRating?: number;
  reviewCount?: number;
}): Promise<BusinessProfile> {
  const res = await apiRequest<{ business: BusinessProfile }>('/api/businesses', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.business;
}

export async function patchBusiness(
  id: string,
  updates: Partial<BusinessProfile> & { proofChecklistIds?: string[] }
): Promise<BusinessProfile> {
  const res = await apiRequest<{ business: BusinessProfile }>(`/api/businesses/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
  return res.business;
}

export async function fetchCustomTrades(): Promise<Trade[]> {
  const res = await apiRequest<{ trades: Trade[] }>('/api/trades/custom');
  return res.trades;
}

export async function createCustomTradeApi(payload: {
  name: string;
  category: string;
  zoneType: Trade['zoneType'];
}): Promise<Trade> {
  const res = await apiRequest<{ trade: Trade }>('/api/trades/custom', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return res.trade;
}

export async function patchMissionStatus(
  businessId: string,
  missionId: string,
  isCompleted: boolean
): Promise<{ missionsTermineesIds: string[] }> {
  return apiRequest<{ missionsTermineesIds: string[] }>(
    `/api/missions/${encodeURIComponent(businessId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ missionId, isCompleted }),
    }
  );
}

export async function analyzeOnboardingApi(payload: {
  name: string;
  tradeId: string;
  city: string;
  address?: string;
  phone: string;
  websiteUrl?: string;
  hasNoWebsite?: boolean;
  googleRating?: number;
  reviewCount?: number;
}): Promise<{
  audit: AuditSummary;
  missions: WeeklyMissionTemplate[];
  keywords: [string, string, string];
}> {
  return apiRequest('/api/onboarding/analyze', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function searchPlacesQuick(query: string): Promise<{
  configured: boolean;
  results: Array<{ name: string; address: string; rating: number; reviewCount: number }>;
}> {
  return apiRequest('/api/places/search', {
    method: 'POST',
    body: JSON.stringify({ query }),
  });
}

export async function fetchVisibilityScans(businessId: string): Promise<VisibilityScan[]> {
  const res = await apiRequest<{ scans: VisibilityScan[] }>(
    `/api/visibility/${encodeURIComponent(businessId)}`
  );
  return res.scans;
}

export async function runVisibilityScanApi(payload: {
  businessId: string;
  keyword: string;
  gridSize: GridSize;
  radiusKm: RadiusKm;
  demoOverrides?: {
    nomEntreprise?: string;
    ville?: string;
    metierId?: string;
  };
}): Promise<{
  scan: VisibilityScan;
  scans: VisibilityScan[];
  business: BusinessProfile | null;
}> {
  return apiRequest('/api/visibility/scan', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

