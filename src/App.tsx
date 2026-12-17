/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  Compass,
  ExternalLink,
  Globe,
  Home,
  LogOut,
  MessageSquareHeart,
  Star,
  UserCircle2,
} from 'lucide-react';
import { AccountView } from './components/AccountView';
import { AdminFounderPage } from './components/AdminFounderPage';
import { AuthScreen } from './components/AuthScreen';
import { HomeView } from './components/HomeView';
import { MiniSiteView } from './components/MiniSiteView';
import { OnboardingWizard } from './components/OnboardingWizard';
import {
  AuditPrefillData,
  FreeToolTab,
  PublicFreeToolsPage,
} from './components/PublicFreeToolsPage';
import { PublicLandingPage } from './components/PublicLandingPage';
import { LegalPageSlug, PublicLegalPage } from './components/PublicLegalPage';
import { PublicMiniSitePage } from './components/PublicMiniSitePage';
import { PublicReviewPage } from './components/PublicReviewPage';
import { ReviewsView } from './components/ReviewsView';
import { VisibilityView } from './components/VisibilityView';
import { DEMO_PROFILES } from './data/demoProfiles';
import { getTradeById } from './data/trades';
import {
  createCustomTradeApi,
  fetchBusinesses,
  fetchCurrentUser,
  fetchCustomTrades,
  fetchGooglePostsApi,
  fetchReviewsListApi,
  fetchRoiSummaryApi,
  logoutAccount,
  patchBusiness,
  patchMissionStatus,
  syncDemoBusinessSettings,
} from './lib/api';
import { analyzeBusinessHealth } from './lib/antiSuspension';
import { slugifyBusinessName } from './lib/urlSafety';
import {
  AppTab,
  AuthUser,
  BusinessProfile,
  BusinessReview,
  DemoProfileId,
  GooglePostDraft,
  QrNfcSource,
  ReviewsSubTab,
  RoiSummary,
  RoiTrafficSource,
  Trade,
  VisibilityScan,
  VisibilitySubTab,
  ZoneType,
} from './types';

interface NavItem {
  id: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'accueil', label: 'Accueil', icon: Home },
  { id: 'avis', label: 'Avis', icon: MessageSquareHeart },
  { id: 'visibilite', label: 'Visibilité', icon: Compass },
  { id: 'mini-site', label: 'Mini-Site', icon: Globe },
  { id: 'compte', label: 'Mon Compte', icon: UserCircle2 },
];

const LOCAL_CACHE_KEY = 'bpl_user_workspace_v1';
const LOCAL_SCANS_KEY = 'bpl_visibility_scans_v1';

interface CachedWorkspace {
  userId: string;
  business: BusinessProfile | null;
  customTrades: Trade[];
}

type SiteRoute =
  | { kind: 'landing' }
  | { kind: 'free-tools'; tool: FreeToolTab; auditPrefill?: AuditPrefillData | null }
  | { kind: 'legal'; page: LegalPageSlug }
  | { kind: 'auth'; mode: 'login' | 'register'; plan?: 'essentiel' | 'autopilote' | null }
  | { kind: 'admin' }
  | { kind: 'app' };

function readLocalScans(): Record<string, VisibilityScan[]> {
  try {
    const raw = window.localStorage.getItem(LOCAL_SCANS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, VisibilityScan[]>;
  } catch {
    return {};
  }
}

function writeLocalScans(scans: Record<string, VisibilityScan[]>): void {
  try {
    window.localStorage.setItem(LOCAL_SCANS_KEY, JSON.stringify(scans));
  } catch {
    // Ignorer si indisponible
  }
}

function readLocalWorkspace(userId: string): CachedWorkspace | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedWorkspace;
    if (parsed.userId !== userId) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeLocalWorkspace(workspace: CachedWorkspace): void {
  try {
    window.localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(workspace));
  } catch {
    // Ignorer si stockage indisponible
  }
}

function parsePublicRouteFromLocation(): { slug: string; source: QrNfcSource } | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/r\/([^/]+)\/?$/);
  if (!match) return null;
  const params = new URLSearchParams(window.location.search);
  const srcParam = params.get('src');
  const source: QrNfcSource =
    srcParam === 'qr' || srcParam === 'nfc' ? srcParam : 'direct';
  return {
    slug: decodeURIComponent(match[1]),
    source,
  };
}

function parsePublicMiniSiteFromLocation(): {
  slug: string;
  trafficSource: RoiTrafficSource;
  preview: boolean;
} | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/site\/([^/]+)\/?$/);
  if (!match) return null;
  const params = new URLSearchParams(window.location.search);
  const utmSource = params.get('utm_source');
  const srcParam = params.get('src');
  const trafficSource: RoiTrafficSource =
    utmSource === 'google' ? 'google_utm' : srcParam === 'qr' ? 'qr' : 'mini_site';
  return {
    slug: decodeURIComponent(match[1]),
    trafficSource,
    preview: params.get('preview') === '1',
  };
}

function parseSiteRouteFromLocation(): SiteRoute {
  if (typeof window === 'undefined') return { kind: 'landing' };
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);

  if (path === '/admin') {
    return { kind: 'admin' };
  }
  if (path === '/app') {
    return { kind: 'app' };
  }
  if (path === '/outils-gratuits') {
    const toolParam = params.get('tool');
    const tool: FreeToolTab =
      toolParam === 'qr' || toolParam === 'calculator' ? toolParam : 'audit';
    const name = params.get('name')?.trim() || undefined;
    const city = params.get('city')?.trim() || undefined;
    const trade = params.get('trade')?.trim() || undefined;
    const auditPrefill = name || city || trade ? { name, city, trade } : null;
    return { kind: 'free-tools', tool, auditPrefill };
  }
  if (
    path === '/mentions-legales' ||
    path === '/confidentialite' ||
    path === '/cgu'
  ) {
    return {
      kind: 'legal',
      page: path.slice(1) as LegalPageSlug,
    };
  }
  if (path === '/connexion') {
    return { kind: 'auth', mode: 'login' };
  }
  if (path === '/inscription') {
    const planParam = params.get('plan');
    const plan =
      planParam === 'essentiel' || planParam === 'autopilote'
        ? planParam
        : null;
    return { kind: 'auth', mode: 'register', plan };
  }
  return { kind: 'landing' };
}

function pushBrowserPath(path: string): void {
  try {
    window.history.pushState({}, '', path);
  } catch {
    // Ignorer si indisponible
  }
}

export default function App() {
  const [publicRoute, setPublicRoute] = useState<{
    slug: string;
    source: QrNfcSource;
  } | null>(() => parsePublicRouteFromLocation());
  const [publicMiniSiteRoute, setPublicMiniSiteRoute] = useState<{
    slug: string;
    trafficSource: RoiTrafficSource;
    preview: boolean;
  } | null>(() => parsePublicMiniSiteFromLocation());
  const [siteRoute, setSiteRoute] = useState<SiteRoute>(() =>
    parseSiteRouteFromLocation()
  );

  const [isBooting, setIsBooting] = useState(true);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [isDemoMode, setIsDemoMode] = useState(false);

  const [activeTab, setActiveTab] = useState<AppTab>(() => {
    if (typeof window === 'undefined') return 'accueil';
    const params = new URLSearchParams(window.location.search);
    return params.get('billing') ? 'compte' : 'accueil';
  });
  const [reviewsSubTab, setReviewsSubTab] = useState<ReviewsSubTab>('send');
  const [visibilitySubTab, setVisibilitySubTab] = useState<VisibilitySubTab>('map');
  const [activeDemoId, setActiveDemoId] = useState<DemoProfileId>('atlas-menuiserie');
  const [demoProfiles, setDemoProfiles] =
    useState<Record<DemoProfileId, BusinessProfile>>(DEMO_PROFILES);

  const [userBusiness, setUserBusiness] = useState<BusinessProfile | null>(null);
  const [customTrades, setCustomTrades] = useState<Trade[]>([]);
  const [scansByBusiness, setScansByBusiness] = useState<Record<string, VisibilityScan[]>>(
    () => readLocalScans()
  );
  const [reviewsByBusiness, setReviewsByBusiness] = useState<Record<string, BusinessReview[]>>(
    {}
  );
  const [postsByBusiness, setPostsByBusiness] = useState<Record<string, GooglePostDraft[]>>(
    {}
  );
  const [roiByBusiness, setRoiByBusiness] = useState<Record<string, RoiSummary>>({});

  useEffect(() => {
    const onPopState = () => {
      setPublicRoute(parsePublicRouteFromLocation());
      setPublicMiniSiteRoute(parsePublicMiniSiteFromLocation());
      setSiteRoute(parseSiteRouteFromLocation());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadAuthenticatedWorkspace = async (user: AuthUser) => {
    setCurrentUser(user);
    setIsDemoMode(false);
    try {
      const [businesses, trades] = await Promise.all([
        fetchBusinesses(),
        fetchCustomTrades(),
      ]);
      if (businesses.length > 0) {
        setUserBusiness(businesses[0]);
        setCustomTrades(trades);
        writeLocalWorkspace({
          userId: user.id,
          business: businesses[0],
          customTrades: trades,
        });
      } else {
        const cached = readLocalWorkspace(user.id);
        if (cached?.business) {
          setUserBusiness(cached.business);
          setCustomTrades(cached.customTrades ?? trades);
        } else {
          setUserBusiness(null);
          setCustomTrades(trades);
        }
      }
    } catch {
      const cached = readLocalWorkspace(user.id);
      if (cached) {
        setUserBusiness(cached.business);
        setCustomTrades(cached.customTrades ?? []);
      }
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      const user = await fetchCurrentUser();
      if (!active) return;
      if (user) {
        await loadAuthenticatedWorkspace(user);
        const initialRoute = parseSiteRouteFromLocation();
        if (initialRoute.kind === 'landing' || initialRoute.kind === 'auth') {
          pushBrowserPath('/app');
          setSiteRoute({ kind: 'app' });
        }
      }
      if (active) setIsBooting(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  // Persistance automatique dans le cache navigateur si connecté
  useEffect(() => {
    if (currentUser && !isDemoMode) {
      writeLocalWorkspace({
        userId: currentUser.id,
        business: userBusiness,
        customTrades,
      });
    }
  }, [currentUser, isDemoMode, userBusiness, customTrades]);

  useEffect(() => {
    writeLocalScans(scansByBusiness);
  }, [scansByBusiness]);

  const resolvedActiveBusinessId = isDemoMode ? activeDemoId : userBusiness?.id;

  useEffect(() => {
    if (!resolvedActiveBusinessId) return;
    let mounted = true;
    (async () => {
      try {
        const [reviewsList, postsList, roiSummary] = await Promise.all([
          fetchReviewsListApi(resolvedActiveBusinessId),
          fetchGooglePostsApi(resolvedActiveBusinessId),
          fetchRoiSummaryApi(resolvedActiveBusinessId),
        ]);
        if (!mounted) return;
        setReviewsByBusiness((prev) => ({
          ...prev,
          [resolvedActiveBusinessId]: reviewsList,
        }));
        setPostsByBusiness((prev) => ({
          ...prev,
          [resolvedActiveBusinessId]: postsList,
        }));
        setRoiByBusiness((prev) => ({
          ...prev,
          [resolvedActiveBusinessId]: roiSummary,
        }));
      } catch {
        // Ignore si hors ligne ou en cours d'initialisation
      }
    })();
    return () => {
      mounted = false;
    };
  }, [resolvedActiveBusinessId]);

  // Navigation publique
  const navigateToLanding = (sectionId?: string) => {
    pushBrowserPath('/');
    setSiteRoute({ kind: 'landing' });
    if (sectionId) {
      window.setTimeout(() => {
        const el = document.getElementById(sectionId);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const navigateToFreeTools = (tool: FreeToolTab = 'audit') => {
    const query = tool !== 'audit' ? `?tool=${tool}` : '';
    pushBrowserPath(`/outils-gratuits${query}`);
    setSiteRoute({ kind: 'free-tools', tool });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToLegal = (page: LegalPageSlug) => {
    pushBrowserPath(`/${page}`);
    setSiteRoute({ kind: 'legal', page });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToAuth = (
    mode: 'login' | 'register',
    preselectedPlan?: 'essentiel' | 'autopilote'
  ) => {
    const targetPath =
      mode === 'login'
        ? '/connexion'
        : preselectedPlan
          ? `/inscription?plan=${preselectedPlan}`
          : '/inscription';
    pushBrowserPath(targetPath);
    setSiteRoute({ kind: 'auth', mode, plan: preselectedPlan ?? null });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToApp = () => {
    pushBrowserPath('/app');
    setSiteRoute({ kind: 'app' });
  };

  const handleAuthenticated = async (user: AuthUser) => {
    await loadAuthenticatedWorkspace(user);
    setActiveTab('accueil');
    navigateToApp();
  };

  const handleEnterDemo = () => {
    setIsDemoMode(true);
    setCurrentUser(null);
    setActiveTab('accueil');
    navigateToApp();
  };

  const handleLogout = async () => {
    await logoutAccount();
    setCurrentUser(null);
    setUserBusiness(null);
    setIsDemoMode(false);
    setActiveTab('accueil');
    navigateToLanding();
  };

  const handleExitDemoToAuth = () => {
    setIsDemoMode(false);
    setActiveTab('accueil');
    navigateToAuth('register');
  };

  const handleOpenPublicPreview = (slug: string) => {
    const targetPath = `/r/${encodeURIComponent(slug)}?src=direct`;
    pushBrowserPath(targetPath);
    setPublicRoute({ slug, source: 'direct' });
  };

  const handleClosePublicRoute = () => {
    const fallbackPath = currentUser || isDemoMode ? '/app' : '/';
    pushBrowserPath(fallbackPath);
    setPublicRoute(null);
    setSiteRoute(currentUser || isDemoMode ? { kind: 'app' } : { kind: 'landing' });
  };

  const handleOpenPublicMiniSite = (slug: string) => {
    const targetPath = `/site/${encodeURIComponent(slug)}?preview=1`;
    pushBrowserPath(targetPath);
    setPublicMiniSiteRoute({
      slug,
      trafficSource: 'mini_site',
      preview: true,
    });
  };

  const handleClosePublicMiniSite = () => {
    const fallbackPath = currentUser || isDemoMode ? '/app' : '/';
    pushBrowserPath(fallbackPath);
    setPublicMiniSiteRoute(null);
    setSiteRoute(currentUser || isDemoMode ? { kind: 'app' } : { kind: 'landing' });
    if (resolvedActiveBusinessId) {
      void fetchRoiSummaryApi(resolvedActiveBusinessId)
        .then((roiSummary) =>
          setRoiByBusiness((prev) => ({
            ...prev,
            [resolvedActiveBusinessId]: roiSummary,
          }))
        )
        .catch(() => {});
    }
  };

  // Route publique /site/:slug accessible sans connexion
  if (publicMiniSiteRoute) {
    return (
      <PublicMiniSitePage
        slug={publicMiniSiteRoute.slug}
        trafficSource={publicMiniSiteRoute.trafficSource}
        previewMode={publicMiniSiteRoute.preview}
        onBackToApp={currentUser || isDemoMode ? handleClosePublicMiniSite : undefined}
      />
    );
  }

  // Route publique /r/:slug accessible sans connexion
  if (publicRoute) {
    const matchingLocalBusiness =
      userBusiness &&
      (userBusiness.slug || slugifyBusinessName(userBusiness.nomEntreprise)).toLowerCase() ===
        publicRoute.slug.toLowerCase()
        ? {
            businessId: userBusiness.id,
            slug: publicRoute.slug,
            nomEntreprise: userBusiness.nomEntreprise,
            tradeName: getTradeById(userBusiness.metierId, customTrades).name,
            ville: userBusiness.ville,
            noteGoogle: userBusiness.noteGoogle,
            nombreAvis: userBusiness.nombreAvis,
            googleReviewUrl: userBusiness.googleReviewUrl,
            whatsappNumber: userBusiness.whatsappNumber || userBusiness.telephone,
            telephone: userBusiness.telephone,
            teamPhotoData: userBusiness.teamPhotoData,
          }
        : null;

    return (
      <PublicReviewPage
        slug={publicRoute.slug}
        source={publicRoute.source}
        fallbackLocalBusiness={matchingLocalBusiness}
        onBackToApp={currentUser || isDemoMode ? handleClosePublicRoute : undefined}
      />
    );
  }

  if (isBooting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1D4ED8] font-display text-lg font-extrabold text-white">
            B
          </div>
          <span className="font-display text-base font-bold text-slate-900">
            Business Pro Local
          </span>
        </div>
      </div>
    );
  }

  const isAuthenticatedOrDemo = Boolean(currentUser || isDemoMode);

  // Espace Fondateur strictement privé (/admin uniquement — jamais lié dans les menus)
  if (siteRoute.kind === 'admin') {
    return <AdminFounderPage onBackToPublicSite={() => navigateToLanding()} />;
  }

  // Pages publiques accessibles à tout moment (/outils-gratuits, /mentions-legales, /confidentialite, /cgu)
  if (siteRoute.kind === 'free-tools') {
    return (
      <PublicFreeToolsPage
        initialTool={siteRoute.tool}
        initialAuditPrefill={siteRoute.auditPrefill}
        isAuthenticatedOrDemo={isAuthenticatedOrDemo}
        onNavigateLanding={navigateToLanding}
        onNavigateLegal={navigateToLegal}
        onNavigateAuth={(mode) => navigateToAuth(mode)}
        onEnterDemo={handleEnterDemo}
        onReturnToApp={isAuthenticatedOrDemo ? navigateToApp : undefined}
      />
    );
  }

  if (siteRoute.kind === 'legal') {
    return (
      <PublicLegalPage
        page={siteRoute.page}
        isAuthenticatedOrDemo={isAuthenticatedOrDemo}
        onNavigateLanding={navigateToLanding}
        onNavigateFreeTools={() => navigateToFreeTools('audit')}
        onNavigateLegal={navigateToLegal}
        onNavigateAuth={(mode) => navigateToAuth(mode)}
        onEnterDemo={handleEnterDemo}
        onReturnToApp={isAuthenticatedOrDemo ? navigateToApp : undefined}
      />
    );
  }

  // Vitrine publique (/) lorsque non connecté ou lorsque l'utilisateur souhaite la revoir
  if (siteRoute.kind === 'landing') {
    return (
      <PublicLandingPage
        isAuthenticatedOrDemo={isAuthenticatedOrDemo}
        onNavigateLanding={navigateToLanding}
        onNavigateFreeTools={navigateToFreeTools}
        onNavigateLegal={navigateToLegal}
        onNavigateAuth={navigateToAuth}
        onEnterDemo={handleEnterDemo}
        onReturnToApp={isAuthenticatedOrDemo ? navigateToApp : undefined}
      />
    );
  }

  // Connexion / Inscription (/connexion, /inscription, ou /app si non connecté)
  if (!isAuthenticatedOrDemo || siteRoute.kind === 'auth') {
    return (
      <AuthScreen
        initialMode={siteRoute.kind === 'auth' ? siteRoute.mode : 'login'}
        preselectedPlan={siteRoute.kind === 'auth' ? siteRoute.plan : null}
        onAuthenticated={handleAuthenticated}
        onEnterDemo={handleEnterDemo}
        onBackToPublicSite={() => navigateToLanding()}
      />
    );
  }

  // Assistant d'onboarding 90s si connecté mais aucune fiche enregistrée
  if (currentUser && !isDemoMode && !userBusiness) {
    return (
      <OnboardingWizard
        customTrades={customTrades}
        onAddCustomTrade={(trade) => setCustomTrades((prev) => [trade, ...prev])}
        onCompleted={(created) => {
          setUserBusiness(created);
          setActiveTab('accueil');
          navigateToApp();
        }}
        onCancelToDemo={handleEnterDemo}
      />
    );
  }

  const activeProfile: BusinessProfile = isDemoMode
    ? demoProfiles[activeDemoId]
    : (userBusiness as BusinessProfile);
  const activeTrade = getTradeById(activeProfile.metierId, customTrades);

  const handleUpdateProfile = async (updates: Partial<BusinessProfile>) => {
    if (isDemoMode) {
      setDemoProfiles((prev) => {
        const merged = { ...prev[activeDemoId], ...updates };
        const trade = getTradeById(merged.metierId, customTrades);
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
          proofChecklistIds: merged.auditSummary?.proofChecklistIds ?? [],
        });
        merged.scoreSante = audit.healthScore;
        merged.auditSummary = audit;
        return {
          ...prev,
          [activeDemoId]: merged,
        };
      });
      if (
        updates.googleReviewUrl !== undefined ||
        updates.teamPhotoData !== undefined ||
        updates.cooldownDays !== undefined ||
        updates.whatsappNumber !== undefined ||
        updates.telephone !== undefined
      ) {
        void syncDemoBusinessSettings(activeDemoId, updates);
      }
      return;
    }

    if (!userBusiness) return;
    // Mise à jour optimiste + synchronisation serveur
    const optimistic = { ...userBusiness, ...updates };
    const trade = getTradeById(optimistic.metierId, customTrades);
    const audit = analyzeBusinessHealth({
      name: optimistic.nomEntreprise,
      city: optimistic.ville,
      address: optimistic.adresse,
      phone: optimistic.telephone,
      whatsappNumber: optimistic.whatsappNumber,
      websiteUrl: optimistic.websiteUrl,
      hasNoWebsite: optimistic.hasNoWebsite,
      googleRating: optimistic.noteGoogle,
      reviewCount: optimistic.nombreAvis,
      trade,
      proofChecklistIds: optimistic.auditSummary?.proofChecklistIds ?? [],
    });
    optimistic.scoreSante = audit.healthScore;
    optimistic.auditSummary = audit;
    setUserBusiness(optimistic);

    try {
      const persisted = await patchBusiness(userBusiness.id, updates);
      setUserBusiness(persisted);
    } catch {
      // Garde la mise à jour optimiste en cache local
    }
  };

  const handleAddCustomTrade = async (input: {
    name: string;
    category: string;
    zoneType: ZoneType;
  }) => {
    if (isDemoMode) {
      const slug = input.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '');
      const localTrade: Trade = {
        id: `custom-${slug || 'metier'}-${Date.now()}`,
        name: input.name,
        category: input.category,
        zoneType: input.zoneType,
        isCustom: true,
      };
      setCustomTrades((prev) => [localTrade, ...prev]);
      await handleUpdateProfile({ metierId: localTrade.id });
      return;
    }

    try {
      const created = await createCustomTradeApi(input);
      setCustomTrades((prev) => [created, ...prev]);
      await handleUpdateProfile({ metierId: created.id });
    } catch {
      // Fallback local si hors-ligne
    }
  };

  const handleToggleMission = async (missionId: string) => {
    const currentlyDone = activeProfile.missionsTermineesIds.includes(missionId);
    const nextDone = !currentlyDone;
    const nextIds = nextDone
      ? [...activeProfile.missionsTermineesIds, missionId]
      : activeProfile.missionsTermineesIds.filter((id) => id !== missionId);

    if (isDemoMode) {
      setDemoProfiles((prev) => ({
        ...prev,
        [activeDemoId]: {
          ...prev[activeDemoId],
          missionsTermineesIds: nextIds,
        },
      }));
      return;
    }

    if (!userBusiness) return;
    setUserBusiness({ ...userBusiness, missionsTermineesIds: nextIds });
    try {
      await patchMissionStatus(userBusiness.id, missionId, nextDone);
    } catch {
      // Garde l'état local synchronisé
    }
  };

  const handleToggleProofItem = async (itemId: string) => {
    const currentIds = activeProfile.auditSummary?.proofChecklistIds ?? [];
    const exists = currentIds.includes(itemId);
    const nextProofIds = exists
      ? currentIds.filter((id) => id !== itemId)
      : [...currentIds, itemId];

    const updatedAudit = analyzeBusinessHealth({
      name: activeProfile.nomEntreprise,
      city: activeProfile.ville,
      address: activeProfile.adresse,
      phone: activeProfile.telephone,
      whatsappNumber: activeProfile.whatsappNumber,
      websiteUrl: activeProfile.websiteUrl,
      hasNoWebsite: activeProfile.hasNoWebsite,
      googleRating: activeProfile.noteGoogle,
      reviewCount: activeProfile.nombreAvis,
      trade: activeTrade,
      proofChecklistIds: nextProofIds,
    });

    if (isDemoMode) {
      setDemoProfiles((prev) => ({
        ...prev,
        [activeDemoId]: {
          ...prev[activeDemoId],
          auditSummary: updatedAudit,
        },
      }));
      return;
    }

    if (!userBusiness) return;
    setUserBusiness({ ...userBusiness, auditSummary: updatedAudit });
    try {
      const persisted = await patchBusiness(userBusiness.id, {
        proofChecklistIds: nextProofIds,
      });
      setUserBusiness(persisted);
    } catch {
      // Garde l'état local
    }
  };

  const currentNavLabel =
    NAV_ITEMS.find((item) => item.id === activeTab)?.label ?? 'Accueil';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <div className="flex min-h-screen">
        {/* Barre latérale gauche sur ordinateur */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
          <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-6">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] font-display text-base font-extrabold text-white">
              B
            </div>
            <span className="font-display text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
              Business Pro Local
            </span>
          </div>

          <nav className="flex-1 space-y-1 p-4" aria-label="Navigation principale">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex min-h-[46px] w-full items-center gap-3 rounded-xl px-3.5 text-sm font-semibold transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-50 text-[#1D4ED8]'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`h-5 w-5 shrink-0 ${
                      isActive ? 'text-[#1D4ED8]' : 'text-slate-400'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="space-y-2.5 border-t border-slate-200 p-4">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                {isDemoMode ? 'Mode Aperçu Démo' : 'Entreprise active'}
              </p>
              <p className="mt-1 truncate text-sm font-bold text-slate-900">
                {activeProfile.nomEntreprise}
              </p>
              <p className="truncate text-xs text-slate-500">{activeTrade.name}</p>
            </div>
            <button
              type="button"
              onClick={() => navigateToLanding()}
              className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Voir la vitrine publique
            </button>
            <button
              type="button"
              onClick={isDemoMode ? handleExitDemoToAuth : handleLogout}
              className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              {isDemoMode ? 'Créer mon compte' : 'Se déconnecter'}
            </button>
          </div>
        </aside>

        {/* Zone principale */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Bandeau supérieur (Mobile & Ordinateur) */}
          <header className="border-b border-slate-200 bg-white">
            <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] font-display text-sm font-bold text-white lg:hidden">
                  B
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm sm:text-base">
                    <span className="hidden font-display font-bold text-[#1D4ED8] whitespace-nowrap lg:inline">
                      Business Pro Local
                    </span>
                    <span aria-hidden="true" className="hidden text-slate-300 lg:inline">
                      ·
                    </span>
                    <span className="truncate font-display font-bold text-slate-900">
                      {activeProfile.nomEntreprise}
                    </span>
                  </div>
                  <p className="truncate text-xs text-slate-500">
                    <span className="lg:hidden">{currentNavLabel} · </span>
                    {activeTrade.name}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2 text-sm">
                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                <span className="font-mono-nums font-bold text-slate-900">
                  {activeProfile.noteGoogle.toFixed(1).replace('.', ',')}
                </span>
                <span className="hidden text-slate-500 sm:inline">
                  ({activeProfile.nombreAvis} avis Google)
                </span>
              </div>
            </div>
          </header>

          {/* Contenu principal avec marge basse sur mobile pour la barre fixe */}
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-10">
            {activeTab === 'accueil' && (() => {
              const liveReviews = reviewsByBusiness[activeProfile.id];
              const pendingReviewsCount = liveReviews
                ? liveReviews.filter((r) => r.status === 'pending').length
                : activeProfile.avisRecents.filter((a) => !a.repondu).length;
              const livePosts = postsByBusiness[activeProfile.id] ?? [];
              const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
              const hasWeeklyPost = livePosts.some(
                (p) =>
                  (p.status === 'scheduled' || p.status === 'published') &&
                  new Date(p.createdAt).getTime() >= oneWeekAgo
              );

              return (
                <HomeView
                  profile={activeProfile}
                  customTrades={customTrades}
                  latestScan={(scansByBusiness[activeProfile.id] ?? [])[0] ?? null}
                  pendingReviewsCount={pendingReviewsCount}
                  hasWeeklyPost={hasWeeklyPost}
                  roiSummary={roiByBusiness[activeProfile.id] ?? null}
                  isDemoMode={isDemoMode}
                  activeDemoId={activeDemoId}
                  onSwitchDemo={setActiveDemoId}
                  onExitDemoToAuth={handleExitDemoToAuth}
                  onToggleMission={handleToggleMission}
                  onNavigateReviewsSubTab={(subTab) => {
                    setReviewsSubTab(subTab);
                    setActiveTab('avis');
                  }}
                  onNavigateVisibilitySubTab={(subTab) => {
                    setVisibilitySubTab(subTab);
                    setActiveTab('visibilite');
                  }}
                  onOpenPublicMiniSite={handleOpenPublicMiniSite}
                  onNavigate={setActiveTab}
                />
              );
            })()}
            {activeTab === 'avis' && (
              <ReviewsView
                profile={activeProfile}
                customTrades={customTrades}
                activeSubTab={reviewsSubTab}
                onSubTabChange={setReviewsSubTab}
                onUpdateProfile={handleUpdateProfile}
                onOpenPublicPreview={handleOpenPublicPreview}
                onUpgradePlan={() => setActiveTab('compte')}
                onReviewsLoaded={(nextReviews) =>
                  setReviewsByBusiness((prev) => ({
                    ...prev,
                    [activeProfile.id]: nextReviews,
                  }))
                }
              />
            )}
            {activeTab === 'visibilite' && (
              <VisibilityView
                profile={activeProfile}
                customTrades={customTrades}
                scans={scansByBusiness[activeProfile.id] ?? []}
                activeSubTab={visibilitySubTab}
                onSubTabChange={setVisibilitySubTab}
                onScansUpdated={(nextScans, updatedBusiness) => {
                  setScansByBusiness((prev) => ({
                    ...prev,
                    [activeProfile.id]: nextScans,
                  }));
                  if (updatedBusiness && !isDemoMode) {
                    setUserBusiness(updatedBusiness);
                  }
                }}
                onToggleProofItem={handleToggleProofItem}
                onPostsSynced={(nextPosts) =>
                  setPostsByBusiness((prev) => ({
                    ...prev,
                    [activeProfile.id]: nextPosts,
                  }))
                }
                onNavigateTab={(tab, subTab) => {
                  if (tab === 'avis' && subTab) setReviewsSubTab(subTab);
                  setActiveTab(tab);
                }}
              />
            )}
            {activeTab === 'mini-site' && (
              <MiniSiteView
                profile={activeProfile}
                customTrades={customTrades}
                onOpenPublicMiniSite={handleOpenPublicMiniSite}
                onRoiSynced={(summary) =>
                  setRoiByBusiness((prev) => ({
                    ...prev,
                    [activeProfile.id]: summary,
                  }))
                }
              />
            )}
            {activeTab === 'compte' && (
              <AccountView
                profile={activeProfile}
                customTrades={customTrades}
                currentUser={currentUser}
                isDemoMode={isDemoMode}
                onUpdateProfile={handleUpdateProfile}
                onAddCustomTrade={handleAddCustomTrade}
                onLogout={handleLogout}
                onExitDemoToAuth={handleExitDemoToAuth}
                onOpenPublicSite={() => navigateToLanding()}
              />
            )}
          </main>
        </div>
      </div>

      {/* Barre de navigation fixe en bas sur mobile (5 onglets clairs) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-safe lg:hidden"
        aria-label="Navigation mobile"
      >
        <div className="grid h-16 grid-cols-5 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-1 px-1 transition-colors ${
                  isActive ? 'text-[#1D4ED8]' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="whitespace-nowrap text-[11px] font-semibold tracking-tight">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
