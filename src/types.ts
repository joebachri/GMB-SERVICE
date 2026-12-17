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

export interface BusinessProfile {
  id: string;
  labelCourt: string;
  nomEntreprise: string;
  metierId: string;
  telephone: string;
  whatsappNumber?: string;
  ville: string;
  adresse?: string;
  websiteUrl?: string;
  hasNoWebsite?: boolean;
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
