export type AppTab = 'accueil' | 'avis' | 'visibilite' | 'mini-site' | 'compte';

export type ZoneType = 'service_area' | 'storefront' | 'hybrid';

export interface Trade {
  id: string;
  name: string;
  category: string;
  zoneType: ZoneType;
  isCustom?: boolean;
}

export interface WeeklyMissionTemplate {
  id: string;
  titre: string;
  detail: string;
  dureeEstimee: string;
}

export interface TradeTemplates {
  keywords: [string, string, string];
  missions: [WeeklyMissionTemplate, WeeklyMissionTemplate, WeeklyMissionTemplate];
}

export type DemoProfileId = 'atlas-menuiserie' | 'atelier-coiffure';

export interface AntiSuspensionAlert {
  id: string;
  severity: 'warning' | 'info';
  title: string;
  description: string;
  fixHint: string;
}

export interface AuditSummary {
  healthScore: number;
  status: 'safe' | 'attention';
  statusLabel: string;
  alerts: AntiSuspensionAlert[];
  strengths: string[];
  proofChecklistIds: string[];
}

export interface BusinessMission {
  id: string;
  title: string;
  detail?: string;
  dureeEstimee?: string;
  isCompleted: boolean;
  weekLabel: string;
}

export type GridSize = 3 | 5 | 7;
export type RadiusKm = 2 | 5 | 10;

export interface VisibilityCompetitor {
  name: string;
  rating: number;
  reviewCount: number;
  rank?: number;
  averageRank?: number;
}

export interface VisibilityGridPoint {
  id: string;
  row: number;
  col: number;
  lat: number;
  lng: number;
  areaLabel: string;
  rank: number; // 1..20, >10 affiché "10+"
  top3: VisibilityCompetitor[];
}

export interface VisibilityScan {
  id: string;
  businessId: string;
  keyword: string;
  gridSize: GridSize;
  radiusKm: RadiusKm;
  centerLat: number;
  centerLng: number;
  averageRank: number;
  top3Percentage: number;
  points: VisibilityGridPoint[];
  competitors: VisibilityCompetitor[];
  isSimulated: boolean;
  createdAt: string;
}

export type ReviewsSubTab = 'send' | 'qr' | 'csv' | 'replies' | 'automation';
export type VisibilitySubTab = 'map' | 'protection' | 'posts' | 'ai-visibility';

export type MiniSiteThemeStyle = 'artisan_pro' | 'atelier_moderne' | 'epure';

export interface MiniSiteServiceItem {
  id: string;
  title: string;
  description?: string;
  priceHint?: string;
}

export interface MiniSiteFaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface MiniSiteGalleryItem {
  id: string;
  imageData: string;
  caption?: string;
}

export interface MiniSiteConfig {
  id: string;
  businessId: string;
  isPublished: boolean;
  themeStyle: MiniSiteThemeStyle;
  primaryColor: string;
  headline: string;
  aboutText: string;
  services: MiniSiteServiceItem[];
  serviceAreasText: string;
  gallery: MiniSiteGalleryItem[];
  faq: MiniSiteFaqItem[];
  updatedAt: string;
}

export type RoiEventType = 'page_view' | 'call_click' | 'whatsapp_click' | 'quote_submit';
export type RoiTrafficSource = 'mini_site' | 'google_utm' | 'qr';

export interface RoiEventRecord {
  id: string;
  businessId: string;
  eventType: RoiEventType;
  trafficSource: RoiTrafficSource;
  createdAt: string;
}

export type QuoteLeadStatus = 'new' | 'contacted';

export interface QuoteLead {
  id: string;
  businessId: string;
  clientName: string;
  clientPhone: string;
  description: string;
  status: QuoteLeadStatus;
  createdAt: string;
}

export interface RoiSummary {
  monthViews: number;
  callClicks: number;
  whatsappClicks: number;
  quoteCount: number;
  totalContacts: number;
  newLeadsCount: number;
  leads: QuoteLead[];
}

export type AiEngineStatus = 'yes' | 'no' | 'improve';

export interface AiVisibilityEngineResult {
  engine: 'ChatGPT' | 'Gemini' | 'Perplexity';
  status: AiEngineStatus;
  statusLabel: string;
  detail: string;
  isSimulated: boolean;
}

export interface AiVisibilityQuestionResult {
  question: string;
  engines: AiVisibilityEngineResult[];
}

export interface AiVisibilityCheck {
  id: string;
  businessId: string;
  questionsResults: AiVisibilityQuestionResult[];
  scorePercent: number;
  recommendations: string[];
  isSimulated: boolean;
  createdAt: string;
}

export interface PublicMiniSiteData {
  businessId: string;
  slug: string;
  nomEntreprise: string;
  tradeName: string;
  zoneType: ZoneType;
  ville: string;
  adresse?: string;
  telephone: string;
  whatsappNumber?: string;
  noteGoogle: number;
  nombreAvis: number;
  site: MiniSiteConfig;
  reviews: BusinessReview[];
  jsonLd: Record<string, unknown>;
  llmsTxt: string;
}

export interface AutomationSettings {
  id: string;
  businessId: string;
  whatsappEnabled: boolean;
  emailEnabled: boolean;
  autoFollowupEnabled: boolean;
  followup1Days: number;
  followup2Days: number;
  dailyCsvQuota: 5 | 10 | 20;
  mondayPhotoReminderEnabled: boolean;
  updatedAt: string;
}

export type MessageQueueJobType = 'initial' | 'followup_1' | 'followup_2' | 'csv_batch';
export type MessageQueueStatus = 'pending' | 'sent' | 'cancelled_reviewed' | 'failed';

export interface MessageQueueItem {
  id: string;
  businessId: string;
  customerId: string;
  customerFirstName: string;
  jobType: MessageQueueJobType;
  channel: ReviewChannel;
  recipientInfo: string;
  messageBody: string;
  scheduledFor: string;
  status: MessageQueueStatus;
  deliveryModeLabel: string;
  executedAt?: string;
  createdAt: string;
}

export type GooglePostSource = 'whatsapp_photo' | 'manual_upload' | 'ai_weekly';
export type GooglePostStatus = 'draft' | 'scheduled' | 'published';

export interface GooglePostDraft {
  id: string;
  businessId: string;
  source: GooglePostSource;
  title: string;
  caption: string;
  imageData?: string;
  qualityScore: number;
  qualityFeedback: string;
  status: GooglePostStatus;
  scheduledFor?: string;
  createdAt: string;
}

export type ReviewCustomerSource = 'manual' | 'csv';
export type ReviewCustomerStatus =
  | 'queued'
  | 'sent'
  | 'reminded'
  | 'reviewed'
  | 'blocked_cooldown';

export interface ReviewCustomer {
  id: string;
  businessId: string;
  firstName: string;
  phone?: string;
  email?: string;
  source: ReviewCustomerSource;
  status: ReviewCustomerStatus;
  reminderCount: number;
  lastSentAt?: string;
  reviewedAt?: string;
  createdAt: string;
}

export type ReviewChannel = 'whatsapp' | 'email' | 'sms';

export interface ReviewRequestRecord {
  id: string;
  businessId: string;
  customerId: string;
  firstName: string;
  phone?: string;
  email?: string;
  channel: ReviewChannel;
  messageText: string;
  hasCustomImage: boolean;
  status: string;
  createdAt: string;
}

export type BusinessReviewStatus = 'pending' | 'replied' | 'deleted_by_google';

export interface BusinessReview {
  id: string;
  businessId: string;
  authorName: string;
  rating: number;
  comment: string;
  publishedAt: string;
  aiReplyDraft?: string;
  finalReply?: string;
  status: BusinessReviewStatus;
  createdAt: string;
}

export type QrNfcSource = 'qr' | 'nfc' | 'direct';

export interface QrNfcEvent {
  id: string;
  businessId: string;
  source: QrNfcSource;
  createdAt: string;
}

export interface QrNfcStats {
  total: number;
  qr: number;
  nfc: number;
  direct: number;
  recentEvents: QrNfcEvent[];
}

export interface PublicReviewPageData {
  businessId: string;
  slug: string;
  nomEntreprise: string;
  tradeName: string;
  ville: string;
  noteGoogle: number;
  nombreAvis: number;
  googleReviewUrl?: string;
  whatsappNumber?: string;
  telephone?: string;
  teamPhotoData?: string;
}

export interface BusinessProfile {
  id: string;
  slug?: string;
  labelCourt: string;
  nomEntreprise: string;
  metierId: string;
  telephone: string;
  whatsappNumber?: string;
  ville: string;
  adresse?: string;
  websiteUrl?: string;
  hasNoWebsite?: boolean;
  googleReviewUrl?: string;
  teamPhotoData?: string;
  cooldownDays?: number;
  noteGoogle: number;
  nombreAvis: number;
  clicsMois: number;
  scoreSante: number;
  missionsTermineesIds: string[];
  auditSummary?: AuditSummary;
  latestScanSummary?: {
    keyword: string;
    averageRank: number;
    top3Percentage: number;
    createdAt: string;
    isSimulated: boolean;
  };
  avisRecents: {
    id: string;
    auteur: string;
    note: number;
    date: string;
    commentaire: string;
    repondu: boolean;
  }[];
}

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
}

export type SubscriptionPlan = 'trial' | 'essentiel' | 'autopilote';
export type BillingCycle = 'monthly' | 'yearly';
export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled';
export type BillingCurrency = 'EUR' | 'MAD' | 'USD';

export interface SubscriptionRecord {
  id: string;
  businessId: string;
  plan: SubscriptionPlan;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  trialEndsAt: string;
  currentPeriodEnd: string;
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  whatsappQuota: number;
  geogridQuota: number;
  createdAt: string;
  updatedAt: string;
}

export interface UsageCounterRecord {
  id: string;
  businessId: string;
  periodMonth: string; // YYYY-MM
  reviewRequestsUsed: number;
  geogridScansUsed: number;
  aiChecksUsed: number;
}

export interface BillingInvoiceItem {
  id: string;
  date: string;
  label: string;
  amountLabel: string;
  statusLabel: string;
}

export interface BillingStatusSummary {
  subscription: SubscriptionRecord;
  usage: UsageCounterRecord;
  trialDaysRemaining: number;
  stripeConfigured: boolean;
  planLabel: string;
}

export type ProspectPipelineStatus = 'to_contact' | 'contacted' | 'demo_sent' | 'signed';

export interface FounderProspect {
  id: string;
  businessName: string;
  tradeId: string;
  tradeName: string;
  city: string;
  phone: string;
  hasWebsite: boolean;
  websiteUrl?: string;
  googleRating: number;
  reviewCount: number;
  opportunityScore: number;
  pipelineStatus: ProspectPipelineStatus;
  aiPitchScript?: string;
  notes?: string;
  isSimulated?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FounderProspectSearchResult {
  id: string;
  businessName: string;
  tradeId: string;
  tradeName: string;
  city: string;
  phone: string;
  hasWebsite: boolean;
  websiteUrl?: string;
  googleRating: number;
  reviewCount: number;
  opportunityScore: number;
  reasons: string[];
  isSimulated: boolean;
}

export interface AdminBusinessOverviewRow {
  id: string;
  nomEntreprise: string;
  tradeName: string;
  ville: string;
  ownerEmail?: string;
  isDemo: boolean;
  plan: SubscriptionPlan;
  billingCycle: BillingCycle;
  status: SubscriptionStatus;
  planLabel: string;
  trialEndsAt: string;
  reviewRequestsUsed: number;
  whatsappQuota: number;
  geogridScansUsed: number;
  geogridQuota: number;
  scoreSante: number;
}

export interface AdminOverviewData {
  kpis: {
    totalUsers: number;
    totalBusinesses: number;
    registeredBusinesses: number;
    activeTrials: number;
    paidSubscribers: number;
    estimatedMrrEur: number;
    totalReviewRequestsSent: number;
    totalVisibilityScans: number;
  };
  planBreakdown: {
    trial: number;
    essentiel: number;
    autopilote: number;
  };
  businesses: AdminBusinessOverviewRow[];
}

export interface SystemApiStatusItem {
  key: string;
  label: string;
  envVars: string[];
  configured: boolean;
  modeLabel: string;
  description: string;
}

export interface AdminSystemStatusData {
  adminEmailsConfigured: boolean;
  items: SystemApiStatusItem[];
  envTemplate: string;
}


