import type {
  AdminOverviewData,
  AdminSystemStatusData,
  AiVisibilityCheck,
  AuditSummary,
  AuthUser,
  AutomationSettings,
  BillingCurrency,
  BillingCycle,
  BillingInvoiceItem,
  BillingStatusSummary,
  BusinessProfile,
  BusinessReview,
  BusinessReviewStatus,
  FounderProspect,
  FounderProspectSearchResult,
  GooglePostDraft,
  GooglePostSource,
  GridSize,
  MessageQueueItem,
  MiniSiteConfig,
  ProspectPipelineStatus,
  PublicMiniSiteData,
  PublicReviewPageData,
  QrNfcSource,
  QrNfcStats,
  QuoteLead,
  QuoteLeadStatus,
  RadiusKm,
  ReviewChannel,
  ReviewCustomer,
  ReviewCustomerStatus,
  ReviewRequestRecord,
  RoiEventType,
  RoiSummary,
  RoiTrafficSource,
  SubscriptionPlan,
  SubscriptionStatus,
  Trade,
  VisibilityScan,
  WeeklyMissionTemplate,
} from '../types';

let inMemoryToken: string | null = null;

export function setApiToken(token: string | null): void {
  inMemoryToken = token;
}

export class QuotaExceededError extends Error {
  quotaType?: 'reviews' | 'geogrid';
  constructor(message: string, quotaType?: 'reviews' | 'geogrid') {
    super(message);
    this.name = 'QuotaExceededError';
    this.quotaType = quotaType;
  }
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

  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string;
    quotaExceeded?: boolean;
    quotaType?: 'reviews' | 'geogrid';
  };
  if (!res.ok) {
    if (res.status === 402 && data.quotaExceeded) {
      throw new QuotaExceededError(
        data.error || 'Limite mensuelle atteinte. Passez au forfait supérieur.',
        data.quotaType
      );
    }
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

export async function syncDemoBusinessSettings(
  businessId: string,
  updates: Partial<BusinessProfile>
): Promise<BusinessProfile | null> {
  try {
    const res = await apiRequest<{ business: BusinessProfile }>(
      `/api/reviews/demo-settings/${encodeURIComponent(businessId)}`,
      {
        method: 'POST',
        body: JSON.stringify(updates),
      }
    );
    return res.business;
  } catch {
    return null;
  }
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

// --- Étape 3 : Avis, Demandes, CSV, QR/NFC & Page Publique ---

export async function fetchReviewCustomersWorkspace(businessId: string): Promise<{
  customers: ReviewCustomer[];
  requests: ReviewRequestRecord[];
  qrNfcStats: QrNfcStats;
  cooldownDays: number;
  slug: string;
}> {
  return apiRequest(`/api/reviews/customers/${encodeURIComponent(businessId)}`);
}

export async function sendManualReviewRequestApi(
  businessId: string,
  payload: {
    firstName: string;
    phone?: string;
    email?: string;
    channel: ReviewChannel;
    messageText: string;
    hasCustomImage: boolean;
  }
): Promise<{
  blocked: boolean;
  error?: string;
  daysRemaining?: number;
  cooldownDays?: number;
  customer: ReviewCustomer;
  request?: ReviewRequestRecord;
  customers: ReviewCustomer[];
  requests: ReviewRequestRecord[];
}> {
  const headers = new Headers();
  headers.set('X-Requested-With', 'BusinessProLocal');
  headers.set('Content-Type', 'application/json');
  if (inMemoryToken) {
    headers.set('Authorization', `Bearer ${inMemoryToken}`);
  }

  const res = await fetch(`/api/reviews/customers/${encodeURIComponent(businessId)}`, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => ({}))) as {
    blocked?: boolean;
    quotaExceeded?: boolean;
    error?: string;
    daysRemaining?: number;
    cooldownDays?: number;
    customer: ReviewCustomer;
    request?: ReviewRequestRecord;
    customers: ReviewCustomer[];
    requests: ReviewRequestRecord[];
  };

  if (res.status === 409 && data.blocked) {
    return {
      blocked: true,
      error: data.error,
      daysRemaining: data.daysRemaining,
      cooldownDays: data.cooldownDays,
      customer: data.customer,
      customers: data.customers,
      requests: data.requests,
    };
  }

  if (res.status === 402 && data.quotaExceeded) {
    throw new QuotaExceededError(
      data.error || 'Limite mensuelle de demandes d’avis atteinte.',
      'reviews'
    );
  }

  if (!res.ok) {
    throw new Error(data.error || 'Impossible d’enregistrer la demande.');
  }

  return {
    blocked: false,
    customer: data.customer,
    request: data.request,
    customers: data.customers,
    requests: data.requests,
  };
}

export async function updateReviewCustomerStatusApi(
  businessId: string,
  customerId: string,
  status: ReviewCustomerStatus
): Promise<ReviewCustomer[]> {
  const res = await apiRequest<{ customers: ReviewCustomer[] }>(
    `/api/reviews/customers/${encodeURIComponent(businessId)}/${encodeURIComponent(customerId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }
  );
  return res.customers;
}

export async function importCsvCustomersApi(
  businessId: string,
  contacts: Array<{ firstName: string; phone?: string; email?: string }>
): Promise<{
  addedCount: number;
  protectedCount: number;
  customers: ReviewCustomer[];
}> {
  return apiRequest(`/api/reviews/import-csv/${encodeURIComponent(businessId)}`, {
    method: 'POST',
    body: JSON.stringify({ contacts }),
  });
}

export async function processDailyCsvBatchApi(
  businessId: string,
  dailyLimit: 5 | 10 | 20
): Promise<{
  processedCustomers: ReviewCustomer[];
  customers: ReviewCustomer[];
  requests: ReviewRequestRecord[];
}> {
  return apiRequest(`/api/reviews/process-batch/${encodeURIComponent(businessId)}`, {
    method: 'POST',
    body: JSON.stringify({ dailyLimit }),
  });
}

export async function fetchReviewsListApi(businessId: string): Promise<BusinessReview[]> {
  const res = await apiRequest<{ reviews: BusinessReview[] }>(
    `/api/reviews/list/${encodeURIComponent(businessId)}`
  );
  return res.reviews;
}

export async function generateAiReviewReplyApi(reviewId: string): Promise<{
  reply: string;
  usedGemini: boolean;
  review: BusinessReview | null;
}> {
  return apiRequest(`/api/reviews/${encodeURIComponent(reviewId)}/generate-reply`, {
    method: 'POST',
  });
}

export async function publishReviewReplyApi(
  reviewId: string,
  payload: { finalReply?: string; status?: BusinessReviewStatus }
): Promise<{ review: BusinessReview; reviews: BusinessReview[] }> {
  return apiRequest(`/api/reviews/${encodeURIComponent(reviewId)}/publish-reply`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchPublicReviewPageApi(slug: string): Promise<PublicReviewPageData> {
  const res = await apiRequest<{ page: PublicReviewPageData }>(
    `/api/public/review-page/${encodeURIComponent(slug)}`
  );
  return res.page;
}

export async function recordPublicReviewEventApi(
  slug: string,
  source: QrNfcSource
): Promise<QrNfcStats | null> {
  try {
    const res = await apiRequest<{ stats: QrNfcStats }>(
      `/api/public/review-event/${encodeURIComponent(slug)}`,
      {
        method: 'POST',
        body: JSON.stringify({ source }),
      }
    );
    return res.stats;
  } catch {
    return null;
  }
}

// --- Étape 4 : Automatisation, File d'attente & Photos / Actualités Google ---

export async function fetchAutomationWorkspaceApi(businessId: string): Promise<{
  settings: AutomationSettings;
  queue: MessageQueueItem[];
  customers: ReviewCustomer[];
}> {
  return apiRequest(`/api/automation/${encodeURIComponent(businessId)}`);
}

export async function updateAutomationSettingsApi(
  businessId: string,
  updates: Partial<
    Pick<
      AutomationSettings,
      | 'whatsappEnabled'
      | 'emailEnabled'
      | 'autoFollowupEnabled'
      | 'followup1Days'
      | 'followup2Days'
      | 'dailyCsvQuota'
      | 'mondayPhotoReminderEnabled'
    >
  >
): Promise<AutomationSettings> {
  const res = await apiRequest<{ settings: AutomationSettings }>(
    `/api/automation/${encodeURIComponent(businessId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }
  );
  return res.settings;
}

export async function processCronQueueNowApi(
  businessId: string,
  simulateNow = true
): Promise<{
  processedCount: number;
  sentCount: number;
  cancelledCount: number;
  failedCount: number;
  queue: MessageQueueItem[];
  customers: ReviewCustomer[];
}> {
  return apiRequest('/api/cron/process', {
    method: 'POST',
    body: JSON.stringify({ businessId, simulateNow }),
  });
}

export async function fetchGooglePostsApi(businessId: string): Promise<GooglePostDraft[]> {
  const res = await apiRequest<{ posts: GooglePostDraft[] }>(
    `/api/posts/${encodeURIComponent(businessId)}`
  );
  return res.posts;
}

export async function analyzePhotoOrWeeklyPostApi(payload: {
  businessId: string;
  source: GooglePostSource;
  imageData?: string;
  noteHint?: string;
}): Promise<{
  post: GooglePostDraft;
  posts: GooglePostDraft[];
  usedGemini: boolean;
}> {
  return apiRequest('/api/posts/analyze-photo', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateGooglePostApi(
  businessId: string,
  postId: string,
  updates: Partial<Pick<GooglePostDraft, 'title' | 'caption' | 'status' | 'scheduledFor'>>
): Promise<{ post: GooglePostDraft; posts: GooglePostDraft[] }> {
  return apiRequest(
    `/api/posts/${encodeURIComponent(businessId)}/${encodeURIComponent(postId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(updates),
    }
  );
}

// --- Étape 5 : Mini-Site Vitrine, ROI, Devis & Visibilité IA ---

export async function fetchMiniSiteWorkspaceApi(businessId: string): Promise<{
  site: MiniSiteConfig;
  slug: string;
  jsonLd: Record<string, unknown>;
  llmsTxt: string;
  roiSummary: RoiSummary;
}> {
  return apiRequest(`/api/minisite/${encodeURIComponent(businessId)}`);
}

export async function updateMiniSiteApi(
  businessId: string,
  updates: Partial<
    Pick<
      MiniSiteConfig,
      | 'isPublished'
      | 'themeStyle'
      | 'primaryColor'
      | 'headline'
      | 'aboutText'
      | 'services'
      | 'serviceAreasText'
      | 'gallery'
      | 'faq'
    >
  >
): Promise<{
  site: MiniSiteConfig;
  slug: string;
  jsonLd: Record<string, unknown>;
  llmsTxt: string;
}> {
  return apiRequest(`/api/minisite/${encodeURIComponent(businessId)}`, {
    method: 'PUT',
    body: JSON.stringify(updates),
  });
}

export async function generateMiniSiteAiApi(businessId: string): Promise<{
  site: MiniSiteConfig;
  usedGemini: boolean;
  jsonLd: Record<string, unknown>;
  llmsTxt: string;
}> {
  return apiRequest(`/api/minisite/${encodeURIComponent(businessId)}/generate`, {
    method: 'POST',
  });
}

export async function fetchPublicMiniSiteApi(
  slug: string,
  preview = false
): Promise<PublicMiniSiteData> {
  const qs = preview ? '?preview=1' : '';
  const res = await apiRequest<{ page: PublicMiniSiteData }>(
    `/api/public/site/${encodeURIComponent(slug)}${qs}`
  );
  return res.page;
}

export async function trackPublicMiniSiteEventApi(
  slug: string,
  eventType: RoiEventType,
  trafficSource: RoiTrafficSource
): Promise<void> {
  try {
    await apiRequest(`/api/public/site/${encodeURIComponent(slug)}/track`, {
      method: 'POST',
      body: JSON.stringify({ eventType, trafficSource }),
    });
  } catch {
    // Le suivi reste discret et non bloquant
  }
}

export async function submitPublicQuoteLeadApi(
  slug: string,
  payload: {
    clientName: string;
    clientPhone: string;
    description: string;
    trafficSource: RoiTrafficSource;
  }
): Promise<{ lead: QuoteLead }> {
  return apiRequest(`/api/public/site/${encodeURIComponent(slug)}/quote`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchRoiSummaryApi(businessId: string): Promise<RoiSummary> {
  return apiRequest(`/api/roi/${encodeURIComponent(businessId)}`);
}

export async function updateQuoteLeadStatusApi(
  leadId: string,
  status: QuoteLeadStatus
): Promise<{ lead: QuoteLead; roiSummary: RoiSummary }> {
  return apiRequest(`/api/roi/leads/${encodeURIComponent(leadId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function fetchAiVisibilityChecksApi(
  businessId: string
): Promise<AiVisibilityCheck[]> {
  const res = await apiRequest<{ checks: AiVisibilityCheck[] }>(
    `/api/ai-visibility/${encodeURIComponent(businessId)}`
  );
  return res.checks;
}

export async function runAiVisibilityCheckApi(businessId: string): Promise<{
  check: AiVisibilityCheck;
  checks: AiVisibilityCheck[];
}> {
  return apiRequest(`/api/ai-visibility/${encodeURIComponent(businessId)}/check`, {
    method: 'POST',
  });
}

// --- Étape 6 : Abonnements, Quotas & Facturation Stripe ---

export async function fetchBillingStatusApi(businessId: string): Promise<BillingStatusSummary> {
  return apiRequest(`/api/billing/status/${encodeURIComponent(businessId)}`);
}

export async function createBillingCheckoutApi(payload: {
  businessId: string;
  plan: 'essentiel' | 'autopilote';
  billingCycle: BillingCycle;
  currency?: BillingCurrency;
}): Promise<{
  mode: 'stripe' | 'simulated';
  checkoutUrl?: string;
  message?: string;
  billing?: BillingStatusSummary;
}> {
  return apiRequest('/api/billing/checkout', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function openBillingPortalApi(businessId: string): Promise<{
  mode: 'stripe' | 'simulated';
  portalUrl?: string;
  paymentMethodSummary?: string;
  invoices?: BillingInvoiceItem[];
}> {
  return apiRequest('/api/billing/portal', {
    method: 'POST',
    body: JSON.stringify({ businessId }),
  });
}

// --- Étape 7 : Espace Fondateur Privé (/api/admin/*) ---

let inMemoryAdminToken: string | null = null;

export function setAdminApiToken(token: string | null): void {
  inMemoryAdminToken = token;
}

function adminHeaders(extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  if (inMemoryAdminToken) {
    headers.set('X-Admin-Token', inMemoryAdminToken);
  }
  return headers;
}

export interface AdminAuthStatusResponse {
  adminEmailsConfigured: boolean;
  adminPinEnvConfigured: boolean;
  authorized: boolean;
  mode: 'email_allowlist' | 'pin_preview';
  adminEmail?: string;
  warning: string | null;
}

export async function fetchAdminAuthStatusApi(): Promise<AdminAuthStatusResponse> {
  return apiRequest('/api/admin/auth/status', {
    headers: adminHeaders(),
  });
}

export async function unlockAdminWithPinApi(pin: string): Promise<{
  token: string;
  authorized: boolean;
  mode: 'pin_preview';
  adminEmail: string;
}> {
  const res = await apiRequest<{
    token: string;
    authorized: boolean;
    mode: 'pin_preview';
    adminEmail: string;
  }>('/api/admin/auth/unlock', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
  setAdminApiToken(res.token);
  return res;
}

export async function loginAdminAllowlistApi(payload: {
  email: string;
  password: string;
}): Promise<{
  token: string;
  authorized: boolean;
  mode: 'email_allowlist';
  adminEmail: string;
}> {
  const res = await apiRequest<{
    token: string;
    authorized: boolean;
    mode: 'email_allowlist';
    adminEmail: string;
  }>('/api/admin/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAdminApiToken(res.token);
  return res;
}

export async function logoutAdminApi(): Promise<void> {
  try {
    await apiRequest('/api/admin/auth/logout', {
      method: 'POST',
      headers: adminHeaders(),
    });
  } finally {
    setAdminApiToken(null);
  }
}

export async function fetchAdminOverviewApi(): Promise<AdminOverviewData> {
  return apiRequest('/api/admin/overview', {
    headers: adminHeaders(),
  });
}

export async function adminPatchBusinessPlanApi(
  businessId: string,
  payload: {
    plan?: SubscriptionPlan;
    billingCycle?: BillingCycle;
    status?: SubscriptionStatus;
    extendTrialDays?: number;
  }
): Promise<{ billing: BillingStatusSummary; overview: AdminOverviewData }> {
  return apiRequest(`/api/admin/businesses/${encodeURIComponent(businessId)}/plan`, {
    method: 'PATCH',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
}

export async function searchFounderProspectsApi(payload: {
  tradeId: string;
  city: string;
  noWebsiteOnly: boolean;
  under15Reviews: boolean;
  ratingUnder43: boolean;
}): Promise<{
  results: FounderProspectSearchResult[];
  providerLabel: string;
  isSimulated: boolean;
}> {
  return apiRequest('/api/admin/prospects/search', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
}

export async function fetchFounderProspectsApi(): Promise<FounderProspect[]> {
  const res = await apiRequest<{ prospects: FounderProspect[] }>('/api/admin/prospects', {
    headers: adminHeaders(),
  });
  return res.prospects;
}

export async function addFounderProspectApi(payload: {
  businessName: string;
  tradeId: string;
  tradeName: string;
  city: string;
  phone?: string;
  hasWebsite: boolean;
  websiteUrl?: string;
  googleRating: number;
  reviewCount: number;
  opportunityScore: number;
  pipelineStatus?: ProspectPipelineStatus;
  notes?: string;
  isSimulated?: boolean;
}): Promise<{ prospect: FounderProspect; prospects: FounderProspect[] }> {
  return apiRequest('/api/admin/prospects', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
}

export async function patchFounderProspectApi(
  prospectId: string,
  payload: {
    pipelineStatus?: ProspectPipelineStatus;
    notes?: string;
    generatePitch?: boolean;
  }
): Promise<{ prospect: FounderProspect; usedGemini?: boolean; prospects: FounderProspect[] }> {
  return apiRequest(`/api/admin/prospects/${encodeURIComponent(prospectId)}`, {
    method: 'PATCH',
    headers: adminHeaders(),
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminSystemStatusApi(): Promise<AdminSystemStatusData> {
  return apiRequest('/api/admin/system-status', {
    headers: adminHeaders(),
  });
}

export async function adminRunCronQueueApi(): Promise<{
  processedCount: number;
  sentCount: number;
  cancelledCount: number;
  failedCount: number;
}> {
  return apiRequest('/api/cron/process', {
    method: 'POST',
    headers: adminHeaders(),
    body: JSON.stringify({ simulateNow: true }),
  });
}



