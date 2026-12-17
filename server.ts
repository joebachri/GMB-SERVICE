import express, { NextFunction, Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { getTradeById, getTradeTemplates } from './src/data/trades.ts';
import { analyzeBusinessHealth } from './src/lib/antiSuspension.ts';
import {
  addCustomTradeForUser,
  createBusinessForUser,
  getBusinessesForUser,
  getBusinessForUser,
  getCustomTradesForUser,
  getDemoBusinessProfile,
  getMissionsForBusiness,
  getVisibilityScansForBusiness,
  isDemoBusinessId,
  loginUser,
  registerUser,
  revokeSessionToken,
  saveVisibilityScan,
  toggleMissionForBusiness,
  updateBusinessForUser,
  verifySessionToken,
} from './src/server/store.ts';
import { executeVisibilityScan } from './src/server/visibility.ts';
import type { AuthUser, GridSize, RadiusKm, ZoneType } from './src/types.ts';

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

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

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
    const updated = updateBusinessForUser(req.authUser!.id, businessId, {
      ...(typeof body.nomEntreprise === 'string' ? { nomEntreprise: body.nomEntreprise } : {}),
      ...(typeof body.metierId === 'string' ? { metierId: body.metierId } : {}),
      ...(typeof body.telephone === 'string' ? { telephone: body.telephone } : {}),
      ...(typeof body.whatsappNumber === 'string' ? { whatsappNumber: body.whatsappNumber } : {}),
      ...(typeof body.ville === 'string' ? { ville: body.ville } : {}),
      ...(typeof body.adresse === 'string' ? { adresse: body.adresse } : {}),
      ...(typeof body.websiteUrl === 'string' ? { websiteUrl: body.websiteUrl } : {}),
      ...(typeof body.hasNoWebsite === 'boolean' ? { hasNoWebsite: body.hasNoWebsite } : {}),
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
  });
}

createServer().catch((err) => {
  console.error('Erreur au démarrage du serveur :', err);
  process.exit(1);
});
