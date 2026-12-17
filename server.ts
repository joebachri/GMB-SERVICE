import crypto from 'crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { getTradeById, getTradeTemplates } from './src/data/trades.ts';
import { analyzeBusinessHealth } from './src/lib/antiSuspension.ts';
import { processMessageQueue } from './src/server/automationWorker.ts';
import { runAiVisibilityCheck } from './src/server/aiVisibilityChecker.ts';
import { generateMiniSiteWithAi } from './src/server/geminiMiniSite.ts';
import { analyzePostOrGenerateWeeklyWithAi } from './src/server/geminiPosts.ts';
import {
  generateFounderPitchScript,
  searchFounderProspects,
} from './src/server/founderProspects.ts';
import {
  activateSubscriptionPlan,
  addCustomTradeForUser,
  addReviewForBusiness,
  adminUpdateBusinessPlan,
  buildMiniSiteJsonLd,
  buildMiniSiteLlmsTxt,
  checkQuotaAvailability,
  createBusinessForUser,
  createGooglePostDraft,
  createManualReviewRequest,
  createOrUpdateFounderProspect,
  createQuoteLeadBySlug,
  findBusinessBySenderPhone,
  findBusinessRecordById,
  findLeadBusinessId,
  findReviewRecord,
  getAdminOverviewData,
  getAdminSecurityConfig,
  getAdminSystemStatusData,
  getAiVisibilityChecksForBusiness,
  getAutomationSettings,
  getBillingPortalPreview,
  getBillingStatusForBusiness,
  getBusinessesForUser,
  getBusinessForUser,
  getCustomTradesForUser,
  getDemoBusinessProfile,
  getFounderProspectById,
  getFounderProspects,
  getGooglePostsForBusiness,
  getMessageQueueForBusiness,
  getMissionsForBusiness,
  getOrCreateMiniSite,
  getPublicMiniSiteBySlug,
  getPublicReviewPageBySlug,
  getReviewCustomersAndRequests,
  getReviewsForBusiness,
  getRoiSummaryForBusiness,
  getVisibilityScansForBusiness,
  importCsvCustomersForBusiness,
  incrementUsageCounter,
  isDemoBusinessId,
  isEmailInAdminAllowlist,
  issueAdminSessionToken,
  loginUser,
  patchFounderProspect,
  processDailyCsvBatchForBusiness,
  publishReviewReplyOrStatus,
  recordPublicReviewEventBySlug,
  recordRoiEventBySlug,
  registerUser,
  revokeAdminSessionToken,
  revokeSessionToken,
  saveAiVisibilityCheck,
  saveReviewAiDraft,
  saveVisibilityScan,
  toggleMissionForBusiness,
  updateAutomationSettings,
  updateBusinessForUser,
  updateDemoBusinessOverrides,
  updateGooglePostDraft,
  updateMiniSiteConfig,
  updateQuoteLeadStatus,
  updateReviewCustomerStatus,
  updateSubscriptionFromStripeWebhook,
  verifyAdminSessionToken,
  verifySessionToken,
} from './src/server/store.ts';
import { generateReviewReplyDraft } from './src/server/geminiReplies.ts';
import { executeVisibilityScan } from './src/server/visibility.ts';
import type {
  AuthUser,
  BillingCurrency,
  BillingCycle,
  BusinessProfile,
  BusinessReviewStatus,
  GooglePostSource,
  GooglePostStatus,
  GridSize,
  ProspectPipelineStatus,
  QrNfcSource,
  QuoteLeadStatus,
  RadiusKm,
  ReviewChannel,
  ReviewCustomerStatus,
  RoiEventType,
  RoiTrafficSource,
  SubscriptionPlan,
  SubscriptionStatus,
  ZoneType,
} from './src/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;
const SESSION_COOKIE = 'bpl_session';

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
  authToken?: string;
}

function parseCookieValue(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const [rawKey, ...rest] = part.trim().split('=');
    if (rawKey === name) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

function extractSessionToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  return parseCookieValue(req.headers.cookie, SESSION_COOKIE);
}

function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'Max-Age=604800',
  ];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [`${SESSION_COOKIE}=`, 'Path=/', 'HttpOnly', 'Max-Age=0'];
  if (isHttps) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  let usedCookie = false;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice('Bearer '.length).trim();
  } else {
    token = parseCookieValue(req.headers.cookie, SESSION_COOKIE);
    usedCookie = Boolean(token);
  }

  if (!token) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }

  // Protection CSRF sur les mutations authentifiées par cookie
  if (usedCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const requestedWith = req.headers['x-requested-with'];
    const origin = req.headers.origin;
    const expectedHost = req.headers['x-forwarded-host'] || req.headers.host;
    const originMatchesHost =
      typeof origin === 'string' &&
      typeof expectedHost === 'string' &&
      origin.endsWith(`://${expectedHost}`);

    if (requestedWith !== 'BusinessProLocal' && !originMatchesHost) {
      res.status(403).json({ error: 'Requête non autorisée.' });
      return;
    }
  }

  const user = verifySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Session expirée ou invalide.' });
    return;
  }

  req.authUser = user;
  req.authToken = token;
  next();
}

function isValidTeamPhotoData(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  if (value === '') return true;
  return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(value) && value.length <= 2_500_000;
}

function extractAdminToken(req: Request): string | null {
  const headerToken = req.headers['x-admin-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer adm_')) {
    return authHeader.slice('Bearer '.length).trim();
  }
  return null;
}

async function verifyFirebaseIdTokenEmail(idToken: string): Promise<string | null> {
  const apiKey = (
    process.env['FIREBASE_WEB_API_KEY'] ||
    process.env['VITE_FIREBASE_API_KEY'] ||
    ''
  ).trim();
  if (!apiKey || !idToken.trim()) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: idToken.trim() }),
      }
    );
    if (!resp.ok) return null;
    const json = (await resp.json()) as { users?: Array<{ email?: string; emailVerified?: boolean }> };
    const email = json.users?.[0]?.email?.trim().toLowerCase();
    return email || null;
  } catch {
    return null;
  }
}

async function resolveAdminSession(
  req: Request
): Promise<{ email: string; mode: 'email_allowlist' | 'pin_preview' } | null> {
  const adminToken = extractAdminToken(req);
  if (adminToken) {
    const verified = verifyAdminSessionToken(adminToken);
    if (verified) {
      return { email: verified.email, mode: verified.mode };
    }
  }

  const { adminEmailsConfigured } = getAdminSecurityConfig();
  if (adminEmailsConfigured) {
    const fbToken = req.headers['x-firebase-token'];
    if (typeof fbToken === 'string' && fbToken.trim()) {
      const fbEmail = await verifyFirebaseIdTokenEmail(fbToken);
      if (fbEmail && isEmailInAdminAllowlist(fbEmail)) {
        return { email: fbEmail, mode: 'email_allowlist' };
      }
    }

    const userToken = extractSessionToken(req);
    if (userToken) {
      const user = verifySessionToken(userToken);
      if (user && isEmailInAdminAllowlist(user.email)) {
        return { email: user.email, mode: 'email_allowlist' };
      }
    }
  }

  return null;
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  void (async () => {
    const session = await resolveAdminSession(req);
    if (!session) {
      res.status(401).json({ error: 'Accès administrateur requis.' });
      return;
    }

    // Protection CSRF si session utilisateur via cookie
    const usedCookie = Boolean(parseCookieValue(req.headers.cookie, SESSION_COOKIE)) && !extractAdminToken(req);
    if (usedCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
      const requestedWith = req.headers['x-requested-with'];
      const origin = req.headers.origin;
      const expectedHost = req.headers['x-forwarded-host'] || req.headers.host;
      const originMatchesHost =
        typeof origin === 'string' &&
        typeof expectedHost === 'string' &&
        origin.endsWith(`://${expectedHost}`);

      if (requestedWith !== 'BusinessProLocal' && !originMatchesHost) {
        res.status(403).json({ error: 'Requête non autorisée.' });
        return;
      }
    }

    next();
  })();
}

function resolveBusinessAccess(
  req: AuthenticatedRequest,
  res: Response,
  businessId: string,
  handler: (userId: string | null, business: BusinessProfile) => void | Promise<void>
): void {
  if (isDemoBusinessId(businessId)) {
    const found = findBusinessRecordById(businessId);
    if (!found) {
      res.status(404).json({ error: 'Entreprise introuvable.' });
      return;
    }
    void handler(null, found.profile);
    return;
  }

  requireAuth(req, res, () => {
    const business = getBusinessForUser(req.authUser!.id, businessId);
    if (!business) {
      res.status(404).json({ error: 'Entreprise introuvable.' });
      return;
    }
    void handler(req.authUser!.id, business);
  });
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(
    express.json({
      limit: '5mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  // Route de test de santé
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'Business Pro Local',
      timestamp: new Date().toISOString(),
    });
  });

  // --- Authentification ---
  app.post('/api/auth/register', (req, res) => {
    const { email, fullName, password } = req.body ?? {};
    if (typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ error: 'Adresse e-mail invalide.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
      return;
    }
    try {
      const { user, token } = registerUser(email, typeof fullName === 'string' ? fullName : '', password);
      setSessionCookie(req, res, token);
      res.status(201).json({ user, token });
    } catch (err) {
      if (err instanceof Error && err.message === 'EMAIL_EXISTS') {
        res.status(409).json({ error: 'Un compte existe déjà avec cette adresse e-mail.' });
        return;
      }
      res.status(500).json({ error: 'Impossible de créer le compte pour le moment.' });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Identifiants requis.' });
      return;
    }
    try {
      const { user, token } = loginUser(email, password);
      setSessionCookie(req, res, token);
      res.json({ user, token });
    } catch {
      res.status(401).json({ error: 'E-mail ou mot de passe incorrect.' });
    }
  });

  app.post('/api/auth/logout', (req: AuthenticatedRequest, res) => {
    const authHeader = req.headers.authorization;
    const token =
      (authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null) ||
      parseCookieValue(req.headers.cookie, SESSION_COOKIE);
    if (token) revokeSessionToken(token);
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // --- Métiers personnalisés ---
  app.get('/api/trades/custom', requireAuth, (req: AuthenticatedRequest, res) => {
    const trades = getCustomTradesForUser(req.authUser!.id);
    res.json({ trades });
  });

  app.post('/api/trades/custom', requireAuth, (req: AuthenticatedRequest, res) => {
    const { name, category, zoneType } = req.body ?? {};
    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Le nom du métier est requis.' });
      return;
    }
    const validZones: ZoneType[] = ['service_area', 'storefront', 'hybrid'];
    const safeZone: ZoneType = validZones.includes(zoneType) ? zoneType : 'service_area';
    const trade = addCustomTradeForUser(req.authUser!.id, {
      name,
      category: typeof category === 'string' ? category : 'Autre service local',
      zoneType: safeZone,
    });
    res.status(201).json({ trade });
  });

  // --- Entreprises ---
  app.get('/api/businesses', requireAuth, (req: AuthenticatedRequest, res) => {
    const businesses = getBusinessesForUser(req.authUser!.id);
    res.json({ businesses });
  });

  app.post('/api/businesses', requireAuth, (req: AuthenticatedRequest, res) => {
    const {
      name,
      tradeId,
      city,
      address,
      phone,
      whatsappNumber,
      websiteUrl,
      hasNoWebsite,
      googleRating,
      reviewCount,
      proofChecklistIds,
    } = req.body ?? {};

    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Le nom officiel de l’entreprise est requis.' });
      return;
    }
    if (typeof city !== 'string' || city.trim().length < 2) {
      res.status(400).json({ error: 'La ville principale est requise.' });
      return;
    }

    const business = createBusinessForUser(req.authUser!.id, {
      name,
      tradeId: typeof tradeId === 'string' ? tradeId : 'menuisier',
      city,
      address: typeof address === 'string' ? address : undefined,
      phone: typeof phone === 'string' ? phone : '',
      whatsappNumber: typeof whatsappNumber === 'string' ? whatsappNumber : undefined,
      websiteUrl: typeof websiteUrl === 'string' ? websiteUrl : undefined,
      hasNoWebsite: Boolean(hasNoWebsite),
      googleRating: typeof googleRating === 'number' ? googleRating : undefined,
      reviewCount: typeof reviewCount === 'number' ? reviewCount : undefined,
      proofChecklistIds: Array.isArray(proofChecklistIds)
        ? proofChecklistIds.filter((x): x is string => typeof x === 'string')
        : [],
    });

    res.status(201).json({ business });
  });

  app.patch('/api/businesses/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.id);
    const body = req.body ?? {};
    const teamPhotoUpdate =
      body.teamPhotoData !== undefined && isValidTeamPhotoData(body.teamPhotoData)
        ? body.teamPhotoData || undefined
        : undefined;

    const updated = updateBusinessForUser(req.authUser!.id, businessId, {
      ...(typeof body.nomEntreprise === 'string' ? { nomEntreprise: body.nomEntreprise } : {}),
      ...(typeof body.metierId === 'string' ? { metierId: body.metierId } : {}),
      ...(typeof body.telephone === 'string' ? { telephone: body.telephone } : {}),
      ...(typeof body.whatsappNumber === 'string' ? { whatsappNumber: body.whatsappNumber } : {}),
      ...(typeof body.ville === 'string' ? { ville: body.ville } : {}),
      ...(typeof body.adresse === 'string' ? { adresse: body.adresse } : {}),
      ...(typeof body.websiteUrl === 'string' ? { websiteUrl: body.websiteUrl } : {}),
      ...(typeof body.hasNoWebsite === 'boolean' ? { hasNoWebsite: body.hasNoWebsite } : {}),
      ...(typeof body.googleReviewUrl === 'string' ? { googleReviewUrl: body.googleReviewUrl } : {}),
      ...(body.teamPhotoData !== undefined && isValidTeamPhotoData(body.teamPhotoData)
        ? { teamPhotoData: teamPhotoUpdate }
        : {}),
      ...(typeof body.cooldownDays === 'number' ? { cooldownDays: body.cooldownDays } : {}),
      ...(typeof body.noteGoogle === 'number' ? { noteGoogle: body.noteGoogle } : {}),
      ...(typeof body.nombreAvis === 'number' ? { nombreAvis: body.nombreAvis } : {}),
      ...(Array.isArray(body.proofChecklistIds)
        ? {
            proofChecklistIds: body.proofChecklistIds.filter(
              (x: unknown): x is string => typeof x === 'string'
            ),
          }
        : {}),
    });

    if (!updated) {
      res.status(404).json({ error: 'Entreprise introuvable.' });
      return;
    }
    res.json({ business: updated });
  });

  // --- Missions hebdomadaires ---
  app.get('/api/missions/:businessId', requireAuth, (req: AuthenticatedRequest, res) => {
    const missions = getMissionsForBusiness(req.authUser!.id, String(req.params.businessId));
    if (!missions) {
      res.status(404).json({ error: 'Entreprise introuvable.' });
      return;
    }
    res.json({ missions });
  });

  app.patch('/api/missions/:businessId', requireAuth, (req: AuthenticatedRequest, res) => {
    const { missionId, isCompleted } = req.body ?? {};
    if (typeof missionId !== 'string' || typeof isCompleted !== 'boolean') {
      res.status(400).json({ error: 'Paramètres de mission invalides.' });
      return;
    }
    const result = toggleMissionForBusiness(
      req.authUser!.id,
      String(req.params.businessId),
      missionId,
      isCompleted
    );
    if (!result) {
      res.status(404).json({ error: 'Entreprise introuvable.' });
      return;
    }
    res.json(result);
  });

  // --- Diagnostic d'onboarding (Score /100 + Anti-Suspension) ---
  app.post('/api/onboarding/analyze', requireAuth, (req: AuthenticatedRequest, res) => {
    const {
      businessId,
      name,
      tradeId,
      city,
      address,
      phone,
      whatsappNumber,
      websiteUrl,
      hasNoWebsite,
      googleRating,
      reviewCount,
      proofChecklistIds,
    } = req.body ?? {};

    if (typeof name !== 'string' || name.trim().length < 2) {
      res.status(400).json({ error: 'Nom de l’entreprise requis pour le diagnostic.' });
      return;
    }

    const userCustomTrades = getCustomTradesForUser(req.authUser!.id);
    const trade = getTradeById(typeof tradeId === 'string' ? tradeId : 'menuisier', userCustomTrades);

    const audit = analyzeBusinessHealth({
      name,
      city: typeof city === 'string' ? city : '',
      address: typeof address === 'string' ? address : undefined,
      phone: typeof phone === 'string' ? phone : '',
      whatsappNumber: typeof whatsappNumber === 'string' ? whatsappNumber : undefined,
      websiteUrl: typeof websiteUrl === 'string' ? websiteUrl : undefined,
      hasNoWebsite: Boolean(hasNoWebsite),
      googleRating: typeof googleRating === 'number' ? googleRating : undefined,
      reviewCount: typeof reviewCount === 'number' ? reviewCount : undefined,
      trade,
      proofChecklistIds: Array.isArray(proofChecklistIds)
        ? proofChecklistIds.filter((x): x is string => typeof x === 'string')
        : [],
    });

    const templates = getTradeTemplates(trade, typeof city === 'string' ? city : undefined);

    if (typeof businessId === 'string' && businessId.trim()) {
      updateBusinessForUser(req.authUser!.id, businessId, {
        nomEntreprise: name.trim(),
        metierId: trade.id,
        ville: typeof city === 'string' ? city.trim() : '',
        adresse: typeof address === 'string' ? address.trim() : undefined,
        telephone: typeof phone === 'string' ? phone.trim() : '',
        websiteUrl: typeof websiteUrl === 'string' ? websiteUrl.trim() : undefined,
        hasNoWebsite: Boolean(hasNoWebsite),
        noteGoogle: typeof googleRating === 'number' ? googleRating : undefined,
        reviewCount: typeof reviewCount === 'number' ? reviewCount : undefined,
      } as Record<string, unknown>);
    }

    res.json({
      audit,
      missions: templates.missions,
      keywords: templates.keywords,
    });
  });

  // --- Recherche Google Places optionnelle (si GOOGLE_PLACES_API_KEY est définie) ---
  app.post('/api/places/search', requireAuth, async (req, res) => {
    const { query } = req.body ?? {};
    const apiKey = process.env['GOOGLE_PLACES_API_KEY'];
    if (!apiKey) {
      res.json({ configured: false, results: [] });
      return;
    }
    if (typeof query !== 'string' || query.trim().length < 2) {
      res.status(400).json({ error: 'Saisissez au moins 2 caractères.' });
      return;
    }
    try {
      const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.rating,places.userRatingCount',
        },
        body: JSON.stringify({ textQuery: query.trim(), languageCode: 'fr', maxResultCount: 3 }),
      });
      if (!response.ok) {
        res.json({ configured: true, results: [] });
        return;
      }
      const data = (await response.json()) as {
        places?: Array<{
          displayName?: { text?: string };
          formattedAddress?: string;
          rating?: number;
          userRatingCount?: number;
        }>;
      };
      const results = (data.places ?? []).map((p) => ({
        name: p.displayName?.text ?? '',
        address: p.formattedAddress ?? '',
        rating: p.rating ?? 4.7,
        reviewCount: p.userRatingCount ?? 0,
      }));
      res.json({ configured: true, results });
    } catch {
      res.json({ configured: true, results: [] });
    }
  });

  // --- Carte de visibilité locale (GeoGrid) ---
  app.get('/api/visibility/:businessId', (req: AuthenticatedRequest, res, next) => {
    const businessId = String(req.params.businessId);
    if (isDemoBusinessId(businessId)) {
      const scans = getVisibilityScansForBusiness(businessId);
      res.json({ scans });
      return;
    }
    requireAuth(req, res, () => {
      const business = getBusinessForUser(req.authUser!.id, businessId);
      if (!business) {
        res.status(404).json({ error: 'Entreprise introuvable.' });
        return;
      }
      const scans = getVisibilityScansForBusiness(businessId);
      res.json({ scans });
    });
    void next;
  });

  app.post('/api/visibility/scan', async (req: AuthenticatedRequest, res) => {
    const { businessId, keyword, gridSize, radiusKm, demoOverrides } = req.body ?? {};
    if (typeof businessId !== 'string' || !businessId.trim()) {
      res.status(400).json({ error: 'Identifiant d’entreprise requis.' });
      return;
    }
    if (typeof keyword !== 'string' || keyword.trim().length < 2) {
      res.status(400).json({ error: 'Saisissez un mot-clé de recherche client.' });
      return;
    }

    const validGrids: GridSize[] = [3, 5, 7];
    const validRadii: RadiusKm[] = [2, 5, 10];
    const safeGridSize: GridSize = validGrids.includes(gridSize) ? gridSize : 5;
    const safeRadiusKm: RadiusKm = validRadii.includes(radiusKm) ? radiusKm : 5;

    const runScanForTarget = async (
      userId: string | null,
      business: ReturnType<typeof getDemoBusinessProfile>
    ) => {
      const quota = checkQuotaAvailability(business.id, 'geogrid', 1);
      if (!quota.allowed) {
        res.status(402).json({
          error: quota.message,
          quotaExceeded: true,
          quotaType: 'geogrid',
          used: quota.used,
          limit: quota.limit,
        });
        return;
      }

      const customTrades = userId ? getCustomTradesForUser(userId) : [];
      const trade = getTradeById(business.metierId, customTrades);
      const existingScans = getVisibilityScansForBusiness(business.id);

      const scan = await executeVisibilityScan({
        business,
        trade,
        keyword: keyword.trim(),
        gridSize: safeGridSize,
        radiusKm: safeRadiusKm,
        previousScanCount: existingScans.length,
      });

      const saved = saveVisibilityScan(userId, business.id, scan);
      incrementUsageCounter(business.id, 'geogridScansUsed', 1);
      res.status(201).json({
        scan,
        scans: saved.scans,
        business: saved.updatedBusiness,
      });
    };

    if (isDemoBusinessId(businessId)) {
      const baseDemo = getDemoBusinessProfile(businessId);
      const demoBusiness = {
        ...baseDemo,
        ...(typeof demoOverrides?.nomEntreprise === 'string' && demoOverrides.nomEntreprise.trim()
          ? { nomEntreprise: demoOverrides.nomEntreprise.trim() }
          : {}),
        ...(typeof demoOverrides?.ville === 'string' && demoOverrides.ville.trim()
          ? { ville: demoOverrides.ville.trim() }
          : {}),
        ...(typeof demoOverrides?.metierId === 'string' && demoOverrides.metierId.trim()
          ? { metierId: demoOverrides.metierId.trim() }
          : {}),
      };
      await runScanForTarget(null, demoBusiness);
      return;
    }

    // Route protégée pour les comptes utilisateurs
    requireAuth(req, res, async () => {
      const business = getBusinessForUser(req.authUser!.id, businessId);
      if (!business) {
        res.status(404).json({ error: 'Entreprise introuvable.' });
        return;
      }
      await runScanForTarget(req.authUser!.id, business);
    });
  });

  // --- Étape 3 : Module Avis (Demandes, Anti-répétition, CSV, QR/NFC, Réponses IA) ---
  app.get('/api/reviews/customers/:businessId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    resolveBusinessAccess(req, res, businessId, (_userId, business) => {
      const data = getReviewCustomersAndRequests(business.id);
      res.json({
        ...data,
        cooldownDays: business.cooldownDays ?? 45,
        slug: business.slug || 'mon-entreprise',
      });
    });
  });

  app.post('/api/reviews/customers/:businessId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    const { firstName, phone, email, channel, messageText, hasCustomImage } = req.body ?? {};
    if (typeof firstName !== 'string' || firstName.trim().length < 1) {
      res.status(400).json({ error: 'Le prénom du client est requis.' });
      return;
    }
    const validChannels: ReviewChannel[] = ['whatsapp', 'email', 'sms'];
    const safeChannel: ReviewChannel = validChannels.includes(channel) ? channel : 'whatsapp';

    resolveBusinessAccess(req, res, businessId, (_userId, business) => {
      const quota = checkQuotaAvailability(business.id, 'reviews', 1);
      if (!quota.allowed) {
        res.status(402).json({
          error: quota.message,
          quotaExceeded: true,
          quotaType: 'reviews',
          used: quota.used,
          limit: quota.limit,
        });
        return;
      }

      const result = createManualReviewRequest(business, {
        firstName,
        phone: typeof phone === 'string' ? phone : undefined,
        email: typeof email === 'string' ? email : undefined,
        channel: safeChannel,
        messageText: typeof messageText === 'string' ? messageText : '',
        hasCustomImage: Boolean(hasCustomImage),
      });

      if (result.blocked) {
        res.status(409).json({
          blocked: true,
          error: `Ce client a déjà été sollicité récemment (protection anti-répétition ${result.cooldownDays} jours · encore ${result.daysRemaining} j).`,
          daysRemaining: result.daysRemaining,
          cooldownDays: result.cooldownDays,
          customer: result.existingCustomer,
          customers: result.customers,
          requests: result.requests,
        });
        return;
      }

      incrementUsageCounter(business.id, 'reviewRequestsUsed', 1);
      res.status(201).json({
        blocked: false,
        customer: result.customer,
        request: result.request,
        customers: result.customers,
        requests: result.requests,
      });
    });
  });

  app.patch('/api/reviews/customers/:businessId/:customerId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    const customerId = String(req.params.customerId);
    const { status } = req.body ?? {};
    const validStatuses: ReviewCustomerStatus[] = [
      'queued',
      'sent',
      'reminded',
      'reviewed',
      'blocked_cooldown',
    ];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: 'Statut client invalide.' });
      return;
    }

    resolveBusinessAccess(req, res, businessId, () => {
      const customers = updateReviewCustomerStatus(businessId, customerId, status);
      if (!customers) {
        res.status(404).json({ error: 'Contact introuvable.' });
        return;
      }
      res.json({ customers });
    });
  });

  app.post('/api/reviews/import-csv/:businessId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    const { contacts } = req.body ?? {};
    if (!Array.isArray(contacts) || contacts.length === 0) {
      res.status(400).json({ error: 'Aucun contact valide à importer.' });
      return;
    }

    const sanitizedRows = contacts
      .slice(0, 500)
      .filter((c): c is Record<string, unknown> => Boolean(c) && typeof c === 'object')
      .map((c) => ({
        firstName: typeof c.firstName === 'string' ? c.firstName : '',
        phone: typeof c.phone === 'string' ? c.phone : undefined,
        email: typeof c.email === 'string' ? c.email : undefined,
      }))
      .filter((c) => c.firstName.trim().length > 0);

    if (sanitizedRows.length === 0) {
      res.status(400).json({ error: 'Chaque ligne doit contenir au moins un prénom.' });
      return;
    }

    resolveBusinessAccess(req, res, businessId, (_userId, business) => {
      const result = importCsvCustomersForBusiness(business, sanitizedRows);
      res.status(201).json(result);
    });
  });

  app.post('/api/reviews/process-batch/:businessId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    const { dailyLimit } = req.body ?? {};
    const safeLimit: 5 | 10 | 20 =
      dailyLimit === 5 || dailyLimit === 10 || dailyLimit === 20 ? dailyLimit : 10;

    resolveBusinessAccess(req, res, businessId, (_userId, business) => {
      const quota = checkQuotaAvailability(business.id, 'reviews', 1);
      if (!quota.allowed) {
        res.status(402).json({
          error: quota.message,
          quotaExceeded: true,
          quotaType: 'reviews',
          used: quota.used,
          limit: quota.limit,
        });
        return;
      }
      const remaining = Math.max(0, quota.limit - quota.used);
      const effectiveLimit = Math.min(safeLimit, remaining);
      const result = processDailyCsvBatchForBusiness(business, effectiveLimit as 5 | 10 | 20);
      if (result.processedCustomers.length > 0) {
        incrementUsageCounter(business.id, 'reviewRequestsUsed', result.processedCustomers.length);
      }
      res.json(result);
    });
  });

  app.post('/api/reviews/demo-settings/:businessId', (req, res) => {
    const businessId = String(req.params.businessId);
    if (!isDemoBusinessId(businessId)) {
      res.status(403).json({ error: 'Action réservée à l’aperçu démo.' });
      return;
    }
    const { googleReviewUrl, teamPhotoData, cooldownDays, whatsappNumber, telephone } = req.body ?? {};
    const updated = updateDemoBusinessOverrides(businessId, {
      ...(typeof googleReviewUrl === 'string' ? { googleReviewUrl } : {}),
      ...(teamPhotoData !== undefined && isValidTeamPhotoData(teamPhotoData)
        ? { teamPhotoData: teamPhotoData || undefined }
        : {}),
      ...(typeof cooldownDays === 'number' && cooldownDays >= 1 && cooldownDays <= 180
        ? { cooldownDays: Math.round(cooldownDays) }
        : {}),
      ...(typeof whatsappNumber === 'string' ? { whatsappNumber } : {}),
      ...(typeof telephone === 'string' ? { telephone } : {}),
    });
    res.json({ business: updated });
  });

  app.get('/api/reviews/list/:businessId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    resolveBusinessAccess(req, res, businessId, (userId, business) => {
      const reviews = getReviewsForBusiness(business, userId);
      res.json({ reviews });
    });
  });

  app.post('/api/reviews/list/:businessId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    const { authorName, rating, comment } = req.body ?? {};
    if (typeof authorName !== 'string' || authorName.trim().length < 2) {
      res.status(400).json({ error: 'Le nom du client est requis.' });
      return;
    }
    resolveBusinessAccess(req, res, businessId, () => {
      const reviews = addReviewForBusiness(businessId, {
        authorName,
        rating: typeof rating === 'number' ? rating : 5,
        comment: typeof comment === 'string' ? comment : '',
      });
      res.status(201).json({ reviews });
    });
  });

  app.post('/api/reviews/:reviewId/generate-reply', async (req: AuthenticatedRequest, res) => {
    const reviewId = String(req.params.reviewId);
    const found = findReviewRecord(reviewId);
    if (!found) {
      res.status(404).json({ error: 'Avis introuvable.' });
      return;
    }

    resolveBusinessAccess(req, res, found.businessId, async (userId, business) => {
      try {
        const customTrades = userId ? getCustomTradesForUser(userId) : [];
        const trade = getTradeById(business.metierId, customTrades);
        const generated = await generateReviewReplyDraft({
          review: found.review,
          businessName: business.nomEntreprise,
          trade,
          city: business.ville,
        });
        const updatedReview = saveReviewAiDraft(found.businessId, reviewId, generated.reply);
        res.json({
          reply: generated.reply,
          usedGemini: generated.usedGemini,
          review: updatedReview,
        });
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Erreur lors de la rédaction avec l’IA.';
        res.status(502).json({ error: message });
      }
    });
  });

  app.post('/api/reviews/:reviewId/publish-reply', (req: AuthenticatedRequest, res) => {
    const reviewId = String(req.params.reviewId);
    const found = findReviewRecord(reviewId);
    if (!found) {
      res.status(404).json({ error: 'Avis introuvable.' });
      return;
    }
    const { finalReply, status } = req.body ?? {};
    const validStatuses: BusinessReviewStatus[] = ['pending', 'replied', 'deleted_by_google'];
    const safeStatus = validStatuses.includes(status) ? status : undefined;

    resolveBusinessAccess(req, res, found.businessId, () => {
      const saved = publishReviewReplyOrStatus(found.businessId, reviewId, {
        finalReply: typeof finalReply === 'string' ? finalReply : undefined,
        status: safeStatus,
      });
      if (!saved) {
        res.status(404).json({ error: 'Avis introuvable.' });
        return;
      }
      res.json(saved);
    });
  });

  // --- Routes publiques de collecte QR / NFC (sans connexion) ---
  app.get('/api/public/review-page/:slug', (req, res) => {
    const slug = String(req.params.slug);
    const page = getPublicReviewPageBySlug(slug);
    if (!page) {
      res.status(404).json({ error: 'Entreprise introuvable.' });
      return;
    }
    res.json({ page });
  });

  app.post('/api/public/review-event/:slug', (req, res) => {
    const slug = String(req.params.slug);
    const { source } = req.body ?? {};
    const validSources: QrNfcSource[] = ['qr', 'nfc', 'direct'];
    const safeSource: QrNfcSource = validSources.includes(source) ? source : 'direct';
    const stats = recordPublicReviewEventBySlug(slug, safeSource);
    if (!stats) {
      res.status(404).json({ error: 'Entreprise introuvable.' });
      return;
    }
    res.status(201).json({ stats });
  });

  // --- Étape 4 : Automatisation des relances, Worker & File d'attente ---
  app.get('/api/automation/:businessId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    resolveBusinessAccess(req, res, businessId, () => {
      const settings = getAutomationSettings(businessId);
      const queue = getMessageQueueForBusiness(businessId);
      const { customers } = getReviewCustomersAndRequests(businessId);
      res.json({ settings, queue, customers });
    });
  });

  app.patch('/api/automation/:businessId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    const body = req.body ?? {};
    resolveBusinessAccess(req, res, businessId, () => {
      const settings = updateAutomationSettings(businessId, {
        ...(typeof body.whatsappEnabled === 'boolean' ? { whatsappEnabled: body.whatsappEnabled } : {}),
        ...(typeof body.emailEnabled === 'boolean' ? { emailEnabled: body.emailEnabled } : {}),
        ...(typeof body.autoFollowupEnabled === 'boolean'
          ? { autoFollowupEnabled: body.autoFollowupEnabled }
          : {}),
        ...(typeof body.followup1Days === 'number' ? { followup1Days: body.followup1Days } : {}),
        ...(typeof body.followup2Days === 'number' ? { followup2Days: body.followup2Days } : {}),
        ...(body.dailyCsvQuota === 5 || body.dailyCsvQuota === 10 || body.dailyCsvQuota === 20
          ? { dailyCsvQuota: body.dailyCsvQuota }
          : {}),
        ...(typeof body.mondayPhotoReminderEnabled === 'boolean'
          ? { mondayPhotoReminderEnabled: body.mondayPhotoReminderEnabled }
          : {}),
      });
      res.json({ settings });
    });
  });

  app.post('/api/cron/process', async (req: AuthenticatedRequest, res) => {
    const { businessId, simulateNow } = req.body ?? {};
    if (typeof businessId === 'string' && businessId.trim()) {
      resolveBusinessAccess(req, res, businessId, async () => {
        const result = await processMessageQueue({
          businessId,
          simulateNow: Boolean(simulateNow),
        });
        const { customers } = getReviewCustomersAndRequests(businessId);
        res.json({ ...result, customers });
      });
      return;
    }

    const cronSecret = process.env['CRON_SECRET']?.trim();
    const providedSecret =
      (typeof req.headers['x-cron-secret'] === 'string' ? req.headers['x-cron-secret'] : '') ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.slice('Bearer '.length).trim()
        : '');

    if (cronSecret && providedSecret === cronSecret) {
      const result = await processMessageQueue({ simulateNow: Boolean(simulateNow) });
      res.json(result);
      return;
    }

    const adminSession = await resolveAdminSession(req);
    if (adminSession) {
      const result = await processMessageQueue({ simulateNow: Boolean(simulateNow) });
      res.json(result);
      return;
    }

    requireAuth(req, res, async () => {
      const result = await processMessageQueue({ simulateNow: false });
      res.json(result);
    });
  });

  // --- Étape 4 : Assistant Photos & Publications Google ---
  app.get('/api/posts/:businessId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    resolveBusinessAccess(req, res, businessId, () => {
      const posts = getGooglePostsForBusiness(businessId);
      res.json({ posts });
    });
  });

  app.post('/api/posts/analyze-photo', (req: AuthenticatedRequest, res) => {
    const { businessId, source, imageData, noteHint } = req.body ?? {};
    if (typeof businessId !== 'string' || !businessId.trim()) {
      res.status(400).json({ error: 'Identifiant d’entreprise requis.' });
      return;
    }
    const validSources: GooglePostSource[] = ['whatsapp_photo', 'manual_upload', 'ai_weekly'];
    const safeSource: GooglePostSource = validSources.includes(source) ? source : 'manual_upload';
    const safeImage =
      typeof imageData === 'string' && imageData.trim() && isValidTeamPhotoData(imageData)
        ? imageData
        : undefined;

    resolveBusinessAccess(req, res, businessId, async (userId, business) => {
      try {
        const customTrades = userId ? getCustomTradesForUser(userId) : [];
        const trade = getTradeById(business.metierId, customTrades);
        const aiResult = await analyzePostOrGenerateWeeklyWithAi({
          businessName: business.nomEntreprise,
          trade,
          city: business.ville,
          source: safeSource,
          imageDataUrl: safeImage,
          noteHint: typeof noteHint === 'string' ? noteHint : undefined,
        });

        const saved = createGooglePostDraft(businessId, {
          source: safeSource,
          title: aiResult.title,
          caption: aiResult.caption,
          imageData: safeImage,
          qualityScore: aiResult.qualityScore,
          qualityFeedback: aiResult.qualityFeedback,
          status: 'draft',
        });

        res.status(201).json({
          ...saved,
          usedGemini: aiResult.usedGemini,
        });
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Erreur lors de l’analyse IA de la photo.';
        res.status(502).json({ error: message });
      }
    });
  });

  app.patch('/api/posts/:businessId/:postId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    const postId = String(req.params.postId);
    const { title, caption, status, scheduledFor } = req.body ?? {};
    const validStatuses: GooglePostStatus[] = ['draft', 'scheduled', 'published'];
    const safeStatus = validStatuses.includes(status) ? status : undefined;

    resolveBusinessAccess(req, res, businessId, () => {
      const updated = updateGooglePostDraft(businessId, postId, {
        ...(typeof title === 'string' ? { title } : {}),
        ...(typeof caption === 'string' ? { caption } : {}),
        ...(safeStatus ? { status: safeStatus } : {}),
        ...(typeof scheduledFor === 'string' ? { scheduledFor } : {}),
      });
      if (!updated) {
        res.status(404).json({ error: 'Publication introuvable.' });
        return;
      }
      res.json(updated);
    });
  });

  // --- Étape 4 : Webhooks WhatsApp Cloud API (Meta Graph) ---
  app.get('/api/webhooks/whatsapp', (req, res) => {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const expectedToken = process.env['WHATSAPP_VERIFY_TOKEN']?.trim();

    if (
      mode === 'subscribe' &&
      typeof token === 'string' &&
      typeof challenge === 'string' &&
      expectedToken
    ) {
      const a = Buffer.from(token);
      const b = Buffer.from(expectedToken);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        res.status(200).type('text/plain').send(challenge);
        return;
      }
    }
    res.status(403).json({ error: 'Jeton de vérification WhatsApp invalide.' });
  });

  app.post('/api/webhooks/whatsapp', (req, res) => {
    try {
      const entry = req.body?.entry?.[0];
      const change = entry?.changes?.[0]?.value;
      const incomingMsg = change?.messages?.[0];
      const senderPhone = typeof incomingMsg?.from === 'string' ? incomingMsg.from : '';
      const msgCaption =
        typeof incomingMsg?.image?.caption === 'string'
          ? incomingMsg.image.caption
          : typeof incomingMsg?.text?.body === 'string'
            ? incomingMsg.text.body
            : '';

      if (senderPhone) {
        const matched = findBusinessBySenderPhone(senderPhone);
        if (matched) {
          createGooglePostDraft(matched.profile.id, {
            source: 'whatsapp_photo',
            title: `Photo WhatsApp reçue · ${matched.profile.nomEntreprise}`,
            caption:
              msgCaption.trim() ||
              `Nouvelle réalisation partagée depuis le terrain par ${matched.profile.nomEntreprise} à ${matched.profile.ville}.`,
            qualityScore: 8,
            qualityFeedback:
              'Photo reçue depuis WhatsApp ! Ouvrez l’onglet Visibilité > Photos & Actualités Google pour la valider.',
            status: 'draft',
          });
        }
      }
    } catch {
      // Toujours accuser réception auprès de Meta
    }
    res.status(200).json({ received: true });
  });

  // --- Étape 5 : Mini-Site Vitrine, ROI, Devis, llms.txt & Visibilité IA ---

  function getRequestBaseUrl(req: Request): string {
    const appUrl = process.env['APP_URL']?.trim();
    if (appUrl && appUrl !== 'MY_APP_URL') return appUrl;
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.get('host') || `localhost:${PORT}`;
    return `${String(proto).split(',')[0]}://${host}`;
  }

  app.get('/api/minisite/:businessId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    resolveBusinessAccess(req, res, businessId, (userId, business) => {
      const customTrades = userId ? getCustomTradesForUser(userId) : [];
      const trade = getTradeById(business.metierId, customTrades);
      const site = getOrCreateMiniSite(business, userId);
      const reviews = getReviewsForBusiness(business, userId);
      const baseUrl = getRequestBaseUrl(req);
      res.json({
        site,
        slug: business.slug || 'mon-entreprise',
        jsonLd: buildMiniSiteJsonLd(business, trade, site, reviews, baseUrl),
        llmsTxt: buildMiniSiteLlmsTxt(business, trade, site, baseUrl),
        roiSummary: getRoiSummaryForBusiness(business.id),
      });
    });
  });

  app.put('/api/minisite/:businessId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    resolveBusinessAccess(req, res, businessId, (userId, business) => {
      const body = req.body ?? {};
      const site = updateMiniSiteConfig(business, userId, {
        isPublished: typeof body.isPublished === 'boolean' ? body.isPublished : undefined,
        themeStyle: body.themeStyle,
        primaryColor: body.primaryColor,
        headline: body.headline,
        aboutText: body.aboutText,
        services: body.services,
        serviceAreasText: body.serviceAreasText,
        gallery: body.gallery,
        faq: body.faq,
      });
      const customTrades = userId ? getCustomTradesForUser(userId) : [];
      const trade = getTradeById(business.metierId, customTrades);
      const reviews = getReviewsForBusiness(business, userId);
      const baseUrl = getRequestBaseUrl(req);
      res.json({
        site,
        slug: business.slug || 'mon-entreprise',
        jsonLd: buildMiniSiteJsonLd(business, trade, site, reviews, baseUrl),
        llmsTxt: buildMiniSiteLlmsTxt(business, trade, site, baseUrl),
      });
    });
  });

  app.post('/api/minisite/:businessId/generate', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    resolveBusinessAccess(req, res, businessId, async (userId, business) => {
      const customTrades = userId ? getCustomTradesForUser(userId) : [];
      const trade = getTradeById(business.metierId, customTrades);
      const reviews = getReviewsForBusiness(business, userId);

      try {
        const generated = await generateMiniSiteWithAi({
          profile: business,
          trade,
          reviews,
        });
        const site = updateMiniSiteConfig(business, userId, {
          headline: generated.headline,
          aboutText: generated.aboutText,
          services: generated.services,
          serviceAreasText: generated.serviceAreasText,
          faq: generated.faq,
        });
        const baseUrl = getRequestBaseUrl(req);
        res.json({
          site,
          usedGemini: generated.usedGemini,
          jsonLd: buildMiniSiteJsonLd(business, trade, site, reviews, baseUrl),
          llmsTxt: buildMiniSiteLlmsTxt(business, trade, site, baseUrl),
        });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Erreur lors de la génération automatique du Mini-Site.';
        res.status(502).json({ error: msg });
      }
    });
  });

  // Routes publiques du Mini-Site (/api/public/site/:slug & /site/:slug/llms.txt)
  app.get('/site/:slug/llms.txt', (req, res) => {
    const slug = String(req.params.slug);
    const baseUrl = getRequestBaseUrl(req);
    const data = getPublicMiniSiteBySlug(slug, baseUrl, { wantsPreview: false });
    if (!data) {
      res.status(404).type('text/plain; charset=utf-8').send('Mini-Site introuvable ou hors ligne.\n');
      return;
    }
    res.status(200).type('text/plain; charset=utf-8').send(data.llmsTxt);
  });

  app.get('/api/public/site/:slug', (req, res) => {
    const slug = String(req.params.slug);
    const baseUrl = getRequestBaseUrl(req);
    const token = extractSessionToken(req);
    const authUser = token ? verifySessionToken(token) : null;

    const data = getPublicMiniSiteBySlug(slug, baseUrl, {
      wantsPreview: req.query.preview === '1',
      viewerUserId: authUser?.id ?? null,
    });
    if (!data) {
      res.status(404).json({ error: 'Mini-Site introuvable ou temporairement hors ligne.' });
      return;
    }
    res.json({ page: data });
  });

  app.post('/api/public/site/:slug/track', (req, res) => {
    const slug = String(req.params.slug);
    const { eventType, trafficSource } = req.body ?? {};
    const validTypes: RoiEventType[] = ['page_view', 'call_click', 'whatsapp_click', 'quote_submit'];
    const validSources: RoiTrafficSource[] = ['mini_site', 'google_utm', 'qr'];

    const safeType: RoiEventType = validTypes.includes(eventType) ? eventType : 'page_view';
    const safeSource: RoiTrafficSource = validSources.includes(trafficSource)
      ? trafficSource
      : 'mini_site';

    const event = recordRoiEventBySlug(slug, safeType, safeSource);
    if (!event) {
      res.status(404).json({ error: 'Mini-Site introuvable.' });
      return;
    }
    res.status(201).json({ event });
  });

  app.post('/api/public/site/:slug/quote', (req, res) => {
    const slug = String(req.params.slug);
    const { clientName, clientPhone, description, trafficSource } = req.body ?? {};
    if (
      typeof clientName !== 'string' ||
      clientName.trim().length < 2 ||
      typeof clientPhone !== 'string' ||
      clientPhone.trim().length < 6
    ) {
      res.status(400).json({ error: 'Veuillez indiquer votre nom et votre numéro de téléphone.' });
      return;
    }

    const validSources: RoiTrafficSource[] = ['mini_site', 'google_utm', 'qr'];
    const safeSource: RoiTrafficSource = validSources.includes(trafficSource)
      ? trafficSource
      : 'mini_site';

    const created = createQuoteLeadBySlug(slug, {
      clientName,
      clientPhone,
      description: typeof description === 'string' ? description : '',
      trafficSource: safeSource,
    });
    if (!created) {
      res.status(404).json({ error: 'Mini-Site introuvable.' });
      return;
    }
    res.status(201).json(created);
  });

  // Routes ROI & Devis (protégées)
  app.get('/api/roi/:businessId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    resolveBusinessAccess(req, res, businessId, () => {
      res.json(getRoiSummaryForBusiness(businessId));
    });
  });

  app.patch('/api/roi/leads/:leadId', (req: AuthenticatedRequest, res) => {
    const leadId = String(req.params.leadId);
    const { status } = req.body ?? {};
    const validStatuses: QuoteLeadStatus[] = ['new', 'contacted'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: 'Statut de demande invalide.' });
      return;
    }

    const businessId = findLeadBusinessId(leadId);
    if (!businessId) {
      res.status(404).json({ error: 'Demande de devis introuvable.' });
      return;
    }

    resolveBusinessAccess(req, res, businessId, () => {
      const updated = updateQuoteLeadStatus(businessId, leadId, status);
      if (!updated) {
        res.status(404).json({ error: 'Demande de devis introuvable.' });
        return;
      }
      res.json({
        lead: updated,
        roiSummary: getRoiSummaryForBusiness(businessId),
      });
    });
  });

  // Routes Visibilité dans les IA (ChatGPT, Gemini, Perplexity)
  app.get('/api/ai-visibility/:businessId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    resolveBusinessAccess(req, res, businessId, () => {
      res.json({ checks: getAiVisibilityChecksForBusiness(businessId) });
    });
  });

  app.post('/api/ai-visibility/:businessId/check', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    resolveBusinessAccess(req, res, businessId, async (userId, business) => {
      const customTrades = userId ? getCustomTradesForUser(userId) : [];
      const trade = getTradeById(business.metierId, customTrades);
      const site = getOrCreateMiniSite(business, userId);

      const check = await runAiVisibilityCheck({
        profile: business,
        trade,
        site,
      });
      const checks = saveAiVisibilityCheck(business.id, check);
      incrementUsageCounter(business.id, 'aiChecksUsed', 1);
      res.status(201).json({ check, checks });
    });
  });

  // --- Étape 6 : Abonnements, Quotas & Facturation Stripe ---
  app.get('/api/billing/status/:businessId', (req: AuthenticatedRequest, res) => {
    const businessId = String(req.params.businessId);
    resolveBusinessAccess(req, res, businessId, () => {
      res.json(getBillingStatusForBusiness(businessId));
    });
  });

  app.post('/api/billing/checkout', (req: AuthenticatedRequest, res) => {
    const { businessId, plan, billingCycle, currency } = req.body ?? {};
    if (typeof businessId !== 'string' || !businessId.trim()) {
      res.status(400).json({ error: 'Identifiant d’entreprise requis.' });
      return;
    }
    const validPlans: Array<Exclude<SubscriptionPlan, 'trial'>> = ['essentiel', 'autopilote'];
    const safePlan: Exclude<SubscriptionPlan, 'trial'> = validPlans.includes(plan)
      ? plan
      : 'autopilote';
    const safeCycle: BillingCycle = billingCycle === 'yearly' ? 'yearly' : 'monthly';
    const validCurrencies: BillingCurrency[] = ['EUR', 'MAD', 'USD'];
    const safeCurrency: BillingCurrency = validCurrencies.includes(currency) ? currency : 'EUR';

    resolveBusinessAccess(req, res, businessId, async () => {
      const stripeKey = process.env['STRIPE_SECRET_KEY']?.trim();
      if (!stripeKey) {
        const billing = activateSubscriptionPlan({
          businessId,
          plan: safePlan,
          billingCycle: safeCycle,
          status: 'active',
        });
        res.json({
          mode: 'simulated',
          message: 'Mode Test Stripe actif : forfait activé instantanément',
          billing,
        });
        return;
      }

      try {
        const baseUrl = getRequestBaseUrl(req);
        const priceEnvKey =
          safePlan === 'autopilote'
            ? safeCycle === 'yearly'
              ? 'STRIPE_PRICE_AUTOPILOTE_YEARLY'
              : 'STRIPE_PRICE_AUTOPILOTE_MONTHLY'
            : safeCycle === 'yearly'
              ? 'STRIPE_PRICE_ESSENTIEL_YEARLY'
              : 'STRIPE_PRICE_ESSENTIEL_MONTHLY';
        const configuredPriceId = process.env[priceEnvKey]?.trim();

        const eurUnitCents =
          safePlan === 'autopilote'
            ? safeCycle === 'yearly'
              ? 49 * 12 * 100
              : 59 * 100
            : safeCycle === 'yearly'
              ? 24 * 12 * 100
              : 29 * 100;
        const unitAmount =
          safeCurrency === 'MAD' ? eurUnitCents * 10 : eurUnitCents;

        const form = new URLSearchParams();
        form.set('mode', 'subscription');
        form.set('success_url', `${baseUrl}/app?billing=success&plan=${safePlan}`);
        form.set('cancel_url', `${baseUrl}/app?billing=canceled`);
        form.set('metadata[business_id]', businessId);
        form.set('metadata[plan]', safePlan);
        form.set('metadata[billing_cycle]', safeCycle);
        form.set('subscription_data[metadata][business_id]', businessId);
        form.set('subscription_data[metadata][plan]', safePlan);
        form.set('subscription_data[metadata][billing_cycle]', safeCycle);

        if (configuredPriceId) {
          form.set('line_items[0][price]', configuredPriceId);
          form.set('line_items[0][quantity]', '1');
        } else {
          form.set('line_items[0][quantity]', '1');
          form.set('line_items[0][price_data][currency]', safeCurrency.toLowerCase());
          form.set('line_items[0][price_data][unit_amount]', String(unitAmount));
          form.set(
            'line_items[0][price_data][recurring][interval]',
            safeCycle === 'yearly' ? 'year' : 'month'
          );
          form.set(
            'line_items[0][price_data][product_data][name]',
            `Business Pro Local — Forfait ${safePlan === 'autopilote' ? 'Autopilote' : 'Essentiel'}`
          );
        }

        const stripeResp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        });

        const sessionData = (await stripeResp.json()) as {
          url?: string;
          error?: { message?: string };
        };

        if (!stripeResp.ok || !sessionData.url) {
          res.status(502).json({
            error:
              sessionData.error?.message ||
              'Impossible de créer la session de paiement Stripe.',
          });
          return;
        }

        res.json({
          mode: 'stripe',
          checkoutUrl: sessionData.url,
        });
      } catch {
        res.status(502).json({ error: 'Erreur de connexion au service Stripe.' });
      }
    });
  });

  app.post('/api/billing/portal', (req: AuthenticatedRequest, res) => {
    const { businessId } = req.body ?? {};
    if (typeof businessId !== 'string' || !businessId.trim()) {
      res.status(400).json({ error: 'Identifiant d’entreprise requis.' });
      return;
    }

    resolveBusinessAccess(req, res, businessId, async () => {
      const status = getBillingStatusForBusiness(businessId);
      const stripeKey = process.env['STRIPE_SECRET_KEY']?.trim();
      const stripeCustomerId = status.subscription.stripeCustomerId;

      if (!stripeKey || !stripeCustomerId) {
        res.json(getBillingPortalPreview(businessId));
        return;
      }

      try {
        const baseUrl = getRequestBaseUrl(req);
        const form = new URLSearchParams();
        form.set('customer', stripeCustomerId);
        form.set('return_url', `${baseUrl}/app`);

        const portalResp = await fetch('https://api.stripe.com/v1/billing_portal/sessions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeKey}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
        });

        const portalData = (await portalResp.json()) as {
          url?: string;
          error?: { message?: string };
        };

        if (!portalResp.ok || !portalData.url) {
          res.json(getBillingPortalPreview(businessId));
          return;
        }

        res.json({
          mode: 'stripe',
          portalUrl: portalData.url,
        });
      } catch {
        res.json(getBillingPortalPreview(businessId));
      }
    });
  });

  app.post('/api/webhooks/stripe', (req: Request, res: Response) => {
    const webhookSecret = process.env['STRIPE_WEBHOOK_SECRET']?.trim();
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;

    if (webhookSecret) {
      const sigHeader = req.headers['stripe-signature'];
      if (typeof sigHeader !== 'string' || !rawBody) {
        res.status(400).json({ error: 'Signature Stripe manquante.' });
        return;
      }

      const parts = sigHeader.split(',').reduce<Record<string, string>>((acc, item) => {
        const [k, v] = item.split('=');
        if (k && v) acc[k.trim()] = v.trim();
        return acc;
      }, {});

      const timestamp = parts['t'];
      const v1Sig = parts['v1'];
      if (!timestamp || !v1Sig) {
        res.status(400).json({ error: 'En-tête Stripe-Signature invalide.' });
        return;
      }

      const tsNum = Number(timestamp);
      if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 300) {
        res.status(400).json({ error: 'Signature Stripe expirée.' });
        return;
      }

      const expectedHmac = crypto
        .createHmac('sha256', webhookSecret)
        .update(`${timestamp}.${rawBody.toString('utf8')}`)
        .digest('hex');

      const sigBuf = Buffer.from(v1Sig, 'utf8');
      const expectedBuf = Buffer.from(expectedHmac, 'utf8');
      if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
        res.status(400).json({ error: 'Signature Stripe non valide.' });
        return;
      }
    }

    const event = req.body as {
      type?: string;
      data?: {
        object?: {
          id?: string;
          customer?: string;
          subscription?: string;
          status?: string;
          metadata?: {
            business_id?: string;
            plan?: string;
            billing_cycle?: string;
          };
        };
      };
    };

    const obj = event?.data?.object;
    if (obj) {
      const metaPlan =
        obj.metadata?.plan === 'essentiel' || obj.metadata?.plan === 'autopilote'
          ? obj.metadata.plan
          : undefined;
      const metaCycle: BillingCycle | undefined =
        obj.metadata?.billing_cycle === 'yearly'
          ? 'yearly'
          : obj.metadata?.billing_cycle === 'monthly'
            ? 'monthly'
            : undefined;
      const businessId = obj.metadata?.business_id;
      const customerId = typeof obj.customer === 'string' ? obj.customer : undefined;
      const subscriptionId =
        typeof obj.subscription === 'string'
          ? obj.subscription
          : event.type?.startsWith('customer.subscription.')
            ? obj.id
            : undefined;

      if (event.type === 'checkout.session.completed' && businessId && metaPlan) {
        activateSubscriptionPlan({
          businessId,
          plan: metaPlan,
          billingCycle: metaCycle ?? 'monthly',
          status: 'active',
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscriptionId,
        });
      } else if (event.type === 'invoice.payment_succeeded') {
        updateSubscriptionFromStripeWebhook({
          businessId,
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscriptionId,
          plan: metaPlan,
          billingCycle: metaCycle,
          status: 'active',
        });
      } else if (event.type === 'invoice.payment_failed') {
        updateSubscriptionFromStripeWebhook({
          businessId,
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscriptionId,
          status: 'past_due',
        });
      } else if (event.type === 'customer.subscription.deleted') {
        updateSubscriptionFromStripeWebhook({
          businessId,
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscriptionId,
          status: 'canceled',
        });
      } else if (event.type === 'customer.subscription.updated') {
        const mappedStatus =
          obj.status === 'active'
            ? 'active'
            : obj.status === 'trialing'
              ? 'trialing'
              : obj.status === 'past_due'
                ? 'past_due'
                : 'canceled';
        updateSubscriptionFromStripeWebhook({
          businessId,
          stripeCustomerId: customerId,
          stripeSubscriptionId: subscriptionId,
          plan: metaPlan,
          billingCycle: metaCycle,
          status: mappedStatus,
        });
      }
    }

    res.json({ received: true });
  });

  // --- Étape 7 : Espace Fondateur Privé (/api/admin/*) ---

  app.get('/api/admin/auth/status', async (req, res) => {
    const cfg = getAdminSecurityConfig();
    const session = await resolveAdminSession(req);
    res.json({
      adminEmailsConfigured: cfg.adminEmailsConfigured,
      adminPinEnvConfigured: cfg.adminPinEnvConfigured,
      authorized: Boolean(session),
      mode: cfg.adminEmailsConfigured ? 'email_allowlist' : 'pin_preview',
      adminEmail: session?.email,
      warning: cfg.adminEmailsConfigured
        ? null
        : 'ATTENTION : ADMIN_EMAILS n’est pas encore défini. Définissez ADMIN_EMAILS sur votre serveur avant la mise en production.',
    });
  });

  app.post('/api/admin/auth/unlock', (req, res) => {
    const cfg = getAdminSecurityConfig();
    if (cfg.adminEmailsConfigured) {
      res.status(403).json({
        error: 'Le mode PIN est désactivé car ADMIN_EMAILS est configuré. Connectez-vous avec votre e-mail autorisé.',
      });
      return;
    }

    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const expectedPin = cfg.effectivePreviewPin || '';
    const pinBuf = Buffer.from(pin, 'utf8');
    const expectedBuf = Buffer.from(expectedPin, 'utf8');

    if (
      !pin ||
      pinBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(pinBuf, expectedBuf)
    ) {
      res.status(401).json({ error: 'Code PIN administrateur incorrect.' });
      return;
    }

    const token = issueAdminSessionToken('fondateur@apercu-local', 'pin_preview');
    res.json({
      token,
      authorized: true,
      mode: 'pin_preview',
      adminEmail: 'fondateur@apercu-local',
    });
  });

  app.post('/api/admin/auth/login', async (req, res) => {
    const { email, password, firebaseIdToken } = req.body ?? {};

    if (typeof firebaseIdToken === 'string' && firebaseIdToken.trim()) {
      const fbEmail = await verifyFirebaseIdTokenEmail(firebaseIdToken);
      if (!fbEmail) {
        res.status(401).json({ error: 'Jeton Firebase invalide ou expiré.' });
        return;
      }
      if (!isEmailInAdminAllowlist(fbEmail)) {
        res.status(403).json({ error: 'Cet e-mail ne figure pas dans ADMIN_EMAILS.' });
        return;
      }
      const token = issueAdminSessionToken(fbEmail, 'email_allowlist');
      res.json({ token, authorized: true, mode: 'email_allowlist', adminEmail: fbEmail });
      return;
    }

    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'E-mail et mot de passe requis.' });
      return;
    }

    try {
      const { user } = loginUser(email, password);
      if (!isEmailInAdminAllowlist(user.email)) {
        res.status(403).json({ error: 'Cet e-mail ne figure pas dans ADMIN_EMAILS.' });
        return;
      }
      const token = issueAdminSessionToken(user.email, 'email_allowlist');
      res.json({
        token,
        authorized: true,
        mode: 'email_allowlist',
        adminEmail: user.email,
      });
    } catch {
      res.status(401).json({ error: 'Identifiants administrateur invalides.' });
    }
  });

  app.post('/api/admin/auth/logout', (req, res) => {
    const token = extractAdminToken(req);
    if (token) revokeAdminSessionToken(token);
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAdmin, (_req, res) => {
    res.json(getAdminOverviewData());
  });

  app.patch('/api/admin/businesses/:id/plan', requireAdmin, (req, res) => {
    const businessId = String(req.params.id);
    const { plan, billingCycle, status, extendTrialDays } = req.body ?? {};
    const validPlans: SubscriptionPlan[] = ['trial', 'essentiel', 'autopilote'];
    const validStatuses: SubscriptionStatus[] = ['trialing', 'active', 'past_due', 'canceled'];

    const billing = adminUpdateBusinessPlan(businessId, {
      ...(validPlans.includes(plan) ? { plan } : {}),
      ...(billingCycle === 'monthly' || billingCycle === 'yearly' ? { billingCycle } : {}),
      ...(validStatuses.includes(status) ? { status } : {}),
      ...(typeof extendTrialDays === 'number' && extendTrialDays > 0
        ? { extendTrialDays: Math.min(365, Math.round(extendTrialDays)) }
        : {}),
    });

    if (!billing) {
      res.status(404).json({ error: 'Entreprise introuvable.' });
      return;
    }

    res.json({
      billing,
      overview: getAdminOverviewData(),
    });
  });

  app.post('/api/admin/prospects/search', requireAdmin, async (req, res) => {
    const { tradeId, city, noWebsiteOnly, under15Reviews, ratingUnder43 } = req.body ?? {};
    if (typeof city !== 'string' || city.trim().length < 2) {
      res.status(400).json({ error: 'Indiquez une ville pour lancer le scanner.' });
      return;
    }
    const result = await searchFounderProspects({
      tradeId: typeof tradeId === 'string' ? tradeId : 'menuisier',
      city,
      noWebsiteOnly: Boolean(noWebsiteOnly),
      under15Reviews: Boolean(under15Reviews),
      ratingUnder43: Boolean(ratingUnder43),
    });
    res.json(result);
  });

  app.get('/api/admin/prospects', requireAdmin, (_req, res) => {
    res.json({ prospects: getFounderProspects() });
  });

  app.post('/api/admin/prospects', requireAdmin, (req, res) => {
    const body = req.body ?? {};
    if (typeof body.businessName !== 'string' || body.businessName.trim().length < 2) {
      res.status(400).json({ error: 'Nom de l’entreprise requis.' });
      return;
    }
    if (typeof body.city !== 'string' || body.city.trim().length < 2) {
      res.status(400).json({ error: 'Ville requise.' });
      return;
    }
    const trade = getTradeById(typeof body.tradeId === 'string' ? body.tradeId : 'menuisier');
    const prospect = createOrUpdateFounderProspect({
      businessName: body.businessName,
      tradeId: trade.id,
      tradeName: typeof body.tradeName === 'string' && body.tradeName.trim() ? body.tradeName : trade.name,
      city: body.city,
      phone: typeof body.phone === 'string' ? body.phone : undefined,
      hasWebsite: Boolean(body.hasWebsite),
      websiteUrl: typeof body.websiteUrl === 'string' ? body.websiteUrl : undefined,
      googleRating: typeof body.googleRating === 'number' ? body.googleRating : 4.1,
      reviewCount: typeof body.reviewCount === 'number' ? body.reviewCount : 0,
      opportunityScore: typeof body.opportunityScore === 'number' ? body.opportunityScore : 60,
      pipelineStatus: body.pipelineStatus,
      notes: typeof body.notes === 'string' ? body.notes : undefined,
      isSimulated: Boolean(body.isSimulated),
    });

    res.status(201).json({
      prospect,
      prospects: getFounderProspects(),
    });
  });

  app.patch('/api/admin/prospects/:id', requireAdmin, async (req, res) => {
    const id = String(req.params.id);
    const existing = getFounderProspectById(id);
    if (!existing) {
      res.status(404).json({ error: 'Prospect introuvable.' });
      return;
    }

    const { pipelineStatus, notes, generatePitch } = req.body ?? {};
    let aiPitchScript: string | undefined;
    let usedGemini = false;

    if (generatePitch === true) {
      const pitch = await generateFounderPitchScript(existing);
      aiPitchScript = pitch.script;
      usedGemini = pitch.usedGemini;
    }

    const validStatuses: ProspectPipelineStatus[] = ['to_contact', 'contacted', 'demo_sent', 'signed'];
    const updated = patchFounderProspect(id, {
      ...(validStatuses.includes(pipelineStatus) ? { pipelineStatus } : {}),
      ...(typeof notes === 'string' ? { notes } : {}),
      ...(aiPitchScript ? { aiPitchScript } : {}),
    });

    res.json({
      prospect: updated,
      usedGemini,
      prospects: getFounderProspects(),
    });
  });

  app.get('/api/admin/system-status', requireAdmin, (_req, res) => {
    res.json(getAdminSystemStatusData());
  });

  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Business Pro Local prêt sur http://localhost:${PORT}`);
    // Worker planifié toutes les 60 secondes (sans Redis ni BullMQ)
    setInterval(() => {
      void processMessageQueue({ simulateNow: false });
    }, 60_000);
  });
}

createServer().catch((err) => {
  console.error('Erreur au démarrage du serveur :', err);
  process.exit(1);
});
