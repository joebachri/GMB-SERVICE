import crypto from 'crypto';
import { DEMO_PROFILES } from '../data/demoProfiles.ts';
import { getTradeById, getTradeTemplates } from '../data/trades.ts';
import { analyzeBusinessHealth } from '../lib/antiSuspension.ts';
import type {
  AuthUser,
  BusinessMission,
  BusinessProfile,
  DemoProfileId,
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

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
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
  const slug = input.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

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
  const profile: BusinessProfile = {
    id,
    labelCourt: payload.name.trim(),
    nomEntreprise: payload.name.trim(),
    metierId: trade.id,
    telephone: payload.phone.trim(),
    whatsappNumber: (payload.whatsappNumber || payload.phone).trim(),
    ville: payload.city.trim(),
    adresse: payload.address?.trim() || undefined,
    websiteUrl: payload.websiteUrl?.trim() || undefined,
    hasNoWebsite: Boolean(payload.hasNoWebsite),
    noteGoogle: Number(payload.googleRating ?? 4.7),
    nombreAvis: Number(payload.reviewCount ?? 12),
    clicsMois: 18,
    scoreSante: audit.healthScore,
    missionsTermineesIds: [],
    auditSummary: audit,
    avisRecents: [],
  };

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
  const merged: BusinessProfile = {
    ...existing.profile,
    ...updates,
    id: existing.profile.id,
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

  // Resynchroniser les missions si le métier a changé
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
  return DEMO_PROFILES[businessId];
}

export function getBusinessForUser(userId: string, businessId: string): BusinessProfile | null {
  const list = businessesByUser.get(userId) ?? [];
  return list.find((b) => b.id === businessId)?.profile ?? null;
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

