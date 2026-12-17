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
export type VisibilitySubTab = 'map' | 'protection' | 'posts';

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
