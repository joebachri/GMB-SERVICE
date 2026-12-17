import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  Lock,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Users,
} from 'lucide-react';
import { TRADES } from '../data/trades';
import {
  addFounderProspectApi,
  adminPatchBusinessPlanApi,
  adminRunCronQueueApi,
  fetchAdminAuthStatusApi,
  fetchAdminOverviewApi,
  fetchAdminSystemStatusApi,
  fetchFounderProspectsApi,
  loginAdminAllowlistApi,
  logoutAdminApi,
  patchFounderProspectApi,
  searchFounderProspectsApi,
  unlockAdminWithPinApi,
  type AdminAuthStatusResponse,
} from '../lib/api';
import type {
  AdminOverviewData,
  AdminSystemStatusData,
  FounderProspect,
  FounderProspectSearchResult,
  ProspectPipelineStatus,
} from '../types';

type AdminTab = 'pilotage' | 'scanner' | 'systeme';

interface AdminFounderPageProps {
  onBackToPublicSite: () => void;
}

const PIPELINE_COLUMNS: Array<{ id: ProspectPipelineStatus; label: string }> = [
  { id: 'to_contact', label: 'À contacter' },
  { id: 'contacted', label: 'Contacté' },
  { id: 'demo_sent', label: 'Démo envoyée' },
  { id: 'signed', label: 'Client signé' },
];

function neutralizeCsvCell(value: string): string {
  const str = String(value ?? '').replace(/"/g, '""');
  const trimmed = str.trimStart();
  const safe = /^[=+\-@\t\r]/.test(trimmed) ? `'${str}` : str;
  return `"${safe}"`;
}

function buildPrefilledAuditUrl(params: {
  businessName: string;
  city: string;
  tradeId: string;
}): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const qs = new URLSearchParams({
    tool: 'audit',
    name: params.businessName,
    city: params.city,
    trade: params.tradeId,
  });
  return `${origin}/outils-gratuits?${qs.toString()}`;
}

export const AdminFounderPage: React.FC<AdminFounderPageProps> = ({
  onBackToPublicSite,
}) => {
  const [authStatus, setAuthStatus] = useState<AdminAuthStatusResponse | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [pinInput, setPinInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('pilotage');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [prospects, setProspects] = useState<FounderProspect[]>([]);
  const [systemStatus, setSystemStatus] = useState<AdminSystemStatusData | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [planBusyId, setPlanBusyId] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  // Onglet 2 : Scanner de prospects
  const [scanTradeId, setScanTradeId] = useState('menuisier');
  const [scanCity, setScanCity] = useState('Lyon');
  const [noWebsiteOnly, setNoWebsiteOnly] = useState(false);
  const [under15Reviews, setUnder15Reviews] = useState(false);
  const [ratingUnder43, setRatingUnder43] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  const [scanResults, setScanResults] = useState<FounderProspectSearchResult[]>([]);
  const [scanProviderLabel, setScanProviderLabel] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [pitchBusyId, setPitchBusyId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  // Onglet 3 : Cron & .env
  const [cronBusy, setCronBusy] = useState(false);
  const [cronResultMsg, setCronResultMsg] = useState<string | null>(null);

  const loadAllAdminData = useCallback(async () => {
    setLoadingData(true);
    try {
      const [ov, pr, sys] = await Promise.all([
        fetchAdminOverviewApi(),
        fetchFounderProspectsApi(),
        fetchAdminSystemStatusApi(),
      ]);
      setOverview(ov);
      setProspects(pr);
      setSystemStatus(sys);
    } catch (err) {
      setBannerMessage(
        err instanceof Error ? err.message : 'Erreur lors du chargement des données fondateur.'
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  const checkAuth = useCallback(async () => {
    setIsCheckingAuth(true);
    try {
      const status = await fetchAdminAuthStatusApi();
      setAuthStatus(status);
      if (status.authorized) {
        await loadAllAdminData();
      }
    } catch {
      setAuthStatus(null);
    } finally {
      setIsCheckingAuth(false);
    }
  }, [loadAllAdminData]);

  useEffect(() => {
    void checkAuth();
  }, [checkAuth]);

  const handlePinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      await unlockAdminWithPinApi(pinInput);
      setPinInput('');
      await checkAuth();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Code PIN invalide.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAllowlistLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      await loginAdminAllowlistApi({ email: emailInput, password: passwordInput });
      setPasswordInput('');
      await checkAuth();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Connexion administrateur refusée.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLockAdmin = async () => {
    await logoutAdminApi();
    setOverview(null);
    setProspects([]);
    setSystemStatus(null);
    await checkAuth();
  };

  const handlePlanChange = async (
    businessId: string,
    payload: {
      plan?: 'trial' | 'essentiel' | 'autopilote';
      billingCycle?: 'monthly' | 'yearly';
      status?: 'trialing' | 'active';
      extendTrialDays?: number;
    },
    successLabel: string
  ) => {
    setPlanBusyId(businessId);
    setBannerMessage(null);
    try {
      const res = await adminPatchBusinessPlanApi(businessId, payload);
      setOverview(res.overview);
      setBannerMessage(successLabel);
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Impossible de modifier le forfait.');
    } finally {
      setPlanBusyId(null);
    }
  };

  const handleSearchProspects = async (e: React.FormEvent) => {
    e.preventDefault();
    setScanBusy(true);
    try {
      const res = await searchFounderProspectsApi({
        tradeId: scanTradeId,
        city: scanCity,
        noWebsiteOnly,
        under15Reviews,
        ratingUnder43,
      });
      setScanResults(res.results);
      setScanProviderLabel(res.providerLabel);
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Erreur lors du scanner.');
    } finally {
      setScanBusy(false);
    }
  };

  const handleAddToPipeline = async (item: FounderProspectSearchResult) => {
    try {
      const res = await addFounderProspectApi({
        businessName: item.businessName,
        tradeId: item.tradeId,
        tradeName: item.tradeName,
        city: item.city,
        phone: item.phone,
        hasWebsite: item.hasWebsite,
        websiteUrl: item.websiteUrl,
        googleRating: item.googleRating,
        reviewCount: item.reviewCount,
        opportunityScore: item.opportunityScore,
        pipelineStatus: 'to_contact',
        isSimulated: item.isSimulated,
      });
      setProspects(res.prospects);
      setBannerMessage(`${item.businessName} ajouté dans « À contacter ».`);
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Ajout impossible.');
    }
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2200);
    } catch {
      // Ignorer si clipboard bloqué
    }
  };

  const handleMoveProspect = async (
    prospectId: string,
    pipelineStatus: ProspectPipelineStatus
  ) => {
    try {
      const res = await patchFounderProspectApi(prospectId, { pipelineStatus });
      setProspects(res.prospects);
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Mise à jour impossible.');
    }
  };

  const handleSaveNotes = async (prospectId: string) => {
    const notes = noteDrafts[prospectId];
    if (notes === undefined) return;
    try {
      const res = await patchFounderProspectApi(prospectId, { notes });
      setProspects(res.prospects);
      setBannerMessage('Note prospect enregistrée.');
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Erreur d’enregistrement.');
    }
  };

  const handleGeneratePitch = async (prospectId: string) => {
    setPitchBusyId(prospectId);
    try {
      const res = await patchFounderProspectApi(prospectId, { generatePitch: true });
      setProspects(res.prospects);
    } catch (err) {
      setBannerMessage(err instanceof Error ? err.message : 'Erreur lors de la génération IA.');
    } finally {
      setPitchBusyId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Entreprise',
      'Métier',
      'Ville',
      'Téléphone',
      'Site web',
      'Note Google',
      'Nombre avis',
      'Score opportunité',
      'Statut',
      'Notes',
    ];
    const rows = prospects.map((p) =>
      [
        neutralizeCsvCell(p.businessName),
        neutralizeCsvCell(p.tradeName),
        neutralizeCsvCell(p.city),
        neutralizeCsvCell(p.phone),
        neutralizeCsvCell(p.hasWebsite ? p.websiteUrl || 'Oui' : 'Non'),
        neutralizeCsvCell(String(p.googleRating)),
        neutralizeCsvCell(String(p.reviewCount)),
        neutralizeCsvCell(String(p.opportunityScore)),
        neutralizeCsvCell(
          PIPELINE_COLUMNS.find((c) => c.id === p.pipelineStatus)?.label || p.pipelineStatus
        ),
        neutralizeCsvCell(p.notes || ''),
      ].join(';')
    );
    const csvContent = `\uFEFF${headers.map(neutralizeCsvCell).join(';')}\n${rows.join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `prospects-business-pro-local-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleRunCronNow = async () => {
    setCronBusy(true);
    setCronResultMsg(null);
    try {
      const res = await adminRunCronQueueApi();
      setCronResultMsg(
        `File vérifiée : ${res.processedCount} message(s) traité(s) (${res.sentCount} envoyé(s), ${res.cancelledCount} annulé(s) car avis reçu, ${res.failedCount} échec(s)).`
      );
    } catch (err) {
      setCronResultMsg(
        err instanceof Error ? err.message : 'Erreur lors du test de la file d’envois.'
      );
    } finally {
      setCronBusy(false);
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <p className="text-sm font-semibold text-slate-600">
          Vérification de l’accès fondateur...
        </p>
      </div>
    );
  }

  // Écran de verrouillage administrateur
  if (!authStatus?.authorized) {
    return (
      <div className="flex min-h-screen flex-col justify-center bg-[#F8FAFC] px-4 py-10">
        <div className="mx-auto w-full max-w-md space-y-5">
          <button
            type="button"
            onClick={onBackToPublicSite}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D4ED8] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Retour à la vitrine publique</span>
          </button>

          {authStatus && !authStatus.adminEmailsConfigured && (
            <div className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                <div>
                  <p className="font-bold">Mode aperçu non sécurisé pour la production</p>
                  <p className="mt-1 text-xs leading-relaxed text-red-800">
                    La variable d’environnement <code className="font-mono font-bold">ADMIN_EMAILS</code> n’est pas encore définie côté serveur. Définissez <code className="font-mono font-bold">ADMIN_EMAILS</code> avant la mise en production sur Google Cloud Run.
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-white">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h1 className="font-display text-xl font-extrabold text-slate-900">
                  Espace Fondateur Privé
                </h1>
                <p className="text-xs text-slate-500">
                  {authStatus?.adminEmailsConfigured
                    ? 'Accès réservé aux e-mails listés dans ADMIN_EMAILS'
                    : 'Déverrouillage par code PIN administrateur'}
                </p>
              </div>
            </div>

            {!authStatus?.adminEmailsConfigured ? (
              <form onSubmit={handlePinSubmit} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="admin-pin-input"
                    className="mb-1.5 block text-sm font-semibold text-slate-700"
                  >
                    Code PIN administrateur
                  </label>
                  <input
                    id="admin-pin-input"
                    type="password"
                    required
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value)}
                    placeholder="Saisissez le code PIN"
                    className="font-mono-nums min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base font-bold tracking-widest text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                  {!authStatus?.adminPinEnvConfigured && (
                    <p className="mt-1.5 text-xs text-slate-500">
                      Aperçu non configuré : le code par défaut est <code className="font-mono font-semibold text-slate-700">2026</code> tant qu’ADMIN_PIN et ADMIN_EMAILS sont vides.
                    </p>
                  )}
                </div>

                {authError && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <KeyRound className="h-4 w-4" />
                  <span>{authBusy ? 'Vérification...' : 'Déverrouiller /admin'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleAllowlistLogin} className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    E-mail fondateur autorisé
                  </label>
                  <input
                    type="email"
                    required
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="fondateur@votre-domaine.fr"
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                    Mot de passe du compte
                  </label>
                  <input
                    type="password"
                    required
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>

                {authError && (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
                    {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <Lock className="h-4 w-4" />
                  <span>{authBusy ? 'Connexion...' : 'Accéder à l’Espace Fondateur'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  const isSavedInPipeline = (name: string, city: string) =>
    prospects.some(
      (p) =>
        p.businessName.toLowerCase() === name.toLowerCase() &&
        p.city.toLowerCase() === city.toLowerCase()
    );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Bandeau haut fondateur */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 font-display text-sm font-extrabold text-white">
              BP
            </div>
            <div>
              <h1 className="font-display text-base font-extrabold text-slate-900 sm:text-lg">
                Espace Fondateur · Business Pro Local
              </h1>
              <p className="text-xs text-slate-500">
                {authStatus.adminEmailsConfigured
                  ? `Session autorisée : ${authStatus.adminEmail}`
                  : 'Mode aperçu PIN actif (non visible des clients)'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAllAdminData()}
              disabled={loadingData}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span>Actualiser</span>
            </button>
            <button
              type="button"
              onClick={onBackToPublicSite}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Vitrine</span>
            </button>
            <button
              type="button"
              onClick={() => void handleLockAdmin()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Verrouiller</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Avertissement rouge si ADMIN_EMAILS non défini */}
        {!authStatus.adminEmailsConfigured && (
          <div className="rounded-2xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
              <div>
                <p className="font-bold">
                  Avertissement sécurité : définissez ADMIN_EMAILS avant la mise en production
                </p>
                <p className="mt-0.5 text-xs text-red-800">
                  Le code PIN sert uniquement à tester l’espace /admin dans Google AI Studio. Ajoutez <code className="font-mono font-bold">ADMIN_EMAILS=votre@email.fr</code> dans les variables d’environnement Cloud Run pour verrouiller par compte autorisé.
                </p>
              </div>
            </div>
          </div>
        )}

        {bannerMessage && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm font-semibold text-[#1D4ED8]">
            <span>{bannerMessage}</span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="text-xs underline"
            >
              Fermer
            </button>
          </div>
        )}

        {/* 3 Onglets de l'Espace Fondateur */}
        <div className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setActiveTab('pilotage')}
            className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors ${
              activeTab === 'pilotage'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Users className="h-4 w-4" />
            <span>1. Pilotage SaaS</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('scanner')}
            className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors ${
              activeTab === 'scanner'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Search className="h-4 w-4" />
            <span>2. Chasse aux clients (Scanner privé)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('systeme')}
            className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors ${
              activeTab === 'systeme'
                ? 'bg-slate-900 text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <KeyRound className="h-4 w-4" />
            <span>3. Connexions & Mise en ligne</span>
          </button>
        </div>

        {/* ONGLET 1 : PILOTAGE SAAS */}
        {activeTab === 'pilotage' && overview && (
          <div className="space-y-6">
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">Utilisateurs inscrits</p>
                <p className="font-mono-nums mt-1.5 text-2xl font-extrabold text-slate-900">
                  {overview.kpis.totalUsers}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  {overview.kpis.totalBusinesses} fiche(s) suivie(s)
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">Essais actifs</p>
                <p className="font-mono-nums mt-1.5 text-2xl font-extrabold text-[#1D4ED8]">
                  {overview.kpis.activeTrials}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">14 jours gratuits</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">Abonnés payants</p>
                <p className="font-mono-nums mt-1.5 text-2xl font-extrabold text-[#16A34A]">
                  {overview.kpis.paidSubscribers}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">
                  Essentiel: {overview.planBreakdown.essentiel} · Auto: {overview.planBreakdown.autopilote}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">MRR estimé</p>
                <p className="font-mono-nums mt-1.5 text-2xl font-extrabold text-slate-900">
                  {overview.kpis.estimatedMrrEur} €
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">Revenu mensuel récurrent</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">Avis envoyés (mois)</p>
                <p className="font-mono-nums mt-1.5 text-2xl font-extrabold text-slate-900">
                  {overview.kpis.totalReviewRequestsSent}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">WhatsApp & E-mail</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">Scans visibilité</p>
                <p className="font-mono-nums mt-1.5 text-2xl font-extrabold text-slate-900">
                  {overview.kpis.totalVisibilityScans}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">Cartes GeoGrid lancées</p>
              </div>
            </section>

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Entreprises inscrites & gestion manuelle des forfaits
                </h2>
                <p className="text-xs text-slate-500">
                  Prolongez un essai de 30 jours ou offrez un accès bêta-testeur Essentiel / Autopilote en 1 clic.
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-bold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Entreprise</th>
                      <th className="px-4 py-3">Métier & Ville</th>
                      <th className="px-4 py-3">Forfait</th>
                      <th className="px-4 py-3">Utilisation mois</th>
                      <th className="px-4 py-3">Score Santé</th>
                      <th className="px-4 py-3">Actions rapides</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {overview.businesses.map((row) => {
                      const busy = planBusyId === row.id;
                      return (
                        <tr key={row.id} className="hover:bg-slate-50/60">
                          <td className="px-4 py-3.5">
                            <p className="font-bold text-slate-900">
                              {row.nomEntreprise}
                              {row.isDemo && (
                                <span className="ml-2 text-[11px] font-semibold text-slate-400">
                                  (Démo)
                                </span>
                              )}
                            </p>
                            {row.ownerEmail && (
                              <p className="text-xs text-slate-500">{row.ownerEmail}</p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-700">
                            <p className="font-semibold text-slate-800">{row.tradeName}</p>
                            <p className="text-slate-500">{row.ville}</p>
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              className={`inline-block text-xs font-bold ${
                                row.plan === 'autopilote'
                                  ? 'text-[#1D4ED8]'
                                  : row.plan === 'essentiel'
                                    ? 'text-[#16A34A]'
                                    : 'text-slate-700'
                              }`}
                            >
                              {row.planLabel}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-mono-nums text-xs text-slate-700">
                            <p>
                              Avis : <strong>{row.reviewRequestsUsed}</strong>/{row.whatsappQuota}
                            </p>
                            <p>
                              Cartes : <strong>{row.geogridScansUsed}</strong>/{row.geogridQuota}
                            </p>
                          </td>
                          <td className="px-4 py-3.5 font-mono-nums text-sm font-bold text-slate-900">
                            {row.scoreSante}/100
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handlePlanChange(
                                    row.id,
                                    { plan: 'trial', status: 'trialing', extendTrialDays: 30 },
                                    `Essai prolongé de 30 jours pour ${row.nomEntreprise}.`
                                  )
                                }
                                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                              >
                                +30j essai
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handlePlanChange(
                                    row.id,
                                    { plan: 'essentiel', status: 'active', billingCycle: 'monthly' },
                                    `Forfait Essentiel activé pour ${row.nomEntreprise}.`
                                  )
                                }
                                className="rounded-lg border border-green-200 bg-green-50 px-2.5 py-1.5 text-xs font-semibold text-[#16A34A] hover:bg-green-100 disabled:opacity-50"
                              >
                                Offrir Essentiel
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handlePlanChange(
                                    row.id,
                                    { plan: 'autopilote', status: 'active', billingCycle: 'monthly' },
                                    `Forfait Autopilote activé pour ${row.nomEntreprise}.`
                                  )
                                }
                                className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100 disabled:opacity-50"
                              >
                                Offrir Autopilote
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        )}

        {/* ONGLET 2 : CHASSE AUX CLIENTS (SCANNER PRIVÉ + KANBAN) */}
        {activeTab === 'scanner' && (
          <div className="space-y-6">
            {/* Barre de recherche Painit */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Scanner interne de prospection d’artisans & commerçants
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Détectez les fiches Google avec peu d’avis, sans site web ou note perfectible, puis envoyez-leur un lien d’audit pré-rempli.
              </p>

              <form onSubmit={handleSearchProspects} className="mt-4 space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-5">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Métier ({TRADES.length} métiers)
                    </label>
                    <select
                      value={scanTradeId}
                      onChange={(e) => setScanTradeId(e.target.value)}
                      className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                    >
                      {TRADES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-4">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Ville / Secteur
                    </label>
                    <input
                      type="text"
                      required
                      value={scanCity}
                      onChange={(e) => setScanCity(e.target.value)}
                      placeholder="Ex. Lyon, Nantes, Toulouse..."
                      className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-end sm:col-span-3">
                    <button
                      type="submit"
                      disabled={scanBusy}
                      className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
                    >
                      <Search className="h-4 w-4" />
                      <span>{scanBusy ? 'Recherche...' : 'Scanner la zone'}</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-xs font-semibold text-slate-700">
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={noWebsiteOnly}
                      onChange={(e) => setNoWebsiteOnly(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                    />
                    <span>Sans site web uniquement</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={under15Reviews}
                      onChange={(e) => setUnder15Reviews(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                    />
                    <span>Moins de 15 avis</span>
                  </label>
                  <label className="flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={ratingUnder43}
                      onChange={(e) => setRatingUnder43(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                    />
                    <span>Note inférieure à 4,3</span>
                  </label>
                </div>
              </form>

              {scanProviderLabel && (
                <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-500">
                      Source : {scanProviderLabel} · {scanResults.length} résultat(s)
                    </p>
                  </div>

                  {scanResults.length === 0 ? (
                    <p className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 text-sm text-slate-600">
                      Aucun prospect ne correspond à tous ces filtres cumulés. Essayez en décochant un filtre.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                      {scanResults.map((item) => {
                        const alreadyAdded = isSavedInPipeline(item.businessName, item.city);
                        const auditUrl = buildPrefilledAuditUrl({
                          businessName: item.businessName,
                          city: item.city,
                          tradeId: item.tradeId,
                        });
                        const copyId = `res-${item.id}`;
                        return (
                          <div
                            key={item.id}
                            className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4"
                          >
                            <div>
                              <div className="flex items-start justify-between gap-3">
                                <div>
                                  <h3 className="text-sm font-bold text-slate-900">
                                    {item.businessName}
                                  </h3>
                                  <p className="text-xs text-slate-500">
                                    {item.tradeName} · {item.city} · {item.phone}
                                  </p>
                                </div>
                                <span className="font-mono-nums shrink-0 rounded-lg bg-orange-50 px-2.5 py-1 text-xs font-extrabold text-[#EA580C]">
                                  Opportunité {item.opportunityScore}/100
                                </span>
                              </div>
                              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
                                <span>
                                  Note : <strong>{item.googleRating.toFixed(1).replace('.', ',')}/5</strong> ({item.reviewCount} avis)
                                </span>
                                <span>·</span>
                                <span>
                                  Site web : <strong>{item.hasWebsite ? 'Oui' : 'Absent'}</strong>
                                </span>
                              </div>
                              <p className="mt-1.5 text-xs text-slate-700">
                                {item.reasons.join(' · ')}
                              </p>
                            </div>

                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={alreadyAdded}
                                onClick={() => void handleAddToPipeline(item)}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3 text-xs font-bold text-white hover:bg-slate-800 disabled:bg-slate-300"
                              >
                                {alreadyAdded ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Déjà dans le suivi</span>
                                  </>
                                ) : (
                                  <>
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>Ajouter à mon suivi</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCopyText(auditUrl, copyId)}
                                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                <Copy className="h-3.5 w-3.5 text-[#1D4ED8]" />
                                <span>
                                  {copiedKey === copyId
                                    ? 'Lien copié !'
                                    : 'Copier lien d’audit pré-rempli'}
                                </span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Kanban CRM 4 colonnes */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Pipeline privé de prospection ({prospects.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Suivez chaque artisan contacté et générez votre message WhatsApp ou d’appel sur mesure.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4 text-[#1D4ED8]" />
                  <span>Exporter CSV</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
                {PIPELINE_COLUMNS.map((col) => {
                  const colItems = prospects.filter((p) => p.pipelineStatus === col.id);
                  return (
                    <div
                      key={col.id}
                      className="flex flex-col rounded-2xl border border-slate-200 bg-white p-3.5"
                    >
                      <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
                        <h3 className="text-sm font-extrabold text-slate-900">{col.label}</h3>
                        <span className="font-mono-nums text-xs font-bold text-slate-500">
                          {colItems.length}
                        </span>
                      </div>

                      <div className="space-y-3">
                        {colItems.length === 0 ? (
                          <p className="py-6 text-center text-xs text-slate-400">
                            Aucun prospect ici
                          </p>
                        ) : (
                          colItems.map((p) => {
                            const auditLink = buildPrefilledAuditUrl({
                              businessName: p.businessName,
                              city: p.city,
                              tradeId: p.tradeId,
                            });
                            const noteVal = noteDrafts[p.id] ?? p.notes ?? '';
                            const isPitchBusy = pitchBusyId === p.id;
                            return (
                              <div
                                key={p.id}
                                className="space-y-2.5 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3"
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-bold text-slate-900">
                                      {p.businessName}
                                    </p>
                                    <p className="truncate text-xs text-slate-500">
                                      {p.tradeName} · {p.city}
                                    </p>
                                  </div>
                                  <span className="font-mono-nums shrink-0 text-xs font-extrabold text-[#EA580C]">
                                    {p.opportunityScore}/100
                                  </span>
                                </div>

                                <div className="text-[11px] text-slate-600">
                                  <span>{p.phone}</span> ·{' '}
                                  <span>
                                    {p.googleRating.toFixed(1).replace('.', ',')}/5 ({p.reviewCount} avis)
                                  </span>{' '}
                                  · <span>{p.hasWebsite ? 'Site web' : 'Sans site'}</span>
                                </div>

                                <select
                                  aria-label={`Statut de ${p.businessName}`}
                                  value={p.pipelineStatus}
                                  onChange={(e) =>
                                    void handleMoveProspect(
                                      p.id,
                                      e.target.value as ProspectPipelineStatus
                                    )
                                  }
                                  className="min-h-[36px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800"
                                >
                                  {PIPELINE_COLUMNS.map((opt) => (
                                    <option key={opt.id} value={opt.id}>
                                      {opt.label}
                                    </option>
                                  ))}
                                </select>

                                <div className="flex gap-1.5">
                                  <input
                                    type="text"
                                    value={noteVal}
                                    onChange={(e) =>
                                      setNoteDrafts((prev) => ({
                                        ...prev,
                                        [p.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Ajouter une note..."
                                    className="min-h-[34px] min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800"
                                  />
                                  {noteDrafts[p.id] !== undefined &&
                                    noteDrafts[p.id] !== (p.notes ?? '') && (
                                      <button
                                        type="button"
                                        onClick={() => void handleSaveNotes(p.id)}
                                        className="rounded-lg bg-slate-900 px-2.5 text-xs font-semibold text-white"
                                      >
                                        OK
                                      </button>
                                    )}
                                </div>

                                <div className="flex flex-wrap gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleGeneratePitch(p.id)}
                                    disabled={isPitchBusy}
                                    className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1 rounded-lg bg-[#1D4ED8] px-2.5 text-[11px] font-bold text-white hover:bg-blue-800 disabled:opacity-60"
                                  >
                                    <Sparkles className="h-3.5 w-3.5" />
                                    <span>
                                      {isPitchBusy
                                        ? 'Rédaction...'
                                        : 'Générer script WhatsApp / Appel IA'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleCopyText(auditLink, `kan-${p.id}`)}
                                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700"
                                  >
                                    <Copy className="h-3 w-3" />
                                    <span>
                                      {copiedKey === `kan-${p.id}` ? 'Copié' : 'Lien audit'}
                                    </span>
                                  </button>
                                </div>

                                {p.aiPitchScript && (
                                  <div className="rounded-lg border border-blue-200 bg-white p-2.5 text-[11px] leading-relaxed text-slate-700">
                                    <div className="mb-1 flex items-center justify-between">
                                      <span className="font-bold text-[#1D4ED8]">
                                        Script personnalisé :
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void handleCopyText(
                                            p.aiPitchScript || '',
                                            `pitch-${p.id}`
                                          )
                                        }
                                        className="font-semibold text-slate-600 hover:underline"
                                      >
                                        {copiedKey === `pitch-${p.id}` ? 'Copié !' : 'Copier'}
                                      </button>
                                    </div>
                                    <pre className="whitespace-pre-wrap font-sans">
                                      {p.aiPitchScript}
                                    </pre>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}

        {/* ONGLET 3 : CONNEXIONS & MISE EN LIGNE */}
        {activeTab === 'systeme' && systemStatus && (
          <div className="space-y-6">
            <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:p-6">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  État des connexions API & préparation Cloud Run
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                  Seule la présence des variables est vérifiée côté serveur — aucune clé secrète n’est jamais transmise au navigateur.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={cronBusy}
                  onClick={() => void handleRunCronNow()}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-60"
                >
                  <Play className="h-4 w-4" />
                  <span>
                    {cronBusy ? 'Exécution...' : 'Tester la file d’envois maintenant'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyText(systemStatus.envTemplate, 'env-tpl')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-50"
                >
                  <Copy className="h-4 w-4 text-[#1D4ED8]" />
                  <span>
                    {copiedKey === 'env-tpl'
                      ? 'Modèle .env.example copié !'
                      : 'Copier le modèle .env.example'}
                  </span>
                </button>
              </div>
            </section>

            {cronResultMsg && (
              <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-[#16A34A]">
                {cronResultMsg}
              </div>
            )}

            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-bold text-slate-600">
                    <tr>
                      <th className="px-4 py-3">Service</th>
                      <th className="px-4 py-3">État</th>
                      <th className="px-4 py-3">Variables Google Cloud Run</th>
                      <th className="px-4 py-3">Rôle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {systemStatus.items.map((item) => (
                      <tr key={item.key}>
                        <td className="px-4 py-3.5 font-bold text-slate-900">{item.label}</td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                              item.configured ? 'text-[#16A34A]' : 'text-[#EA580C]'
                            }`}
                          >
                            {item.configured ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0" />
                            ) : (
                              <AlertTriangle className="h-4 w-4 shrink-0" />
                            )}
                            <span>
                              {item.configured ? 'Connectée en réel' : item.modeLabel}
                            </span>
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                          {item.envVars.join(', ')}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600">
                          {item.description}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Modèle prêt à copier (.env.example)
                </h3>
                <button
                  type="button"
                  onClick={() => void handleCopyText(systemStatus.envTemplate, 'env-box')}
                  className="text-xs font-semibold text-[#1D4ED8] hover:underline"
                >
                  {copiedKey === 'env-box' ? 'Copié !' : 'Copier'}
                </button>
              </div>
              <pre className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
                {systemStatus.envTemplate}
              </pre>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
