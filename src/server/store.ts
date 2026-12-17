import crypto from 'crypto';
import { DEMO_PROFILES } from '../data/demoProfiles.ts';
import { getTradeById, getTradeTemplates } from '../data/trades.ts';
import { analyzeBusinessHealth } from '../lib/antiSuspension.ts';
import { sanitizeExternalHttpUrl, slugifyBusinessName } from '../lib/urlSafety.ts';
import type {
  AuthUser,
  BusinessMission,
  BusinessProfile,
  BusinessReview,
  DemoProfileId,
  PublicReviewPageData,
  QrNfcEvent,
  QrNfcSource,
  QrNfcStats,
  ReviewChannel,
  ReviewCustomer,
  ReviewRequestRecord,
  Trade,
  VisibilityScan,
} from '../types.ts';

interface StoredUser extends AuthUser {
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
}

interface StoredSession {
  token: string;
  userId: string;
  createdAt: number;
}

interface StoredBusinessRecord {
  id: string;
  userId: string;
  profile: BusinessProfile;
  missions: BusinessMission[];
  updatedAt: string;
}

const usersById = new Map<string, StoredUser>();
const usersByEmail = new Map<string, StoredUser>();
const sessionsByToken = new Map<string, StoredSession>();
const customTradesByUser = new Map<string, Trade[]>();
const businessesByUser = new Map<string, StoredBusinessRecord[]>();
const visibilityScansByBusiness = new Map<string, VisibilityScan[]>();

// Étape 3 : Avis, contacts, demandes & événements QR/NFC
const reviewCustomersByBusiness = new Map<string, ReviewCustomer[]>();
const reviewRequestsByBusiness = new Map<string, ReviewRequestRecord[]>();
const reviewsByBusiness = new Map<string, BusinessReview[]>();
const qrNfcEventsByBusiness = new Map<string, QrNfcEvent[]>();

// Overrides en mémoire pour les profils démo (slug, lien Google, photo, délai)
const demoOverridesById = new Map<DemoProfileId, Partial<BusinessProfile>>();

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function getAllSlugsInUse(): Set<string> {
  const slugs = new Set<string>(['menuiserie-atlas', 'atelier-coiffure']);
  for (const list of businessesByUser.values()) {
    for (const record of list) {
      if (record.profile.slug) slugs.add(record.profile.slug);
    }
  }
  return slugs;
}

function allocateUniqueSlug(businessName: string, existingSlug?: string): string {
  if (existingSlug) return existingSlug;
  const base = slugifyBusinessName(businessName);
  const inUse = getAllSlugsInUse();
  if (!inUse.has(base)) return base;
  let counter = 2;
  while (inUse.has(`${base}-${counter}`)) {
    counter += 1;
  }
  return `${base}-${counter}`;
}

function buildStarterReviewsForBusiness(profile: BusinessProfile, trade: Trade): BusinessReview[] {
  if (profile.avisRecents && profile.avisRecents.length > 0) {
    return profile.avisRecents.map((a) => ({
      id: a.id,
      businessId: profile.id,
      authorName: a.auteur,
      rating: a.note,
      comment: a.commentaire,
      publishedAt: a.date,
      finalReply: a.repondu
        ? `Merci beaucoup ${a.auteur.split(' ')[0]} pour votre retour positif ! Toute l'équipe de ${profile.nomEntreprise} reste à votre écoute.`
        : undefined,
      status: a.repondu ? 'replied' : 'pending',
      createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
    }));
  }

  const tradeLower = trade.name.toLowerCase();
  const cityClean = profile.ville.split('&')[0].trim() || 'votre secteur';
  return [
    {
      id: `rev_${crypto.randomUUID().slice(0, 8)}`,
      businessId: profile.id,
      authorName: 'Camille L.',
      rating: 5,
      comment: `Intervention rapide et travail très soigné en ${tradeLower} sur ${cityClean}. Explications claires et tarif respecté.`,
      publishedAt: 'Il y a 4 jours',
      status: 'pending',
      createdAt: new Date(Date.now() - 86400000 * 4).toISOString(),
    },
    {
      id: `rev_${crypto.randomUUID().slice(0, 8)}`,
      businessId: profile.id,
      authorName: 'Julien M.',
      rating: 5,
      comment: `Très satisfait de mon passage avec ${profile.nomEntreprise}. Je recommande vivement autour de ${cityClean}.`,
      publishedAt: 'Il y a 11 jours',
      finalReply: `Merci beaucoup Julien pour votre confiance et votre recommandation ! À bientôt, ${profile.nomEntreprise}.`,
      status: 'replied',
      createdAt: new Date(Date.now() - 86400000 * 11).toISOString(),
    },
    {
      id: `rev_${crypto.randomUUID().slice(0, 8)}`,
      businessId: profile.id,
      authorName: 'Nadia B.',
      rating: 4,
      comment: `Bon accueil et prestation conforme au devis. Délai respecté.`,
      publishedAt: 'Il y a 3 semaines',
      status: 'pending',
      createdAt: new Date(Date.now() - 86400000 * 21).toISOString(),
    },
  ];
}

function ensureDemoSeeded(demoId: DemoProfileId): void {
  if (!reviewsByBusiness.has(demoId)) {
    const profile = getDemoBusinessProfile(demoId);
    const trade = getTradeById(profile.metierId);
    reviewsByBusiness.set(demoId, buildStarterReviewsForBusiness(profile, trade));
  }
  if (!reviewCustomersByBusiness.has(demoId)) {
    const now = Date.now();
    reviewCustomersByBusiness.set(demoId, [
      {
        id: `${demoId}-cust-1`,
        businessId: demoId,
        firstName: 'Karim',
        phone: '06 14 88 22 10',
        source: 'manual',
        status: 'sent',
        reminderCount: 0,
        lastSentAt: new Date(now - 5 * 86400000).toISOString(),
        createdAt: new Date(now - 5 * 86400000).toISOString(),
      },
      {
        id: `${demoId}-cust-2`,
        businessId: demoId,
        firstName: 'Claire',
        phone: '06 72 45 19 88',
        email: 'claire.dubois@exemple.fr',
        source: 'csv',
        status: 'queued',
        reminderCount: 0,
        createdAt: new Date(now - 2 * 86400000).toISOString(),
      },
      {
        id: `${demoId}-cust-3`,
        businessId: demoId,
        firstName: 'Thomas',
        phone: '07 81 30 54 12',
        source: 'csv',
        status: 'reviewed',
        reminderCount: 1,
        lastSentAt: new Date(now - 14 * 86400000).toISOString(),
        reviewedAt: new Date(now - 12 * 86400000).toISOString(),
        createdAt: new Date(now - 14 * 86400000).toISOString(),
      },
    ]);
  }
  if (!qrNfcEventsByBusiness.has(demoId)) {
    const now = Date.now();
    const seededEvents: QrNfcEvent[] =
      demoId === 'atlas-menuiserie'
        ? [
            { id: 'ev-d-1', businessId: demoId, source: 'nfc', createdAt: new Date(now - 3600000 * 5).toISOString() },
            { id: 'ev-d-2', businessId: demoId, source: 'qr', createdAt: new Date(now - 86400000 * 1).toISOString() },
            { id: 'ev-d-3', businessId: demoId, source: 'nfc', createdAt: new Date(now - 86400000 * 2).toISOString() },
            { id: 'ev-d-4', businessId: demoId, source: 'qr', createdAt: new Date(now - 86400000 * 4).toISOString() },
          ]
        : [
            { id: 'ev-c-1', businessId: demoId, source: 'qr', createdAt: new Date(now - 3600000 * 2).toISOString() },
            { id: 'ev-c-2', businessId: demoId, source: 'qr', createdAt: new Date(now - 3600000 * 8).toISOString() },
            { id: 'ev-c-3', businessId: demoId, source: 'nfc', createdAt: new Date(now - 86400000 * 1).toISOString() },
            { id: 'ev-c-4', businessId: demoId, source: 'qr', createdAt: new Date(now - 86400000 * 2).toISOString() },
            { id: 'ev-c-5', businessId: demoId, source: 'nfc', createdAt: new Date(now - 86400000 * 3).toISOString() },
            { id: 'ev-c-6', businessId: demoId, source: 'qr', createdAt: new Date(now - 86400000 * 5).toISOString() },
          ];
    qrNfcEventsByBusiness.set(demoId, seededEvents);
  }
}

export function registerUser(email: string, fullName: string, password: string): { user: AuthUser; token: string } {
  const normalizedEmail = email.trim().toLowerCase();
  if (usersByEmail.has(normalizedEmail)) {
    throw new Error('EMAIL_EXISTS');
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);
  const user: StoredUser = {
    id: `usr_${crypto.randomUUID()}`,
    email: normalizedEmail,
    fullName: fullName.trim() || normalizedEmail.split('@')[0],
    passwordHash,
    passwordSalt: salt,
    createdAt: new Date().toISOString(),
  };

  usersById.set(user.id, user);
  usersByEmail.set(normalizedEmail, user);

  const token = crypto.randomBytes(32).toString('hex');
  sessionsByToken.set(token, { token, userId: user.id, createdAt: Date.now() });

  return {
    user: { id: user.id, email: user.email, fullName: user.fullName },
    token,
  };
}

export function loginUser(email: string, password: string): { user: AuthUser; token: string } {
  const normalizedEmail = email.trim().toLowerCase();
  const stored = usersByEmail.get(normalizedEmail);
  if (!stored) {
    throw new Error('INVALID_CREDENTIALS');
  }

  const candidateHash = hashPassword(password, stored.passwordSalt);
  const expectedBuf = Buffer.from(stored.passwordHash, 'hex');
  const candidateBuf = Buffer.from(candidateHash, 'hex');

  if (expectedBuf.length !== candidateBuf.length || !crypto.timingSafeEqual(expectedBuf, candidateBuf)) {
    throw new Error('INVALID_CREDENTIALS');
  }

  const token = crypto.randomBytes(32).toString('hex');
  sessionsByToken.set(token, { token, userId: stored.id, createdAt: Date.now() });

  return {
    user: { id: stored.id, email: stored.email, fullName: stored.fullName },
    token,
  };
}

export function verifySessionToken(token: string): AuthUser | null {
  const session = sessionsByToken.get(token);
  if (!session) return null;
  const user = usersById.get(session.userId);
  if (!user) return null;
  return { id: user.id, email: user.email, fullName: user.fullName };
}

export function revokeSessionToken(token: string): void {
  sessionsByToken.delete(token);
}

export function getCustomTradesForUser(userId: string): Trade[] {
  return customTradesByUser.get(userId) ?? [];
}

export function addCustomTradeForUser(
  userId: string,
  input: { name: string; category: string; zoneType: Trade['zoneType'] }
): Trade {
  const slug = slugifyBusinessName(input.name);
  const trade: Trade = {
    id: `custom-${slug || 'metier'}-${Date.now()}`,
    name: input.name.trim(),
    category: input.category.trim() || 'Autre service local',
    zoneType: input.zoneType,
    isCustom: true,
  };

  const existing = customTradesByUser.get(userId) ?? [];
  customTradesByUser.set(userId, [trade, ...existing]);
  return trade;
}

export function getBusinessesForUser(userId: string): BusinessProfile[] {
  return (businessesByUser.get(userId) ?? []).map((record) => record.profile);
}

export function createBusinessForUser(
  userId: string,
  payload: {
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
    proofChecklistIds?: string[];
  }
): BusinessProfile {
  const userCustomTrades = getCustomTradesForUser(userId);
  const trade = getTradeById(payload.tradeId, userCustomTrades);
  const audit = analyzeBusinessHealth({
    name: payload.name,
    city: payload.city,
    address: payload.address,
    phone: payload.phone,
    whatsappNumber: payload.whatsappNumber,
    websiteUrl: payload.websiteUrl,
    hasNoWebsite: payload.hasNoWebsite,
    googleRating: payload.googleRating,
    reviewCount: payload.reviewCount,
    trade,
    proofChecklistIds: payload.proofChecklistIds ?? [],
  });

  const templates = getTradeTemplates(trade, payload.city);
  const weekLabel = getCurrentWeekLabel();
  const missions: BusinessMission[] = templates.missions.map((m) => ({
    id: m.id,
    title: m.titre,
    detail: m.detail,
    dureeEstimee: m.dureeEstimee,
    isCompleted: false,
    weekLabel,
  }));

  const id = `biz_${crypto.randomUUID()}`;
  const slug = allocateUniqueSlug(payload.name);
  const profile: BusinessProfile = {
    id,
    slug,
    labelCourt: payload.name.trim(),
    nomEntreprise: payload.name.trim(),
    metierId: trade.id,
    telephone: payload.phone.trim(),
    whatsappNumber: (payload.whatsappNumber || payload.phone).trim(),
    ville: payload.city.trim(),
    adresse: payload.address?.trim() || undefined,
    websiteUrl: sanitizeExternalHttpUrl(payload.websiteUrl),
    hasNoWebsite: Boolean(payload.hasNoWebsite),
    cooldownDays: 45,
    noteGoogle: Number(payload.googleRating ?? 4.7),
    nombreAvis: Number(payload.reviewCount ?? 12),
    clicsMois: 18,
    scoreSante: audit.healthScore,
    missionsTermineesIds: [],
    auditSummary: audit,
    avisRecents: [],
  };

  const starterReviews = buildStarterReviewsForBusiness(profile, trade);
  reviewsByBusiness.set(id, starterReviews);
  reviewCustomersByBusiness.set(id, []);
  reviewRequestsByBusiness.set(id, []);
  qrNfcEventsByBusiness.set(id, []);

  const list = businessesByUser.get(userId) ?? [];
  businessesByUser.set(userId, [
    { id, userId, profile, missions, updatedAt: new Date().toISOString() },
    ...list,
  ]);
  return profile;
}

export function updateBusinessForUser(
  userId: string,
  businessId: string,
  updates: Partial<BusinessProfile> & { proofChecklistIds?: string[] }
): BusinessProfile | null {
  const list = businessesByUser.get(userId) ?? [];
  const index = list.findIndex((b) => b.id === businessId);
  if (index === -1) return null;

  const existing = list[index];
  const sanitizedGoogleReviewUrl =
    updates.googleReviewUrl !== undefined
      ? sanitizeExternalHttpUrl(updates.googleReviewUrl)
      : existing.profile.googleReviewUrl;
  const sanitizedWebsiteUrl =
    updates.websiteUrl !== undefined
      ? sanitizeExternalHttpUrl(updates.websiteUrl)
      : existing.profile.websiteUrl;

  const merged: BusinessProfile = {
    ...existing.profile,
    ...updates,
    id: existing.profile.id,
    slug: existing.profile.slug || allocateUniqueSlug(updates.nomEntreprise || existing.profile.nomEntreprise),
    googleReviewUrl: sanitizedGoogleReviewUrl,
    websiteUrl: sanitizedWebsiteUrl,
    cooldownDays:
      typeof updates.cooldownDays === 'number' && updates.cooldownDays >= 1 && updates.cooldownDays <= 180
        ? Math.round(updates.cooldownDays)
        : existing.profile.cooldownDays ?? 45,
  };

  const userCustomTrades = getCustomTradesForUser(userId);
  const trade = getTradeById(merged.metierId, userCustomTrades);
  const audit = analyzeBusinessHealth({
    name: merged.nomEntreprise,
    city: merged.ville,
    address: merged.adresse,
    phone: merged.telephone,
    whatsappNumber: merged.whatsappNumber,
    websiteUrl: merged.websiteUrl,
    hasNoWebsite: merged.hasNoWebsite,
    googleRating: merged.noteGoogle,
    reviewCount: merged.nombreAvis,
    trade,
    proofChecklistIds:
      updates.proofChecklistIds ??
      merged.auditSummary?.proofChecklistIds ??
      [],
  });

  merged.scoreSante = audit.healthScore;
  merged.auditSummary = audit;
  merged.labelCourt = merged.nomEntreprise;

  const templates = getTradeTemplates(trade, merged.ville);
  const weekLabel = getCurrentWeekLabel();
  const updatedMissions: BusinessMission[] = templates.missions.map((m) => ({
    id: m.id,
    title: m.titre,
    detail: m.detail,
    dureeEstimee: m.dureeEstimee,
    isCompleted: merged.missionsTermineesIds.includes(m.id),
    weekLabel,
  }));

  list[index] = {
    ...existing,
    profile: merged,
    missions: updatedMissions,
    updatedAt: new Date().toISOString(),
  };
  businessesByUser.set(userId, list);
  return merged;
}

export function getMissionsForBusiness(userId: string, businessId: string): BusinessMission[] | null {
  const list = businessesByUser.get(userId) ?? [];
  const record = list.find((b) => b.id === businessId);
  if (!record) return null;
  return record.missions;
}

export function toggleMissionForBusiness(
  userId: string,
  businessId: string,
  missionId: string,
  isCompleted: boolean
): { missions: BusinessMission[]; missionsTermineesIds: string[] } | null {
  const list = businessesByUser.get(userId) ?? [];
  const index = list.findIndex((b) => b.id === businessId);
  if (index === -1) return null;

  const record = list[index];
  const updatedMissions = record.missions.map((m) =>
    m.id === missionId ? { ...m, isCompleted } : m
  );

  const existingIds = new Set(record.profile.missionsTermineesIds);
  if (isCompleted) existingIds.add(missionId);
  else existingIds.delete(missionId);

  const missionsTermineesIds = Array.from(existingIds);
  record.missions = updatedMissions;
  record.profile = {
    ...record.profile,
    missionsTermineesIds,
  };
  record.updatedAt = new Date().toISOString();
  list[index] = record;
  businessesByUser.set(userId, list);

  return { missions: updatedMissions, missionsTermineesIds };
}

function getCurrentWeekLabel(): string {
  const now = new Date();
  const startOfYear = new Date(now.getFullYear(), 0, 1);
  const days = Math.floor((now.getTime() - startOfYear.getTime()) / (24 * 60 * 60 * 1000));
  const week = Math.ceil((days + startOfYear.getDay() + 1) / 7);
  return `${now.getFullYear()}-S${String(week).padStart(2, '0')}`;
}

export function isDemoBusinessId(businessId: string): businessId is DemoProfileId {
  return businessId === 'atlas-menuiserie' || businessId === 'atelier-coiffure';
}

export function getDemoBusinessProfile(businessId: DemoProfileId): BusinessProfile {
  const base = DEMO_PROFILES[businessId];
  const overrides = demoOverridesById.get(businessId);
  return overrides ? { ...base, ...overrides, id: base.id } : base;
}

export function updateDemoBusinessOverrides(
  businessId: DemoProfileId,
  updates: Partial<BusinessProfile>
): BusinessProfile {
  const current = demoOverridesById.get(businessId) ?? {};
  const next: Partial<BusinessProfile> = {
    ...current,
    ...updates,
  };
  if (updates.googleReviewUrl !== undefined) {
    next.googleReviewUrl = sanitizeExternalHttpUrl(updates.googleReviewUrl);
  }
  demoOverridesById.set(businessId, next);
  return getDemoBusinessProfile(businessId);
}

export function getBusinessForUser(userId: string, businessId: string): BusinessProfile | null {
  const list = businessesByUser.get(userId) ?? [];
  return list.find((b) => b.id === businessId)?.profile ?? null;
}

export function findBusinessRecordById(businessId: string): {
  userId: string | null;
  profile: BusinessProfile;
} | null {
  if (isDemoBusinessId(businessId)) {
    ensureDemoSeeded(businessId);
    return { userId: null, profile: getDemoBusinessProfile(businessId) };
  }
  for (const [userId, list] of businessesByUser.entries()) {
    const found = list.find((b) => b.id === businessId);
    if (found) {
      return { userId, profile: found.profile };
    }
  }
  return null;
}

export function getVisibilityScansForBusiness(businessId: string): VisibilityScan[] {
  return visibilityScansByBusiness.get(businessId) ?? [];
}

export function saveVisibilityScan(
  userId: string | null,
  businessId: string,
  scan: VisibilityScan
): { scans: VisibilityScan[]; updatedBusiness: BusinessProfile | null } {
  const existing = visibilityScansByBusiness.get(businessId) ?? [];
  const nextScans = [scan, ...existing].slice(0, 20);
  visibilityScansByBusiness.set(businessId, nextScans);

  let updatedBusiness: BusinessProfile | null = null;
  if (userId) {
    const list = businessesByUser.get(userId) ?? [];
    const idx = list.findIndex((b) => b.id === businessId);
    if (idx !== -1) {
      const record = list[idx];
      const baseScore = record.profile.auditSummary?.healthScore ?? record.profile.scoreSante;
      const visibilityBoost = scan.top3Percentage >= 50 ? 4 : scan.top3Percentage >= 25 ? 2 : 0;
      const adjustedScore = Math.min(100, Math.max(baseScore, baseScore + visibilityBoost));

      record.profile = {
        ...record.profile,
        scoreSante: adjustedScore,
        latestScanSummary: {
          keyword: scan.keyword,
          averageRank: scan.averageRank,
          top3Percentage: scan.top3Percentage,
          createdAt: scan.createdAt,
          isSimulated: scan.isSimulated,
        },
      };
      record.updatedAt = new Date().toISOString();
      list[idx] = record;
      businessesByUser.set(userId, list);
      updatedBusiness = record.profile;
    }
  }

  return { scans: nextScans, updatedBusiness };
}

// --- Étape 3 : Contacts, Demandes, CSV, Avis & QR/NFC ---

function normalizePhoneKey(phone?: string): string {
  if (!phone) return '';
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('33') && digits.length === 11) {
    digits = `0${digits.slice(2)}`;
  }
  return digits;
}

function normalizeEmailKey(email?: string): string {
  return (email ?? '').trim().toLowerCase();
}

function isWithinCooldown(lastSentAt: string | undefined, cooldownDays: number): {
  blocked: boolean;
  daysRemaining: number;
} {
  if (!lastSentAt) return { blocked: false, daysRemaining: 0 };
  const lastMs = new Date(lastSentAt).getTime();
  if (Number.isNaN(lastMs)) return { blocked: false, daysRemaining: 0 };
  const elapsedDays = (Date.now() - lastMs) / (24 * 60 * 60 * 1000);
  if (elapsedDays < cooldownDays) {
    return {
      blocked: true,
      daysRemaining: Math.max(1, Math.ceil(cooldownDays - elapsedDays)),
    };
  }
  return { blocked: false, daysRemaining: 0 };
}

export function getQrNfcStatsForBusiness(businessId: string): QrNfcStats {
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);
  const events = qrNfcEventsByBusiness.get(businessId) ?? [];
  let qr = 0;
  let nfc = 0;
  let direct = 0;
  for (const ev of events) {
    if (ev.source === 'qr') qr += 1;
    else if (ev.source === 'nfc') nfc += 1;
    else direct += 1;
  }
  return {
    total: events.length,
    qr,
    nfc,
    direct,
    recentEvents: events.slice(0, 10),
  };
}

export function getReviewCustomersAndRequests(businessId: string): {
  customers: ReviewCustomer[];
  requests: ReviewRequestRecord[];
  qrNfcStats: QrNfcStats;
} {
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);
  return {
    customers: reviewCustomersByBusiness.get(businessId) ?? [],
    requests: reviewRequestsByBusiness.get(businessId) ?? [],
    qrNfcStats: getQrNfcStatsForBusiness(businessId),
  };
}

export function createManualReviewRequest(
  business: BusinessProfile,
  payload: {
    firstName: string;
    phone?: string;
    email?: string;
    channel: ReviewChannel;
    messageText: string;
    hasCustomImage: boolean;
  }
):
  | {
      blocked: true;
      daysRemaining: number;
      cooldownDays: number;
      existingCustomer: ReviewCustomer;
      customers: ReviewCustomer[];
      requests: ReviewRequestRecord[];
    }
  | {
      blocked: false;
      customer: ReviewCustomer;
      request: ReviewRequestRecord;
      customers: ReviewCustomer[];
      requests: ReviewRequestRecord[];
    } {
  if (isDemoBusinessId(business.id)) ensureDemoSeeded(business.id);
  const cooldownDays = business.cooldownDays ?? 45;
  const customers = reviewCustomersByBusiness.get(business.id) ?? [];
  const requests = reviewRequestsByBusiness.get(business.id) ?? [];

  const phoneKey = normalizePhoneKey(payload.phone);
  const emailKey = normalizeEmailKey(payload.email);
  const nameKey = payload.firstName.trim().toLowerCase();

  const existingIndex = customers.findIndex((c) => {
    if (phoneKey && normalizePhoneKey(c.phone) === phoneKey) return true;
    if (emailKey && normalizeEmailKey(c.email) === emailKey) return true;
    if (!phoneKey && !emailKey && c.firstName.trim().toLowerCase() === nameKey) return true;
    return false;
  });

  if (existingIndex !== -1) {
    const existing = customers[existingIndex];
    const cooldown = isWithinCooldown(existing.lastSentAt, cooldownDays);
    if (cooldown.blocked || existing.status === 'reviewed') {
      const blockedRecord: ReviewCustomer = {
        ...existing,
        status: existing.status === 'reviewed' ? 'reviewed' : 'blocked_cooldown',
      };
      const nextCustomers = [...customers];
      nextCustomers[existingIndex] = blockedRecord;
      reviewCustomersByBusiness.set(business.id, nextCustomers);
      return {
        blocked: true,
        daysRemaining: cooldown.daysRemaining || cooldownDays,
        cooldownDays,
        existingCustomer: blockedRecord,
        customers: nextCustomers,
        requests,
      };
    }
  }

  const nowIso = new Date().toISOString();
  const customerId = existingIndex !== -1 ? customers[existingIndex].id : `cust_${crypto.randomUUID()}`;
  const customer: ReviewCustomer = {
    id: customerId,
    businessId: business.id,
    firstName: payload.firstName.trim(),
    phone: payload.phone?.trim() || undefined,
    email: payload.email?.trim() || undefined,
    source: existingIndex !== -1 ? customers[existingIndex].source : 'manual',
    status: 'sent',
    reminderCount: existingIndex !== -1 ? customers[existingIndex].reminderCount : 0,
    lastSentAt: nowIso,
    createdAt: existingIndex !== -1 ? customers[existingIndex].createdAt : nowIso,
  };

  const nextCustomers =
    existingIndex !== -1
      ? customers.map((c, i) => (i === existingIndex ? customer : c))
      : [customer, ...customers];

  const requestRecord: ReviewRequestRecord = {
    id: `req_${crypto.randomUUID()}`,
    businessId: business.id,
    customerId,
    firstName: customer.firstName,
    phone: customer.phone,
    email: customer.email,
    channel: payload.channel,
    messageText: payload.messageText,
    hasCustomImage: payload.hasCustomImage,
    status: 'sent',
    createdAt: nowIso,
  };

  const nextRequests = [requestRecord, ...requests].slice(0, 100);
  reviewCustomersByBusiness.set(business.id, nextCustomers);
  reviewRequestsByBusiness.set(business.id, nextRequests);

  return {
    blocked: false,
    customer,
    request: requestRecord,
    customers: nextCustomers,
    requests: nextRequests,
  };
}

export function importCsvCustomersForBusiness(
  business: BusinessProfile,
  rows: Array<{ firstName: string; phone?: string; email?: string }>
): {
  addedCount: number;
  protectedCount: number;
  customers: ReviewCustomer[];
} {
  if (isDemoBusinessId(business.id)) ensureDemoSeeded(business.id);
  const cooldownDays = business.cooldownDays ?? 45;
  const current = [...(reviewCustomersByBusiness.get(business.id) ?? [])];
  const nowIso = new Date().toISOString();
  let addedCount = 0;
  let protectedCount = 0;

  for (const row of rows) {
    const firstName = row.firstName.trim();
    if (!firstName) continue;
    const phoneKey = normalizePhoneKey(row.phone);
    const emailKey = normalizeEmailKey(row.email);

    const matchIdx = current.findIndex((c) => {
      if (phoneKey && normalizePhoneKey(c.phone) === phoneKey) return true;
      if (emailKey && normalizeEmailKey(c.email) === emailKey) return true;
      return false;
    });

    if (matchIdx !== -1) {
      const existing = current[matchIdx];
      const check = isWithinCooldown(existing.lastSentAt, cooldownDays);
      if (check.blocked || existing.status === 'reviewed') {
        protectedCount += 1;
        if (existing.status !== 'reviewed') {
          current[matchIdx] = { ...existing, status: 'blocked_cooldown' };
        }
        continue;
      }
    }

    const newCustomer: ReviewCustomer = {
      id: `cust_${crypto.randomUUID()}`,
      businessId: business.id,
      firstName,
      phone: row.phone?.trim() || undefined,
      email: row.email?.trim() || undefined,
      source: 'csv',
      status: 'queued',
      reminderCount: 0,
      createdAt: nowIso,
    };
    current.unshift(newCustomer);
    addedCount += 1;
  }

  reviewCustomersByBusiness.set(business.id, current);
  return { addedCount, protectedCount, customers: current };
}

export function processDailyCsvBatchForBusiness(
  business: BusinessProfile,
  dailyLimit: 5 | 10 | 20
): {
  processedCustomers: ReviewCustomer[];
  customers: ReviewCustomer[];
  requests: ReviewRequestRecord[];
} {
  if (isDemoBusinessId(business.id)) ensureDemoSeeded(business.id);
  const cooldownDays = business.cooldownDays ?? 45;
  const current = [...(reviewCustomersByBusiness.get(business.id) ?? [])];
  const requests = [...(reviewRequestsByBusiness.get(business.id) ?? [])];
  const nowIso = new Date().toISOString();
  const processedCustomers: ReviewCustomer[] = [];

  for (let i = 0; i < current.length; i++) {
    if (processedCustomers.length >= dailyLimit) break;
    const customer = current[i];
    if (customer.status !== 'queued') continue;

    const cooldown = isWithinCooldown(customer.lastSentAt, cooldownDays);
    if (cooldown.blocked) {
      current[i] = { ...customer, status: 'blocked_cooldown' };
      continue;
    }

    const updated: ReviewCustomer = {
      ...customer,
      status: 'sent',
      lastSentAt: nowIso,
    };
    current[i] = updated;
    processedCustomers.push(updated);

    const reqRecord: ReviewRequestRecord = {
      id: `req_${crypto.randomUUID()}`,
      businessId: business.id,
      customerId: updated.id,
      firstName: updated.firstName,
      phone: updated.phone,
      email: updated.email,
      channel: updated.phone ? 'whatsapp' : 'email',
      messageText: `Bonjour ${updated.firstName}, merci d'avoir fait appel à ${business.nomEntreprise} ! Votre avis de 20 secondes nous aide beaucoup.`,
      hasCustomImage: false,
      status: 'sent',
      createdAt: nowIso,
    };
    requests.unshift(reqRecord);
  }

  reviewCustomersByBusiness.set(business.id, current);
  reviewRequestsByBusiness.set(business.id, requests.slice(0, 100));

  return {
    processedCustomers,
    customers: current,
    requests: requests.slice(0, 100),
  };
}

export function updateReviewCustomerStatus(
  businessId: string,
  customerId: string,
  status: ReviewCustomer['status']
): ReviewCustomer[] | null {
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);
  const current = reviewCustomersByBusiness.get(businessId) ?? [];
  const idx = current.findIndex((c) => c.id === customerId);
  if (idx === -1) return null;

  const nowIso = new Date().toISOString();
  const target = current[idx];
  const updated: ReviewCustomer = {
    ...target,
    status,
    reminderCount: status === 'reminded' ? target.reminderCount + 1 : target.reminderCount,
    lastSentAt: status === 'reminded' || status === 'sent' ? nowIso : target.lastSentAt,
    reviewedAt: status === 'reviewed' ? nowIso : target.reviewedAt,
  };
  const next = current.map((c, i) => (i === idx ? updated : c));
  reviewCustomersByBusiness.set(businessId, next);
  return next;
}

export function getReviewsForBusiness(business: BusinessProfile, userId: string | null): BusinessReview[] {
  if (isDemoBusinessId(business.id)) {
    ensureDemoSeeded(business.id);
    return reviewsByBusiness.get(business.id) ?? [];
  }
  let list = reviewsByBusiness.get(business.id);
  if (!list) {
    const customTrades = userId ? getCustomTradesForUser(userId) : [];
    const trade = getTradeById(business.metierId, customTrades);
    list = buildStarterReviewsForBusiness(business, trade);
    reviewsByBusiness.set(business.id, list);
  }
  return list;
}

export function addReviewForBusiness(
  businessId: string,
  payload: { authorName: string; rating: number; comment: string }
): BusinessReview[] {
  const existing = reviewsByBusiness.get(businessId) ?? [];
  const review: BusinessReview = {
    id: `rev_${crypto.randomUUID().slice(0, 8)}`,
    businessId,
    authorName: payload.authorName.trim(),
    rating: Math.min(5, Math.max(1, Math.round(payload.rating))),
    comment: payload.comment.trim(),
    publishedAt: "Aujourd'hui",
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  const next = [review, ...existing];
  reviewsByBusiness.set(businessId, next);
  return next;
}

export function findReviewRecord(reviewId: string): {
  businessId: string;
  review: BusinessReview;
} | null {
  for (const [businessId, list] of reviewsByBusiness.entries()) {
    const found = list.find((r) => r.id === reviewId);
    if (found) return { businessId, review: found };
  }
  return null;
}

export function saveReviewAiDraft(businessId: string, reviewId: string, draft: string): BusinessReview | null {
  const list = reviewsByBusiness.get(businessId) ?? [];
  const idx = list.findIndex((r) => r.id === reviewId);
  if (idx === -1) return null;
  const updated: BusinessReview = { ...list[idx], aiReplyDraft: draft };
  list[idx] = updated;
  reviewsByBusiness.set(businessId, list);
  return updated;
}

export function publishReviewReplyOrStatus(
  businessId: string,
  reviewId: string,
  payload: { finalReply?: string; status?: BusinessReview['status'] }
): { review: BusinessReview; reviews: BusinessReview[] } | null {
  const list = reviewsByBusiness.get(businessId) ?? [];
  const idx = list.findIndex((r) => r.id === reviewId);
  if (idx === -1) return null;

  const existing = list[idx];
  const updated: BusinessReview = {
    ...existing,
    ...(typeof payload.finalReply === 'string' ? { finalReply: payload.finalReply.trim() } : {}),
    status: payload.status ?? (typeof payload.finalReply === 'string' ? 'replied' : existing.status),
  };
  list[idx] = updated;
  reviewsByBusiness.set(businessId, list);
  return { review: updated, reviews: list };
}

export function findBusinessBySlug(slug: string): {
  userId: string | null;
  profile: BusinessProfile;
} | null {
  const clean = slug.trim().toLowerCase();
  if (clean === 'menuiserie-atlas' || clean === 'atlas-menuiserie') {
    return { userId: null, profile: getDemoBusinessProfile('atlas-menuiserie') };
  }
  if (clean === 'atelier-coiffure') {
    return { userId: null, profile: getDemoBusinessProfile('atelier-coiffure') };
  }
  for (const [userId, list] of businessesByUser.entries()) {
    for (const record of list) {
      const recordSlug = (record.profile.slug || slugifyBusinessName(record.profile.nomEntreprise)).toLowerCase();
      if (recordSlug === clean) {
        return { userId, profile: record.profile };
      }
    }
  }
  return null;
}

export function getPublicReviewPageBySlug(slug: string): PublicReviewPageData | null {
  const match = findBusinessBySlug(slug);
  if (!match) return null;
  const customTrades = match.userId ? getCustomTradesForUser(match.userId) : [];
  const trade = getTradeById(match.profile.metierId, customTrades);
  return {
    businessId: match.profile.id,
    slug: match.profile.slug || slugifyBusinessName(match.profile.nomEntreprise),
    nomEntreprise: match.profile.nomEntreprise,
    tradeName: trade.name,
    ville: match.profile.ville,
    noteGoogle: match.profile.noteGoogle,
    nombreAvis: match.profile.nombreAvis,
    googleReviewUrl: sanitizeExternalHttpUrl(match.profile.googleReviewUrl),
    whatsappNumber: match.profile.whatsappNumber || match.profile.telephone,
    telephone: match.profile.telephone,
    teamPhotoData: match.profile.teamPhotoData,
  };
}

export function recordPublicReviewEventBySlug(
  slug: string,
  source: QrNfcSource
): QrNfcStats | null {
  const match = findBusinessBySlug(slug);
  if (!match) return null;
  const businessId = match.profile.id;
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);

  const event: QrNfcEvent = {
    id: `ev_${crypto.randomUUID().slice(0, 8)}`,
    businessId,
    source,
    createdAt: new Date().toISOString(),
  };
  const current = qrNfcEventsByBusiness.get(businessId) ?? [];
  qrNfcEventsByBusiness.set(businessId, [event, ...current].slice(0, 200));
  return getQrNfcStatsForBusiness(businessId);
}
