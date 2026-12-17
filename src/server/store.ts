import crypto from 'crypto';
import { DEMO_PROFILES } from '../data/demoProfiles.ts';
import { getTradeById, getTradeTemplates } from '../data/trades.ts';
import { analyzeBusinessHealth } from '../lib/antiSuspension.ts';
import { sanitizeExternalHttpUrl, slugifyBusinessName } from '../lib/urlSafety.ts';
import type {
  AdminBusinessOverviewRow,
  AdminOverviewData,
  AdminSystemStatusData,
  AiVisibilityCheck,
  AuthUser,
  AutomationSettings,
  BillingCycle,
  BillingInvoiceItem,
  BillingStatusSummary,
  BusinessMission,
  BusinessProfile,
  BusinessReview,
  DemoProfileId,
  FounderProspect,
  GooglePostDraft,
  GooglePostSource,
  GooglePostStatus,
  MessageQueueItem,
  MessageQueueJobType,
  MiniSiteConfig,
  MiniSiteFaqItem,
  MiniSiteGalleryItem,
  MiniSiteServiceItem,
  MiniSiteThemeStyle,
  ProspectPipelineStatus,
  PublicMiniSiteData,
  PublicReviewPageData,
  QrNfcEvent,
  QrNfcSource,
  QrNfcStats,
  QuoteLead,
  QuoteLeadStatus,
  ReviewChannel,
  ReviewCustomer,
  ReviewRequestRecord,
  RoiEventRecord,
  RoiEventType,
  RoiSummary,
  RoiTrafficSource,
  SubscriptionPlan,
  SubscriptionRecord,
  SubscriptionStatus,
  SystemApiStatusItem,
  Trade,
  UsageCounterRecord,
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

// Étape 4 : Automatisation des relances, file d'attente & publications Google
const automationSettingsByBusiness = new Map<string, AutomationSettings>();
const messageQueueByBusiness = new Map<string, MessageQueueItem[]>();
const googlePostsByBusiness = new Map<string, GooglePostDraft[]>();

// Étape 5 : Mini-Site, ROI, Devis & Visibilité dans les IA
const miniSitesByBusiness = new Map<string, MiniSiteConfig>();
const roiEventsByBusiness = new Map<string, RoiEventRecord[]>();
const quoteLeadsByBusiness = new Map<string, QuoteLead[]>();
const aiVisibilityChecksByBusiness = new Map<string, AiVisibilityCheck[]>();

// Étape 6 : Abonnements, quotas mensuels & facturation Stripe
const subscriptionsByBusiness = new Map<string, SubscriptionRecord>();
const usageCountersByBusiness = new Map<string, UsageCounterRecord>();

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
  if (!automationSettingsByBusiness.has(demoId)) {
    automationSettingsByBusiness.set(demoId, createDefaultAutomationSettings(demoId));
  }
  if (!messageQueueByBusiness.has(demoId)) {
    const profile = getDemoBusinessProfile(demoId);
    const now = Date.now();
    messageQueueByBusiness.set(demoId, [
      {
        id: `${demoId}-job-1`,
        businessId: demoId,
        customerId: `${demoId}-cust-1`,
        customerFirstName: 'Karim',
        jobType: 'initial',
        channel: 'whatsapp',
        recipientInfo: '06 14 88 22 10',
        messageBody: `Bonjour Karim, merci encore pour votre confiance envers ${profile.nomEntreprise} !`,
        scheduledFor: new Date(now - 5 * 86400000).toISOString(),
        status: 'sent',
        deliveryModeLabel: 'Mode simulation (API Meta non configurée)',
        executedAt: new Date(now - 5 * 86400000).toISOString(),
        createdAt: new Date(now - 5 * 86400000).toISOString(),
      },
      {
        id: `${demoId}-job-2`,
        businessId: demoId,
        customerId: `${demoId}-cust-1`,
        customerFirstName: 'Karim',
        jobType: 'followup_1',
        channel: 'whatsapp',
        recipientInfo: '06 14 88 22 10',
        messageBody: `Bonjour Karim, petit rappel amical suite à votre visite chez ${profile.nomEntreprise}. Votre avis en 20 secondes nous aide beaucoup !`,
        scheduledFor: new Date(now + 2 * 86400000).toISOString(),
        status: 'pending',
        deliveryModeLabel: 'Planifié (J+3)',
        createdAt: new Date(now - 5 * 86400000).toISOString(),
      },
      {
        id: `${demoId}-job-3`,
        businessId: demoId,
        customerId: `${demoId}-cust-3`,
        customerFirstName: 'Thomas',
        jobType: 'followup_1',
        channel: 'whatsapp',
        recipientInfo: '07 81 30 54 12',
        messageBody: `Bonjour Thomas, petit rappel amical suite à notre intervention !`,
        scheduledFor: new Date(now - 11 * 86400000).toISOString(),
        status: 'cancelled_reviewed',
        deliveryModeLabel: 'Relance annulée : avis déjà reçu',
        executedAt: new Date(now - 12 * 86400000).toISOString(),
        createdAt: new Date(now - 14 * 86400000).toISOString(),
      },
    ]);
  }
  if (!googlePostsByBusiness.has(demoId)) {
    const profile = getDemoBusinessProfile(demoId);
    const now = Date.now();
    googlePostsByBusiness.set(demoId, [
      {
        id: `${demoId}-post-1`,
        businessId: demoId,
        source: 'ai_weekly',
        title:
          demoId === 'atlas-menuiserie'
            ? 'Aménagement sur mesure cette semaine sur Lyon'
            : 'Nouveaux créneaux disponibles au salon cette semaine',
        caption:
          demoId === 'atlas-menuiserie'
            ? `Réalisation et pose soignée de menuiseries intérieures en chêne massif chez un client de ${profile.ville}. Besoin d'un devis clair et rapide ? Contactez ${profile.nomEntreprise} !`
            : `Toute l'équipe de ${profile.nomEntreprise} vous accueille à ${profile.ville} pour vos coupes, balayages et soins sur mesure. Prenez rendez-vous en un appel !`,
        qualityScore: 9,
        qualityFeedback:
          'Texte clair, localisé et sans jargon technique. Ajoutez une photo lumineuse de votre réalisation pour maximiser les clics.',
        status: 'draft',
        createdAt: new Date(now - 2 * 86400000).toISOString(),
      },
    ]);
  }
  if (!miniSitesByBusiness.has(demoId)) {
    const profile = getDemoBusinessProfile(demoId);
    const trade = getTradeById(profile.metierId);
    miniSitesByBusiness.set(demoId, createDefaultMiniSiteConfig(profile, trade, true));
  }
  if (!roiEventsByBusiness.has(demoId)) {
    const now = Date.now();
    const events: RoiEventRecord[] =
      demoId === 'atlas-menuiserie'
        ? [
            { id: 'roi-d-1', businessId: demoId, eventType: 'page_view', trafficSource: 'google_utm', createdAt: new Date(now - 3600000 * 4).toISOString() },
            { id: 'roi-d-2', businessId: demoId, eventType: 'page_view', trafficSource: 'mini_site', createdAt: new Date(now - 86400000 * 1).toISOString() },
            { id: 'roi-d-3', businessId: demoId, eventType: 'call_click', trafficSource: 'google_utm', createdAt: new Date(now - 86400000 * 1).toISOString() },
            { id: 'roi-d-4', businessId: demoId, eventType: 'whatsapp_click', trafficSource: 'mini_site', createdAt: new Date(now - 86400000 * 2).toISOString() },
            { id: 'roi-d-5', businessId: demoId, eventType: 'quote_submit', trafficSource: 'google_utm', createdAt: new Date(now - 86400000 * 2).toISOString() },
          ]
        : [
            { id: 'roi-c-1', businessId: demoId, eventType: 'page_view', trafficSource: 'google_utm', createdAt: new Date(now - 3600000 * 2).toISOString() },
            { id: 'roi-c-2', businessId: demoId, eventType: 'call_click', trafficSource: 'google_utm', createdAt: new Date(now - 3600000 * 6).toISOString() },
            { id: 'roi-c-3', businessId: demoId, eventType: 'whatsapp_click', trafficSource: 'mini_site', createdAt: new Date(now - 86400000 * 1).toISOString() },
            { id: 'roi-c-4', businessId: demoId, eventType: 'quote_submit', trafficSource: 'mini_site', createdAt: new Date(now - 86400000 * 3).toISOString() },
          ];
    roiEventsByBusiness.set(demoId, events);
  }
  if (!quoteLeadsByBusiness.has(demoId)) {
    const now = Date.now();
    quoteLeadsByBusiness.set(
      demoId,
      demoId === 'atlas-menuiserie'
        ? [
            {
              id: 'lead-atlas-1',
              businessId: demoId,
              clientName: 'Marc Laurent',
              clientPhone: '06 48 12 39 74',
              description: 'Pose de placard dressing sur mesure dans une chambre à Villeurbanne (2m80 de large).',
              status: 'new',
              createdAt: new Date(now - 3600000 * 5).toISOString(),
            },
            {
              id: 'lead-atlas-2',
              businessId: demoId,
              clientName: 'Hélène Martin',
              clientPhone: '07 62 90 15 41',
              description: 'Rénovation de 4 fenêtres bois sur Lyon 6e, souhaiterait un passage pour mesures.',
              status: 'contacted',
              createdAt: new Date(now - 86400000 * 3).toISOString(),
            },
          ]
        : [
            {
              id: 'lead-coiff-1',
              businessId: demoId,
              clientName: 'Camille Moreau',
              clientPhone: '06 91 22 48 03',
              description: 'Demande de rendez-vous forfait coupe + balayage naturel vendredi matin.',
              status: 'new',
              createdAt: new Date(now - 3600000 * 3).toISOString(),
            },
          ]
    );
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

  // Étape 4 : File d'attente + relances J+3 et J+7 automatiques
  enqueueFollowupsForRequest(business, customer, payload.channel, payload.messageText, 'initial');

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
    enqueueFollowupsForRequest(
      business,
      updated,
      updated.phone ? 'whatsapp' : 'email',
      reqRecord.messageText,
      'csv_batch'
    );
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

  // Si le client a déposé un avis, annuler immédiatement ses relances en attente
  if (status === 'reviewed') {
    cancelPendingFollowupsForCustomer(businessId, customerId);
  }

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

// --- Étape 4 : Automatisation des relances, File d'attente & Google Posts ---

function createDefaultAutomationSettings(businessId: string): AutomationSettings {
  return {
    id: `auto_${businessId}`,
    businessId,
    whatsappEnabled: true,
    emailEnabled: true,
    autoFollowupEnabled: true,
    followup1Days: 3,
    followup2Days: 7,
    dailyCsvQuota: 10,
    mondayPhotoReminderEnabled: true,
    updatedAt: new Date().toISOString(),
  };
}

export function getAutomationSettings(businessId: string): AutomationSettings {
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);
  let settings = automationSettingsByBusiness.get(businessId);
  if (!settings) {
    settings = createDefaultAutomationSettings(businessId);
    automationSettingsByBusiness.set(businessId, settings);
  }
  return settings;
}

export function updateAutomationSettings(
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
): AutomationSettings {
  const current = getAutomationSettings(businessId);
  const next: AutomationSettings = {
    ...current,
    ...updates,
    followup1Days:
      typeof updates.followup1Days === 'number' && updates.followup1Days >= 1 && updates.followup1Days <= 30
        ? Math.round(updates.followup1Days)
        : current.followup1Days,
    followup2Days:
      typeof updates.followup2Days === 'number' && updates.followup2Days >= 2 && updates.followup2Days <= 60
        ? Math.round(updates.followup2Days)
        : current.followup2Days,
    dailyCsvQuota:
      updates.dailyCsvQuota === 5 || updates.dailyCsvQuota === 10 || updates.dailyCsvQuota === 20
        ? updates.dailyCsvQuota
        : current.dailyCsvQuota,
    updatedAt: new Date().toISOString(),
  };
  automationSettingsByBusiness.set(businessId, next);
  return next;
}

function enqueueFollowupsForRequest(
  business: BusinessProfile,
  customer: ReviewCustomer,
  channel: ReviewChannel,
  initialMessage: string,
  initialJobType: MessageQueueJobType
): void {
  const settings = getAutomationSettings(business.id);
  const queue = [...(messageQueueByBusiness.get(business.id) ?? [])];
  const now = Date.now();
  const recipientInfo = customer.phone || customer.email || customer.firstName;
  const slug = business.slug || slugifyBusinessName(business.nomEntreprise);
  const reviewUrlHint = `https://avis.businesspro.fr/${slug}`;

  const initialJob: MessageQueueItem = {
    id: `job_${crypto.randomUUID()}`,
    businessId: business.id,
    customerId: customer.id,
    customerFirstName: customer.firstName,
    jobType: initialJobType,
    channel,
    recipientInfo,
    messageBody: initialMessage,
    scheduledFor: new Date(now).toISOString(),
    status: 'pending',
    deliveryModeLabel: 'En file pour envoi immédiat',
    createdAt: new Date(now).toISOString(),
  };

  const newJobs: MessageQueueItem[] = [initialJob];

  if (settings.autoFollowupEnabled) {
    const j1Ms = now + settings.followup1Days * 24 * 60 * 60 * 1000;
    const j2Ms = now + settings.followup2Days * 24 * 60 * 60 * 1000;

    newJobs.push({
      id: `job_${crypto.randomUUID()}`,
      businessId: business.id,
      customerId: customer.id,
      customerFirstName: customer.firstName,
      jobType: 'followup_1',
      channel,
      recipientInfo,
      messageBody: `Bonjour ${customer.firstName}, petit rappel suite à notre passage pour ${business.nomEntreprise}. Si vous avez 20 secondes, votre avis Google nous aide énormément : ${reviewUrlHint}`,
      scheduledFor: new Date(j1Ms).toISOString(),
      status: 'pending',
      deliveryModeLabel: `Planifié (J+${settings.followup1Days})`,
      createdAt: new Date(now).toISOString(),
    });

    newJobs.push({
      id: `job_${crypto.randomUUID()}`,
      businessId: business.id,
      customerId: customer.id,
      customerFirstName: customer.firstName,
      jobType: 'followup_2',
      channel,
      recipientInfo,
      messageBody: `Bonjour ${customer.firstName}, dernier petit mot de ${business.nomEntreprise} : merci encore pour votre confiance ! Votre retour d'expérience compte beaucoup pour notre entreprise locale.`,
      scheduledFor: new Date(j2Ms).toISOString(),
      status: 'pending',
      deliveryModeLabel: `Planifié (J+${settings.followup2Days})`,
      createdAt: new Date(now).toISOString(),
    });
  }

  messageQueueByBusiness.set(business.id, [...newJobs, ...queue].slice(0, 200));
}

export function cancelPendingFollowupsForCustomer(businessId: string, customerId: string): number {
  const queue = messageQueueByBusiness.get(businessId);
  if (!queue) return 0;
  let cancelledCount = 0;
  const nowIso = new Date().toISOString();
  const next = queue.map((job) => {
    if (
      job.customerId === customerId &&
      job.status === 'pending' &&
      (job.jobType === 'followup_1' || job.jobType === 'followup_2')
    ) {
      cancelledCount += 1;
      return {
        ...job,
        status: 'cancelled_reviewed' as const,
        deliveryModeLabel: 'Relance annulée : avis déjà reçu',
        executedAt: nowIso,
      };
    }
    return job;
  });
  messageQueueByBusiness.set(businessId, next);
  return cancelledCount;
}

export function getMessageQueueForBusiness(businessId: string): MessageQueueItem[] {
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);
  return messageQueueByBusiness.get(businessId) ?? [];
}

export function getAllBusinessIdsWithQueue(): string[] {
  return Array.from(messageQueueByBusiness.keys());
}

export function getCustomerInBusiness(businessId: string, customerId: string): ReviewCustomer | null {
  const list = reviewCustomersByBusiness.get(businessId) ?? [];
  return list.find((c) => c.id === customerId) ?? null;
}

export function replaceMessageQueueForBusiness(businessId: string, items: MessageQueueItem[]): void {
  messageQueueByBusiness.set(businessId, items.slice(0, 200));
}

export function getGooglePostsForBusiness(businessId: string): GooglePostDraft[] {
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);
  return googlePostsByBusiness.get(businessId) ?? [];
}

export function createGooglePostDraft(
  businessId: string,
  payload: {
    source: GooglePostSource;
    title: string;
    caption: string;
    imageData?: string;
    qualityScore: number;
    qualityFeedback: string;
    status?: GooglePostStatus;
    scheduledFor?: string;
  }
): { post: GooglePostDraft; posts: GooglePostDraft[] } {
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);
  const existing = googlePostsByBusiness.get(businessId) ?? [];
  const post: GooglePostDraft = {
    id: `post_${crypto.randomUUID().slice(0, 8)}`,
    businessId,
    source: payload.source,
    title: payload.title.trim(),
    caption: payload.caption.trim(),
    imageData: payload.imageData,
    qualityScore: Math.min(10, Math.max(1, Math.round(payload.qualityScore))),
    qualityFeedback: payload.qualityFeedback.trim(),
    status: payload.status ?? 'draft',
    scheduledFor: payload.scheduledFor,
    createdAt: new Date().toISOString(),
  };
  const next = [post, ...existing].slice(0, 50);
  googlePostsByBusiness.set(businessId, next);
  return { post, posts: next };
}

export function updateGooglePostDraft(
  businessId: string,
  postId: string,
  updates: Partial<Pick<GooglePostDraft, 'title' | 'caption' | 'status' | 'scheduledFor'>>
): { post: GooglePostDraft; posts: GooglePostDraft[] } | null {
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);
  const existing = googlePostsByBusiness.get(businessId) ?? [];
  const idx = existing.findIndex((p) => p.id === postId);
  if (idx === -1) return null;

  const updated: GooglePostDraft = {
    ...existing[idx],
    ...(typeof updates.title === 'string' ? { title: updates.title.trim() } : {}),
    ...(typeof updates.caption === 'string' ? { caption: updates.caption.trim() } : {}),
    ...(updates.status ? { status: updates.status } : {}),
    ...(typeof updates.scheduledFor === 'string' ? { scheduledFor: updates.scheduledFor } : {}),
  };
  const next = existing.map((p, i) => (i === idx ? updated : p));
  googlePostsByBusiness.set(businessId, next);
  return { post: updated, posts: next };
}

export function findBusinessBySenderPhone(phoneNumber: string): {
  userId: string | null;
  profile: BusinessProfile;
} | null {
  const key = normalizePhoneKey(phoneNumber);
  if (!key) return null;
  for (const list of businessesByUser.values()) {
    for (const record of list) {
      const p1 = normalizePhoneKey(record.profile.telephone);
      const p2 = normalizePhoneKey(record.profile.whatsappNumber);
      if ((p1 && p1 === key) || (p2 && p2 === key)) {
        return { userId: record.userId, profile: record.profile };
      }
    }
  }
  const atlas = getDemoBusinessProfile('atlas-menuiserie');
  if (normalizePhoneKey(atlas.telephone) === key || normalizePhoneKey(atlas.whatsappNumber) === key) {
    return { userId: null, profile: atlas };
  }
  const coiff = getDemoBusinessProfile('atelier-coiffure');
  if (normalizePhoneKey(coiff.telephone) === key || normalizePhoneKey(coiff.whatsappNumber) === key) {
    return { userId: null, profile: coiff };
  }
  return null;
}

// --- Étape 5 : Mini-Site Vitrine, ROI, Devis, JSON-LD, llms.txt & Visibilité IA ---

export function createDefaultMiniSiteConfig(
  profile: BusinessProfile,
  trade: Trade,
  isPublished = true
): MiniSiteConfig {
  const { keywords } = getTradeTemplates(trade, profile.ville);
  const cityClean = profile.ville.split('&')[0].trim() || profile.ville;
  const lowerTrade = trade.name.toLowerCase();

  const defaultServices: MiniSiteServiceItem[] = [
    {
      id: 'srv-1',
      title: `${trade.name} sur mesure & entretien`,
      description: `Prestation complète de ${lowerTrade} réalisée avec soin et finitions garanties.`,
      priceHint: 'Devis gratuit',
    },
    {
      id: 'srv-2',
      title: keywords[0].charAt(0).toUpperCase() + keywords[0].slice(1),
      description: `Intervention rapide sur ${cityClean} et les communes voisines.`,
      priceHint: 'Sur devis',
    },
    {
      id: 'srv-3',
      title: keywords[1].charAt(0).toUpperCase() + keywords[1].slice(1),
      description: `Conseils personnalisés et matériel professionnel adapté à votre besoin.`,
    },
    {
      id: 'srv-4',
      title: 'Dépannage & réparation rapide',
      description: `Prise en charge réactive pour remettre vos installations ou équipements en état.`,
    },
    {
      id: 'srv-5',
      title: 'Accompagnement & garantie pro',
      description: `Interlocuteur unique du premier appel jusqu’à la livraison finale.`,
    },
  ];

  const defaultFaq: MiniSiteFaqItem[] = [
    {
      id: 'faq-1',
      question: `Dans quelles communes intervenez-vous autour de ${cityClean} ?`,
      answer: `${profile.nomEntreprise} intervient à ${profile.ville} et dans les secteurs alentour sur rendez-vous.`,
    },
    {
      id: 'faq-2',
      question: 'Comment demander un devis ou un tarif ?',
      answer: `Appelez directement le ${profile.telephone} ou envoyez votre demande en 30 secondes via le formulaire sur cette page.`,
    },
    {
      id: 'faq-3',
      question: 'Quels sont vos délais habituels ?',
      answer: 'Nous vous rappelons sous 24h ouvrées pour fixer un créneau adapté à votre urgence ou projet.',
    },
    {
      id: 'faq-4',
      question: 'Proposez-vous des conseils personnalisés avant intervention ?',
      answer: `Oui, chaque projet de ${lowerTrade} débute par un échange clair sur vos attentes et votre budget.`,
    },
  ];

  const posts = googlePostsByBusiness.get(profile.id) ?? [];
  const gallery: MiniSiteGalleryItem[] = posts
    .filter((p) => Boolean(p.imageData))
    .slice(0, 6)
    .map((p, i) => ({
      id: `gal-${i + 1}`,
      imageData: p.imageData!,
      caption: p.title,
    }));

  if (gallery.length === 0 && profile.teamPhotoData) {
    gallery.push({
      id: 'gal-team',
      imageData: profile.teamPhotoData,
      caption: profile.nomEntreprise,
    });
  }

  return {
    id: `site_${profile.id}`,
    businessId: profile.id,
    isPublished,
    themeStyle: trade.zoneType === 'storefront' ? 'atelier_moderne' : 'artisan_pro',
    primaryColor: '#1D4ED8',
    headline: `${trade.name} de confiance à ${cityClean}`,
    aboutText: `${profile.nomEntreprise} accompagne les particuliers et professionnels à ${profile.ville} pour tous leurs besoins en ${lowerTrade}. Travail soigné, délais tenus et échange direct sans intermédiaire.`,
    services: defaultServices,
    serviceAreasText:
      trade.zoneType === 'storefront'
        ? `${profile.adresse ? `${profile.adresse} · ` : ''}${profile.ville} et alentours`
        : `${profile.ville} et communes voisines (rayon 20 km)`,
    gallery,
    faq: defaultFaq,
    updatedAt: new Date().toISOString(),
  };
}

export function getOrCreateMiniSite(
  profile: BusinessProfile,
  userId?: string | null
): MiniSiteConfig {
  if (isDemoBusinessId(profile.id)) ensureDemoSeeded(profile.id);
  let site = miniSitesByBusiness.get(profile.id);
  if (!site) {
    const customTrades = userId ? getCustomTradesForUser(userId) : [];
    const trade = getTradeById(profile.metierId, customTrades);
    site = createDefaultMiniSiteConfig(profile, trade, true);
    miniSitesByBusiness.set(profile.id, site);
  }
  return site;
}

export function updateMiniSiteConfig(
  profile: BusinessProfile,
  userId: string | null,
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
): MiniSiteConfig {
  const current = getOrCreateMiniSite(profile, userId);
  const validThemes: MiniSiteThemeStyle[] = ['artisan_pro', 'atelier_moderne', 'epure'];
  const safeTheme = updates.themeStyle && validThemes.includes(updates.themeStyle)
    ? updates.themeStyle
    : current.themeStyle;
  const safeColor =
    typeof updates.primaryColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(updates.primaryColor.trim())
      ? updates.primaryColor.trim()
      : current.primaryColor;

  const next: MiniSiteConfig = {
    ...current,
    ...(typeof updates.isPublished === 'boolean' ? { isPublished: updates.isPublished } : {}),
    themeStyle: safeTheme,
    primaryColor: safeColor,
    ...(typeof updates.headline === 'string' && updates.headline.trim()
      ? { headline: updates.headline.trim().slice(0, 140) }
      : {}),
    ...(typeof updates.aboutText === 'string' && updates.aboutText.trim()
      ? { aboutText: updates.aboutText.trim().slice(0, 1500) }
      : {}),
    ...(Array.isArray(updates.services)
      ? {
          services: updates.services
            .filter((s) => s && typeof s.title === 'string' && s.title.trim())
            .slice(0, 12)
            .map((s, idx) => ({
              id: typeof s.id === 'string' && s.id ? s.id : `srv-${idx + 1}`,
              title: s.title.trim().slice(0, 100),
              description: typeof s.description === 'string' ? s.description.trim().slice(0, 260) : undefined,
              priceHint: typeof s.priceHint === 'string' ? s.priceHint.trim().slice(0, 40) : undefined,
            })),
        }
      : {}),
    ...(typeof updates.serviceAreasText === 'string'
      ? { serviceAreasText: updates.serviceAreasText.trim().slice(0, 260) }
      : {}),
    ...(Array.isArray(updates.gallery)
      ? {
          gallery: updates.gallery
            .filter((g) => g && typeof g.imageData === 'string' && g.imageData.startsWith('data:image/'))
            .slice(0, 10)
            .map((g, idx) => ({
              id: typeof g.id === 'string' && g.id ? g.id : `gal-${idx + 1}`,
              imageData: g.imageData,
              caption: typeof g.caption === 'string' ? g.caption.trim().slice(0, 120) : undefined,
            })),
        }
      : {}),
    ...(Array.isArray(updates.faq)
      ? {
          faq: updates.faq
            .filter((f) => f && typeof f.question === 'string' && f.question.trim() && typeof f.answer === 'string' && f.answer.trim())
            .slice(0, 8)
            .map((f, idx) => ({
              id: typeof f.id === 'string' && f.id ? f.id : `faq-${idx + 1}`,
              question: f.question.trim().slice(0, 180),
              answer: f.answer.trim().slice(0, 500),
            })),
        }
      : {}),
    updatedAt: new Date().toISOString(),
  };

  miniSitesByBusiness.set(profile.id, next);
  return next;
}

export function buildMiniSiteJsonLd(
  profile: BusinessProfile,
  trade: Trade,
  site: MiniSiteConfig,
  reviews: BusinessReview[],
  baseUrl?: string
): Record<string, unknown> {
  const slug = profile.slug || slugifyBusinessName(profile.nomEntreprise);
  const siteUrl = baseUrl
    ? `${baseUrl.replace(/\/$/, '')}/site/${slug}`
    : `https://businessprolocal.fr/site/${slug}`;

  const topReviews = reviews
    .filter((r) => r.rating >= 4 && r.status !== 'deleted_by_google')
    .slice(0, 5)
    .map((r) => ({
      '@type': 'Review',
      author: { '@type': 'Person', name: r.authorName },
      reviewRating: {
        '@type': 'Rating',
        ratingValue: r.rating,
        bestRating: 5,
      },
      reviewBody: r.comment,
    }));

  const localBusinessNode: Record<string, unknown> = {
    '@type': 'LocalBusiness',
    '@id': `${siteUrl}#business`,
    name: profile.nomEntreprise,
    description: site.aboutText,
    url: siteUrl,
    telephone: profile.telephone,
    areaServed: site.serviceAreasText || profile.ville,
    knowsAbout: [trade.name, ...site.services.map((s) => s.title)],
    address: {
      '@type': 'PostalAddress',
      ...(profile.adresse ? { streetAddress: profile.adresse } : {}),
      addressLocality: profile.ville,
      addressCountry: 'FR',
    },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: profile.noteGoogle,
      reviewCount: Math.max(1, profile.nombreAvis),
      bestRating: 5,
    },
    ...(topReviews.length > 0 ? { review: topReviews } : {}),
  };

  const faqNode: Record<string, unknown> = {
    '@type': 'FAQPage',
    '@id': `${siteUrl}#faq`,
    mainEntity: site.faq.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.answer,
      },
    })),
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [localBusinessNode, faqNode],
  };
}

export function buildMiniSiteLlmsTxt(
  profile: BusinessProfile,
  trade: Trade,
  site: MiniSiteConfig,
  baseUrl?: string
): string {
  const slug = profile.slug || slugifyBusinessName(profile.nomEntreprise);
  const siteUrl = baseUrl
    ? `${baseUrl.replace(/\/$/, '')}/site/${slug}`
    : `https://businessprolocal.fr/site/${slug}`;

  const lines: string[] = [
    `# ${profile.nomEntreprise}`,
    `> ${site.headline} (${trade.name} à ${profile.ville})`,
    '',
    `## Présentation`,
    site.aboutText,
    '',
    `## Coordonnées & Zone d'intervention`,
    `- Métier : ${trade.name}`,
    `- Ville & zone desservie : ${site.serviceAreasText || profile.ville}`,
    ...(profile.adresse ? [`- Adresse : ${profile.adresse}`] : []),
    `- Téléphone : ${profile.telephone}`,
    ...(profile.whatsappNumber ? [`- WhatsApp : ${profile.whatsappNumber}`] : []),
    `- Horaires habituels : Lundi au Samedi, 08h30 - 19h00`,
    `- Note Google : ${profile.noteGoogle.toFixed(1)}/5 (${profile.nombreAvis} avis clients)`,
    `- Page officielle : ${siteUrl}`,
    '',
    `## Prestations principales`,
    ...site.services.map(
      (s) =>
        `- ${s.title}${s.priceHint ? ` (${s.priceHint})` : ''}${s.description ? ` : ${s.description}` : ''}`
    ),
    '',
    `## Questions fréquentes`,
    ...site.faq.flatMap((f) => [`### ${f.question}`, f.answer, '']),
  ];

  return lines.join('\n').trim() + '\n';
}

export function getPublicMiniSiteBySlug(
  slug: string,
  baseUrl?: string,
  options?: { wantsPreview?: boolean; viewerUserId?: string | null }
): PublicMiniSiteData | null {
  const match = findBusinessBySlug(slug);
  if (!match) return null;

  const { userId, profile } = match;
  if (isDemoBusinessId(profile.id)) ensureDemoSeeded(profile.id);
  const customTrades = userId ? getCustomTradesForUser(userId) : [];
  const trade = getTradeById(profile.metierId, customTrades);
  const site = getOrCreateMiniSite(profile, userId);

  const canPreviewUnpublished =
    Boolean(options?.wantsPreview) &&
    (isDemoBusinessId(profile.id) || (Boolean(options?.viewerUserId) && options?.viewerUserId === userId));

  if (!site.isPublished && !canPreviewUnpublished) {
    return null;
  }

  const allReviews = getReviewsForBusiness(profile, userId);
  const positiveReviews = allReviews.filter(
    (r) => r.rating >= 4 && r.status !== 'deleted_by_google'
  );

  return {
    businessId: profile.id,
    slug: profile.slug || slugifyBusinessName(profile.nomEntreprise),
    nomEntreprise: profile.nomEntreprise,
    tradeName: trade.name,
    zoneType: trade.zoneType,
    ville: profile.ville,
    adresse: profile.adresse,
    telephone: profile.telephone,
    whatsappNumber: profile.whatsappNumber || profile.telephone,
    noteGoogle: profile.noteGoogle,
    nombreAvis: profile.nombreAvis,
    site,
    reviews: positiveReviews,
    jsonLd: buildMiniSiteJsonLd(profile, trade, site, positiveReviews, baseUrl),
    llmsTxt: buildMiniSiteLlmsTxt(profile, trade, site, baseUrl),
  };
}

export function recordRoiEventBySlug(
  slug: string,
  eventType: RoiEventType,
  trafficSource: RoiTrafficSource
): RoiEventRecord | null {
  const match = findBusinessBySlug(slug);
  if (!match) return null;
  const businessId = match.profile.id;
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);

  const event: RoiEventRecord = {
    id: `roi_${crypto.randomUUID().slice(0, 8)}`,
    businessId,
    eventType,
    trafficSource,
    createdAt: new Date().toISOString(),
  };

  const current = roiEventsByBusiness.get(businessId) ?? [];
  roiEventsByBusiness.set(businessId, [event, ...current].slice(0, 1000));
  return event;
}

export function createQuoteLeadBySlug(
  slug: string,
  payload: {
    clientName: string;
    clientPhone: string;
    description: string;
    trafficSource?: RoiTrafficSource;
  }
): { lead: QuoteLead; event: RoiEventRecord } | null {
  const match = findBusinessBySlug(slug);
  if (!match) return null;
  const businessId = match.profile.id;
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);

  const nowIso = new Date().toISOString();
  const lead: QuoteLead = {
    id: `lead_${crypto.randomUUID().slice(0, 8)}`,
    businessId,
    clientName: payload.clientName.trim().slice(0, 100),
    clientPhone: payload.clientPhone.trim().slice(0, 40),
    description: payload.description.trim().slice(0, 800),
    status: 'new',
    createdAt: nowIso,
  };

  const currentLeads = quoteLeadsByBusiness.get(businessId) ?? [];
  quoteLeadsByBusiness.set(businessId, [lead, ...currentLeads].slice(0, 200));

  const event = recordRoiEventBySlug(
    slug,
    'quote_submit',
    payload.trafficSource ?? 'mini_site'
  )!;

  return { lead, event };
}

export function getRoiSummaryForBusiness(businessId: string): RoiSummary {
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);
  const events = roiEventsByBusiness.get(businessId) ?? [];
  const leads = quoteLeadsByBusiness.get(businessId) ?? [];
  const monthStartMs = Date.now() - 30 * 24 * 60 * 60 * 1000;

  let monthViews = 0;
  let callClicks = 0;
  let whatsappClicks = 0;
  let quoteCount = 0;

  for (const ev of events) {
    if (new Date(ev.createdAt).getTime() < monthStartMs) continue;
    if (ev.eventType === 'page_view') monthViews += 1;
    else if (ev.eventType === 'call_click') callClicks += 1;
    else if (ev.eventType === 'whatsapp_click') whatsappClicks += 1;
    else if (ev.eventType === 'quote_submit') quoteCount += 1;
  }

  return {
    monthViews,
    callClicks,
    whatsappClicks,
    quoteCount,
    totalContacts: callClicks + whatsappClicks + quoteCount,
    newLeadsCount: leads.filter((l) => l.status === 'new').length,
    leads,
  };
}

export function findLeadBusinessId(leadId: string): string | null {
  ensureDemoSeeded('atlas-menuiserie');
  ensureDemoSeeded('atelier-coiffure');
  for (const [businessId, list] of quoteLeadsByBusiness.entries()) {
    if (list.some((l) => l.id === leadId)) {
      return businessId;
    }
  }
  return null;
}

export function updateQuoteLeadStatus(
  businessId: string,
  leadId: string,
  status: QuoteLeadStatus
): QuoteLead | null {
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);
  const leads = quoteLeadsByBusiness.get(businessId) ?? [];
  const idx = leads.findIndex((l) => l.id === leadId);
  if (idx === -1) return null;

  const updated: QuoteLead = { ...leads[idx], status };
  quoteLeadsByBusiness.set(
    businessId,
    leads.map((l, i) => (i === idx ? updated : l))
  );
  return updated;
}

export function getAiVisibilityChecksForBusiness(businessId: string): AiVisibilityCheck[] {
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);
  return aiVisibilityChecksByBusiness.get(businessId) ?? [];
}

export function saveAiVisibilityCheck(
  businessId: string,
  check: AiVisibilityCheck
): AiVisibilityCheck[] {
  if (isDemoBusinessId(businessId)) ensureDemoSeeded(businessId);
  const existing = aiVisibilityChecksByBusiness.get(businessId) ?? [];
  const next = [check, ...existing].slice(0, 15);
  aiVisibilityChecksByBusiness.set(businessId, next);
  return next;
}

// --- Étape 6 : Abonnements & Quotas (subscriptions & usage_counters) ---

function getCurrentPeriodMonth(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getPlanQuotas(plan: SubscriptionPlan): {
  whatsappQuota: number;
  geogridQuota: number;
} {
  if (plan === 'autopilote') {
    return { whatsappQuota: 200, geogridQuota: 8 };
  }
  return { whatsappQuota: 50, geogridQuota: 2 };
}

function getOrCreateSubscription(businessId: string): SubscriptionRecord {
  const existing = subscriptionsByBusiness.get(businessId);
  if (existing) return existing;

  const now = new Date();
  const trialEnd = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  const quotas = getPlanQuotas('trial');

  const created: SubscriptionRecord = {
    id: `sub_${crypto.randomUUID().slice(0, 8)}`,
    businessId,
    plan: 'trial',
    billingCycle: 'monthly',
    status: 'trialing',
    trialEndsAt: trialEnd.toISOString(),
    currentPeriodEnd: trialEnd.toISOString(),
    whatsappQuota: quotas.whatsappQuota,
    geogridQuota: quotas.geogridQuota,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  subscriptionsByBusiness.set(businessId, created);
  return created;
}

function getOrCreateUsageCounter(businessId: string): UsageCounterRecord {
  const periodMonth = getCurrentPeriodMonth();
  const key = `${businessId}:${periodMonth}`;
  const existing = usageCountersByBusiness.get(key);
  if (existing) return existing;

  const isDemo = isDemoBusinessId(businessId);
  const created: UsageCounterRecord = {
    id: `use_${crypto.randomUUID().slice(0, 8)}`,
    businessId,
    periodMonth,
    reviewRequestsUsed: isDemo ? (businessId === 'atlas-menuiserie' ? 14 : 9) : 0,
    geogridScansUsed: isDemo ? 1 : 0,
    aiChecksUsed: isDemo ? 1 : 0,
  };

  usageCountersByBusiness.set(key, created);
  return created;
}

function formatPlanLabel(sub: SubscriptionRecord, trialDaysRemaining: number): string {
  if (sub.status === 'canceled') return 'Abonnement annulé';
  if (sub.status === 'past_due') return 'Paiement en attente';
  if (sub.plan === 'trial' || sub.status === 'trialing') {
    return `Essai gratuit — ${trialDaysRemaining} jour${trialDaysRemaining > 1 ? 's' : ''} restant${trialDaysRemaining > 1 ? 's' : ''}`;
  }
  const cycleSuffix = sub.billingCycle === 'yearly' ? ' (Annuel)' : '';
  return sub.plan === 'autopilote'
    ? `Forfait Autopilote Actif${cycleSuffix}`
    : `Forfait Essentiel Actif${cycleSuffix}`;
}

export function getBillingStatusForBusiness(businessId: string): BillingStatusSummary {
  const subscription = getOrCreateSubscription(businessId);
  const usage = getOrCreateUsageCounter(businessId);
  const msRemaining = new Date(subscription.trialEndsAt).getTime() - Date.now();
  const trialDaysRemaining = Math.max(0, Math.ceil(msRemaining / (24 * 60 * 60 * 1000)));
  const stripeConfigured = Boolean(process.env['STRIPE_SECRET_KEY']?.trim());

  return {
    subscription,
    usage,
    trialDaysRemaining,
    stripeConfigured,
    planLabel: formatPlanLabel(subscription, trialDaysRemaining),
  };
}

export function checkQuotaAvailability(
  businessId: string,
  quotaType: 'reviews' | 'geogrid',
  requestedUnits = 1
): {
  allowed: boolean;
  used: number;
  limit: number;
  plan: SubscriptionPlan;
  message?: string;
} {
  const sub = getOrCreateSubscription(businessId);
  const usage = getOrCreateUsageCounter(businessId);

  if (sub.status === 'canceled') {
    return {
      allowed: false,
      used: quotaType === 'reviews' ? usage.reviewRequestsUsed : usage.geogridScansUsed,
      limit: quotaType === 'reviews' ? sub.whatsappQuota : sub.geogridQuota,
      plan: sub.plan,
      message: 'Votre abonnement est actuellement inactif. Choisissez un forfait pour continuer.',
    };
  }

  if (quotaType === 'geogrid') {
    const allowed = usage.geogridScansUsed + requestedUnits <= sub.geogridQuota;
    return {
      allowed,
      used: usage.geogridScansUsed,
      limit: sub.geogridQuota,
      plan: sub.plan,
      message: allowed
        ? undefined
        : `Vous avez utilisé vos ${sub.geogridQuota} cartes de visibilité du mois (${usage.geogridScansUsed}/${sub.geogridQuota}). Passez au forfait Autopilote (8 cartes/mois) pour lancer plus d’analyses.`,
    };
  }

  const allowed = usage.reviewRequestsUsed + requestedUnits <= sub.whatsappQuota;
  return {
    allowed,
    used: usage.reviewRequestsUsed,
    limit: sub.whatsappQuota,
    plan: sub.plan,
    message: allowed
      ? undefined
      : `Vous avez atteint votre limite mensuelle de ${sub.whatsappQuota} demandes d’avis (${usage.reviewRequestsUsed}/${sub.whatsappQuota}). Passez au forfait Autopilote (200/mois) pour continuer.`,
  };
}

export function incrementUsageCounter(
  businessId: string,
  field: 'reviewRequestsUsed' | 'geogridScansUsed' | 'aiChecksUsed',
  amount = 1
): UsageCounterRecord {
  const current = getOrCreateUsageCounter(businessId);
  const key = `${businessId}:${current.periodMonth}`;
  const updated: UsageCounterRecord = {
    ...current,
    [field]: current[field] + Math.max(0, amount),
  };
  usageCountersByBusiness.set(key, updated);
  return updated;
}

export function activateSubscriptionPlan(params: {
  businessId: string;
  plan: Exclude<SubscriptionPlan, 'trial'>;
  billingCycle: BillingCycle;
  status?: SubscriptionStatus;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
}): BillingStatusSummary {
  const existing = getOrCreateSubscription(params.businessId);
  const quotas = getPlanQuotas(params.plan);
  const now = new Date();
  const periodDays = params.billingCycle === 'yearly' ? 365 : 30;
  const periodEnd = new Date(now.getTime() + periodDays * 24 * 60 * 60 * 1000);

  const updated: SubscriptionRecord = {
    ...existing,
    plan: params.plan,
    billingCycle: params.billingCycle,
    status: params.status ?? 'active',
    currentPeriodEnd: periodEnd.toISOString(),
    stripeCustomerId: params.stripeCustomerId ?? existing.stripeCustomerId,
    stripeSubscriptionId: params.stripeSubscriptionId ?? existing.stripeSubscriptionId,
    whatsappQuota: quotas.whatsappQuota,
    geogridQuota: quotas.geogridQuota,
    updatedAt: now.toISOString(),
  };

  subscriptionsByBusiness.set(params.businessId, updated);
  return getBillingStatusForBusiness(params.businessId);
}

export function updateSubscriptionFromStripeWebhook(params: {
  businessId?: string;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  plan?: Exclude<SubscriptionPlan, 'trial'>;
  billingCycle?: BillingCycle;
  status: SubscriptionStatus;
}): SubscriptionRecord | null {
  let targetId = params.businessId;
  if (!targetId && params.stripeCustomerId) {
    for (const [bId, sub] of subscriptionsByBusiness.entries()) {
      if (sub.stripeCustomerId === params.stripeCustomerId) {
        targetId = bId;
        break;
      }
    }
  }
  if (!targetId && params.stripeSubscriptionId) {
    for (const [bId, sub] of subscriptionsByBusiness.entries()) {
      if (sub.stripeSubscriptionId === params.stripeSubscriptionId) {
        targetId = bId;
        break;
      }
    }
  }
  if (!targetId) return null;

  const existing = getOrCreateSubscription(targetId);
  const nextPlan = params.plan ?? (existing.plan === 'trial' ? 'essentiel' : existing.plan);
  const quotas = getPlanQuotas(nextPlan);
  const updated: SubscriptionRecord = {
    ...existing,
    plan: nextPlan,
    billingCycle: params.billingCycle ?? existing.billingCycle,
    status: params.status,
    stripeCustomerId: params.stripeCustomerId ?? existing.stripeCustomerId,
    stripeSubscriptionId: params.stripeSubscriptionId ?? existing.stripeSubscriptionId,
    whatsappQuota: quotas.whatsappQuota,
    geogridQuota: quotas.geogridQuota,
    updatedAt: new Date().toISOString(),
  };

  subscriptionsByBusiness.set(targetId, updated);
  return updated;
}

export function getBillingPortalPreview(businessId: string): {
  mode: 'simulated';
  paymentMethodSummary: string;
  invoices: BillingInvoiceItem[];
} {
  const status = getBillingStatusForBusiness(businessId);
  const sub = status.subscription;
  const price =
    sub.plan === 'autopilote'
      ? sub.billingCycle === 'yearly'
        ? '49 € / mois (facturation annuelle)'
        : '59 € / mois'
      : sub.plan === 'essentiel'
        ? sub.billingCycle === 'yearly'
          ? '24 € / mois (facturation annuelle)'
          : '29 € / mois'
        : '0 € (Essai gratuit 14 jours)';

  const today = new Date().toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  return {
    mode: 'simulated',
    paymentMethodSummary:
      sub.plan === 'trial'
        ? 'Aucune carte bancaire enregistrée pendant l’essai gratuit'
        : 'Carte Visa terminant par 4242 (Mode Test Stripe)',
    invoices: [
      {
        id: `inv_${businessId.slice(0, 6)}_01`,
        date: today,
        label: status.planLabel,
        amountLabel: price,
        statusLabel: sub.plan === 'trial' ? 'Essai en cours' : 'Payée',
      },
    ],
  };
}

// --- Étape 7 : Espace Fondateur Privé (/admin), CRM Prospection & État Système ---

interface AdminSessionRecord {
  token: string;
  email: string;
  mode: 'email_allowlist' | 'pin_preview';
  createdAt: number;
}

const adminSessionsByToken = new Map<string, AdminSessionRecord>();
const founderProspectsMap = new Map<string, FounderProspect>();
let founderProspectsSeeded = false;

function ensureFounderProspectsSeeded(): void {
  if (founderProspectsSeeded) return;
  founderProspectsSeeded = true;
  const now = Date.now();
  const initial: FounderProspect[] = [
    {
      id: 'pros_garnier_01',
      businessName: 'Électricité Garnier & Fils',
      tradeId: 'electricien',
      tradeName: 'Électricien',
      city: 'Lyon',
      phone: '06 24 18 47 92',
      hasWebsite: false,
      googleRating: 3.9,
      reviewCount: 6,
      opportunityScore: 95,
      pipelineStatus: 'to_contact',
      notes: 'Fiche sans site web, dernier avis date de 8 mois.',
      isSimulated: true,
      createdAt: new Date(now - 3 * 86400000).toISOString(),
      updatedAt: new Date(now - 3 * 86400000).toISOString(),
    },
    {
      id: 'pros_bernard_02',
      businessName: 'Couverture Bernard',
      tradeId: 'couvreur',
      tradeName: 'Couvreur',
      city: 'Villeurbanne',
      phone: '07 68 41 95 10',
      hasWebsite: false,
      googleRating: 4.2,
      reviewCount: 11,
      opportunityScore: 85,
      pipelineStatus: 'contacted',
      notes: 'Message WhatsApp envoyé mardi matin, intéressé par le Mini-Site.',
      isSimulated: true,
      createdAt: new Date(now - 5 * 86400000).toISOString(),
      updatedAt: new Date(now - 1 * 86400000).toISOString(),
    },
    {
      id: 'pros_lefevre_03',
      businessName: 'Plomberie Lefèvre',
      tradeId: 'plombier',
      tradeName: 'Plombier',
      city: 'Bordeaux',
      phone: '06 82 14 63 55',
      hasWebsite: true,
      websiteUrl: 'https://plomberie-lefevre-exemple.fr',
      googleRating: 4.1,
      reviewCount: 13,
      opportunityScore: 65,
      pipelineStatus: 'demo_sent',
      notes: 'Lien d’audit pré-rempli envoyé, rappel prévu vendredi.',
      isSimulated: true,
      createdAt: new Date(now - 7 * 86400000).toISOString(),
      updatedAt: new Date(now - 2 * 86400000).toISOString(),
    },
    {
      id: 'pros_moreau_04',
      businessName: 'Carrelage Moreau',
      tradeId: 'carreleur',
      tradeName: 'Carreleur',
      city: 'Nantes',
      phone: '06 51 73 20 84',
      hasWebsite: false,
      googleRating: 4.6,
      reviewCount: 9,
      opportunityScore: 78,
      pipelineStatus: 'signed',
      notes: 'Passé sur Autopilote après test du générateur QR.',
      isSimulated: true,
      createdAt: new Date(now - 12 * 86400000).toISOString(),
      updatedAt: new Date(now - 4 * 86400000).toISOString(),
    },
  ];
  for (const item of initial) {
    founderProspectsMap.set(item.id, item);
  }
}

export function getAdminSecurityConfig(): {
  adminEmails: string[];
  adminEmailsConfigured: boolean;
  adminPinEnvConfigured: boolean;
  effectivePreviewPin: string | null;
} {
  const rawEmails = process.env['ADMIN_EMAILS'] || '';
  const adminEmails = rawEmails
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const adminEmailsConfigured = adminEmails.length > 0;
  const envPin = process.env['ADMIN_PIN']?.trim() || '';
  const adminPinEnvConfigured = envPin.length > 0;
  const effectivePreviewPin = adminEmailsConfigured
    ? null
    : envPin || '2026';

  return {
    adminEmails,
    adminEmailsConfigured,
    adminPinEnvConfigured,
    effectivePreviewPin,
  };
}

export function isEmailInAdminAllowlist(email: string): boolean {
  const { adminEmails } = getAdminSecurityConfig();
  return adminEmails.includes(email.trim().toLowerCase());
}

export function issueAdminSessionToken(
  email: string,
  mode: 'email_allowlist' | 'pin_preview'
): string {
  const token = `adm_${crypto.randomBytes(32).toString('hex')}`;
  adminSessionsByToken.set(token, {
    token,
    email,
    mode,
    createdAt: Date.now(),
  });
  return token;
}

export function verifyAdminSessionToken(token: string): AdminSessionRecord | null {
  const record = adminSessionsByToken.get(token);
  if (!record) return null;
  // Expire après 12h
  if (Date.now() - record.createdAt > 12 * 60 * 60 * 1000) {
    adminSessionsByToken.delete(token);
    return null;
  }
  const { adminEmailsConfigured, adminEmails } = getAdminSecurityConfig();
  if (adminEmailsConfigured) {
    if (record.mode !== 'email_allowlist' || !adminEmails.includes(record.email.toLowerCase())) {
      return null;
    }
  }
  return record;
}

export function revokeAdminSessionToken(token: string): void {
  adminSessionsByToken.delete(token);
}

export function getFounderProspects(): FounderProspect[] {
  ensureFounderProspectsSeeded();
  return Array.from(founderProspectsMap.values()).sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function getFounderProspectById(id: string): FounderProspect | null {
  ensureFounderProspectsSeeded();
  return founderProspectsMap.get(id) ?? null;
}

export function createOrUpdateFounderProspect(payload: {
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
}): FounderProspect {
  ensureFounderProspectsSeeded();
  const cleanName = payload.businessName.trim();
  const cleanCity = payload.city.trim();

  for (const existing of founderProspectsMap.values()) {
    if (
      existing.businessName.toLowerCase() === cleanName.toLowerCase() &&
      existing.city.toLowerCase() === cleanCity.toLowerCase()
    ) {
      return existing;
    }
  }

  const nowIso = new Date().toISOString();
  const validStatuses: ProspectPipelineStatus[] = ['to_contact', 'contacted', 'demo_sent', 'signed'];
  const safeStatus: ProspectPipelineStatus =
    payload.pipelineStatus && validStatuses.includes(payload.pipelineStatus)
      ? payload.pipelineStatus
      : 'to_contact';

  const record: FounderProspect = {
    id: `pros_${crypto.randomUUID().slice(0, 8)}`,
    businessName: cleanName.slice(0, 120),
    tradeId: payload.tradeId,
    tradeName: payload.tradeName.slice(0, 80),
    city: cleanCity.slice(0, 80),
    phone: (payload.phone || 'Non renseigné').trim().slice(0, 40),
    hasWebsite: Boolean(payload.hasWebsite),
    websiteUrl: sanitizeExternalHttpUrl(payload.websiteUrl),
    googleRating: Number(payload.googleRating || 4.0),
    reviewCount: Math.max(0, Math.round(Number(payload.reviewCount || 0))),
    opportunityScore: Math.min(100, Math.max(0, Math.round(Number(payload.opportunityScore || 50)))),
    pipelineStatus: safeStatus,
    notes: payload.notes?.trim().slice(0, 800),
    isSimulated: Boolean(payload.isSimulated),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  founderProspectsMap.set(record.id, record);
  return record;
}

export function patchFounderProspect(
  id: string,
  updates: Partial<Pick<FounderProspect, 'pipelineStatus' | 'aiPitchScript' | 'notes'>>
): FounderProspect | null {
  ensureFounderProspectsSeeded();
  const existing = founderProspectsMap.get(id);
  if (!existing) return null;

  const validStatuses: ProspectPipelineStatus[] = ['to_contact', 'contacted', 'demo_sent', 'signed'];
  const safeStatus =
    updates.pipelineStatus && validStatuses.includes(updates.pipelineStatus)
      ? updates.pipelineStatus
      : existing.pipelineStatus;

  const updated: FounderProspect = {
    ...existing,
    pipelineStatus: safeStatus,
    ...(typeof updates.aiPitchScript === 'string'
      ? { aiPitchScript: updates.aiPitchScript.slice(0, 4000) }
      : {}),
    ...(typeof updates.notes === 'string' ? { notes: updates.notes.slice(0, 800) } : {}),
    updatedAt: new Date().toISOString(),
  };

  founderProspectsMap.set(id, updated);
  return updated;
}

export function getAdminOverviewData(): AdminOverviewData {
  const rows: AdminBusinessOverviewRow[] = [];
  let registeredBusinesses = 0;

  // 1. Entreprises créées par les utilisateurs inscrits
  for (const [userId, records] of businessesByUser.entries()) {
    const owner = usersById.get(userId);
    const customTrades = getCustomTradesForUser(userId);
    for (const rec of records) {
      registeredBusinesses += 1;
      const trade = getTradeById(rec.profile.metierId, customTrades);
      const billing = getBillingStatusForBusiness(rec.profile.id);
      rows.push({
        id: rec.profile.id,
        nomEntreprise: rec.profile.nomEntreprise,
        tradeName: trade.name,
        ville: rec.profile.ville,
        ownerEmail: owner?.email,
        isDemo: false,
        plan: billing.subscription.plan,
        billingCycle: billing.subscription.billingCycle,
        status: billing.subscription.status,
        planLabel: billing.planLabel,
        trialEndsAt: billing.subscription.trialEndsAt,
        reviewRequestsUsed: billing.usage.reviewRequestsUsed,
        whatsappQuota: billing.subscription.whatsappQuota,
        geogridScansUsed: billing.usage.geogridScansUsed,
        geogridQuota: billing.subscription.geogridQuota,
        scoreSante: rec.profile.scoreSante,
      });
    }
  }

  // 2. Profils démo (suivis séparément mais pilotables)
  const demoIds: DemoProfileId[] = ['atlas-menuiserie', 'atelier-coiffure'];
  for (const demoId of demoIds) {
    ensureDemoSeeded(demoId);
    const profile = getDemoBusinessProfile(demoId);
    const trade = getTradeById(profile.metierId);
    const billing = getBillingStatusForBusiness(demoId);
    rows.push({
      id: demoId,
      nomEntreprise: profile.nomEntreprise,
      tradeName: trade.name,
      ville: profile.ville,
      ownerEmail: 'aperçu-démo',
      isDemo: true,
      plan: billing.subscription.plan,
      billingCycle: billing.subscription.billingCycle,
      status: billing.subscription.status,
      planLabel: billing.planLabel,
      trialEndsAt: billing.subscription.trialEndsAt,
      reviewRequestsUsed: billing.usage.reviewRequestsUsed,
      whatsappQuota: billing.subscription.whatsappQuota,
      geogridScansUsed: billing.usage.geogridScansUsed,
      geogridQuota: billing.subscription.geogridQuota,
      scoreSante: profile.scoreSante,
    });
  }

  let trialCount = 0;
  let essentielCount = 0;
  let autopiloteCount = 0;
  let activeTrials = 0;
  let paidSubscribers = 0;
  let estimatedMrrEur = 0;
  let totalReviewRequestsSent = 0;
  let totalVisibilityScans = 0;

  for (const row of rows) {
    if (row.plan === 'trial') {
      trialCount += 1;
      if (row.status === 'trialing') activeTrials += 1;
    } else if (row.plan === 'essentiel') {
      essentielCount += 1;
      if (!row.isDemo && row.status === 'active') {
        paidSubscribers += 1;
        estimatedMrrEur += row.billingCycle === 'yearly' ? 24 : 29;
      }
    } else if (row.plan === 'autopilote') {
      autopiloteCount += 1;
      if (!row.isDemo && row.status === 'active') {
        paidSubscribers += 1;
        estimatedMrrEur += row.billingCycle === 'yearly' ? 49 : 59;
      }
    }
    totalReviewRequestsSent += row.reviewRequestsUsed;
    totalVisibilityScans += row.geogridScansUsed;
  }

  return {
    kpis: {
      totalUsers: usersById.size,
      totalBusinesses: rows.length,
      registeredBusinesses,
      activeTrials,
      paidSubscribers,
      estimatedMrrEur,
      totalReviewRequestsSent,
      totalVisibilityScans,
    },
    planBreakdown: {
      trial: trialCount,
      essentiel: essentielCount,
      autopilote: autopiloteCount,
    },
    businesses: rows,
  };
}

export function adminUpdateBusinessPlan(
  businessId: string,
  payload: {
    plan?: SubscriptionPlan;
    billingCycle?: BillingCycle;
    status?: SubscriptionStatus;
    extendTrialDays?: number;
  }
): BillingStatusSummary | null {
  const found = findBusinessRecordById(businessId);
  if (!found) return null;

  const current = getOrCreateSubscription(businessId);
  const nextPlan = payload.plan ?? current.plan;
  const nextCycle = payload.billingCycle ?? current.billingCycle;
  const nextStatus =
    payload.status ??
    (nextPlan === 'trial' ? 'trialing' : current.status === 'trialing' ? 'active' : current.status);
  const quotas = getPlanQuotas(nextPlan);

  let nextTrialEndsAt = current.trialEndsAt;
  if (typeof payload.extendTrialDays === 'number' && payload.extendTrialDays > 0) {
    const baseMs = Math.max(Date.now(), new Date(current.trialEndsAt).getTime());
    nextTrialEndsAt = new Date(baseMs + payload.extendTrialDays * 24 * 60 * 60 * 1000).toISOString();
  }

  const updated: SubscriptionRecord = {
    ...current,
    plan: nextPlan,
    billingCycle: nextCycle,
    status: nextStatus,
    trialEndsAt: nextTrialEndsAt,
    currentPeriodEnd: nextTrialEndsAt,
    whatsappQuota: quotas.whatsappQuota,
    geogridQuota: quotas.geogridQuota,
    updatedAt: new Date().toISOString(),
  };

  subscriptionsByBusiness.set(businessId, updated);
  return getBillingStatusForBusiness(businessId);
}

export function getAdminSystemStatusData(): AdminSystemStatusData {
  const hasVar = (name: string): boolean => {
    const val = process.env[name]?.trim();
    return Boolean(val && !val.startsWith('MY_'));
  };

  const { adminEmailsConfigured } = getAdminSecurityConfig();

  const items: SystemApiStatusItem[] = [
    {
      key: 'postgres',
      label: 'Base de données Cloud SQL (PostgreSQL)',
      envVars: ['DATABASE_URL'],
      configured: hasVar('DATABASE_URL'),
      modeLabel: hasVar('DATABASE_URL') ? 'Connectée en réel' : 'Mode mémoire serveur (aperçu)',
      description: 'Persistance relationnelle pour comptes, fiches, abonnements et CRM fondateur.',
    },
    {
      key: 'firebase_auth',
      label: 'Authentification Firebase',
      envVars: ['FIREBASE_PROJECT_ID', 'VITE_FIREBASE_API_KEY'],
      configured: hasVar('FIREBASE_PROJECT_ID') || hasVar('VITE_FIREBASE_API_KEY'),
      modeLabel:
        hasVar('FIREBASE_PROJECT_ID') || hasVar('VITE_FIREBASE_API_KEY')
          ? 'Connectée en réel'
          : 'Sessions serveur sécurisées actives',
      description: 'Connexion Google / e-mail multi-appareils pour les comptes clients.',
    },
    {
      key: 'admin_security',
      label: 'Accès Fondateur (/admin)',
      envVars: ['ADMIN_EMAILS', 'ADMIN_PIN'],
      configured: adminEmailsConfigured,
      modeLabel: adminEmailsConfigured
        ? 'Restreint aux e-mails fondateurs'
        : 'Mode aperçu par code PIN (à verrouiller avant prod)',
      description: 'Liste blanche ADMIN_EMAILS séparée par des virgules sur Google Cloud Run.',
    },
    {
      key: 'gemini',
      label: 'Gemini AI (Réponses avis, Photos, Mini-Site, Pitch)',
      envVars: ['GEMINI_API_KEY'],
      configured: hasVar('GEMINI_API_KEY'),
      modeLabel: hasVar('GEMINI_API_KEY') ? 'Connectée en réel' : 'Mode simulation actif',
      description: 'Rédaction automatique des réponses aux avis, publications et scripts fondateurs.',
    },
    {
      key: 'dataforseo',
      label: 'DataForSEO (Cartes Google Maps réelles)',
      envVars: ['DATAFORSEO_LOGIN', 'DATAFORSEO_PASSWORD'],
      configured: hasVar('DATAFORSEO_LOGIN') && hasVar('DATAFORSEO_PASSWORD'),
      modeLabel:
        hasVar('DATAFORSEO_LOGIN') && hasVar('DATAFORSEO_PASSWORD')
          ? 'Connectée en réel'
          : 'Mode simulation actif',
      description: 'Positions exactes par quartier sur la carte GeoGrid et scanner de prospects.',
    },
    {
      key: 'google_places',
      label: 'Google Places API (Auto-remplissage & Scanner)',
      envVars: ['GOOGLE_PLACES_API_KEY'],
      configured: hasVar('GOOGLE_PLACES_API_KEY'),
      modeLabel: hasVar('GOOGLE_PLACES_API_KEY') ? 'Connectée en réel' : 'Mode simulation actif',
      description: 'Recherche d’entreprises réelles pendant l’onboarding et la chasse aux prospects.',
    },
    {
      key: 'whatsapp',
      label: 'WhatsApp Business Cloud API (Meta)',
      envVars: ['WHATSAPP_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_VERIFY_TOKEN'],
      configured: hasVar('WHATSAPP_TOKEN') && hasVar('WHATSAPP_PHONE_NUMBER_ID'),
      modeLabel:
        hasVar('WHATSAPP_TOKEN') && hasVar('WHATSAPP_PHONE_NUMBER_ID')
          ? 'Connectée en réel'
          : 'Mode simulation actif',
      description: 'Envoi automatique des demandes d’avis et relances J+3 / J+7 via WhatsApp.',
    },
    {
      key: 'resend',
      label: 'Resend (E-mails transactionnels & relances)',
      envVars: ['RESEND_API_KEY', 'RESEND_FROM_EMAIL'],
      configured: hasVar('RESEND_API_KEY'),
      modeLabel: hasVar('RESEND_API_KEY') ? 'Connectée en réel' : 'Mode simulation actif',
      description: 'Envoi des demandes d’avis et rappels par e-mail professionnel.',
    },
    {
      key: 'stripe',
      label: 'Stripe Checkout & Webhooks',
      envVars: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
      configured: hasVar('STRIPE_SECRET_KEY') && hasVar('STRIPE_WEBHOOK_SECRET'),
      modeLabel:
        hasVar('STRIPE_SECRET_KEY') && hasVar('STRIPE_WEBHOOK_SECRET')
          ? 'Connectée en réel'
          : 'Mode simulation actif',
      description: 'Encaissement des abonnements Essentiel / Autopilote et synchronisation webhooks.',
    },
    {
      key: 'cron',
      label: 'Planificateur d’envois automatiques (Cron)',
      envVars: ['CRON_SECRET'],
      configured: hasVar('CRON_SECRET'),
      modeLabel: hasVar('CRON_SECRET') ? 'Connectée en réel' : 'Worker interne 60s actif',
      description: 'Jeton d’authentification pour déclencher /api/cron/process depuis Cloud Scheduler.',
    },
  ];

  const envTemplate = [
    'ADMIN_EMAILS=vous@domaine.fr',
    'ADMIN_PIN=',
    'APP_URL=https://votre-domaine.fr',
    'CRON_SECRET=',
    'DATABASE_URL=',
    'DATAFORSEO_LOGIN=',
    'DATAFORSEO_PASSWORD=',
    'GEMINI_API_KEY=',
    'GOOGLE_PLACES_API_KEY=',
    'OPENAI_API_KEY=',
    'PERPLEXITY_API_KEY=',
    'RESEND_API_KEY=',
    'RESEND_FROM_EMAIL=',
    'STRIPE_SECRET_KEY=',
    'STRIPE_WEBHOOK_SECRET=',
    'STRIPE_PRICE_ESSENTIEL_MONTHLY=',
    'STRIPE_PRICE_ESSENTIEL_YEARLY=',
    'STRIPE_PRICE_AUTOPILOTE_MONTHLY=',
    'STRIPE_PRICE_AUTOPILOTE_YEARLY=',
    'WHATSAPP_PHONE_NUMBER_ID=',
    'WHATSAPP_TOKEN=',
    'WHATSAPP_VERIFY_TOKEN=',
  ].join('\n');

  return {
    adminEmailsConfigured,
    items,
    envTemplate,
  };
}


