import React, { useEffect, useMemo, useState } from 'react';
import {
  Bot,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  History,
  Info,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Star,
  Store,
  TrendingUp,
  Truck,
} from 'lucide-react';
import { getTradeById, getTradeTemplates, getZoneLabel } from '../data/trades';
import { fetchVisibilityScans, QuotaExceededError, runVisibilityScanApi } from '../lib/api';
import { analyzeBusinessHealth } from '../lib/antiSuspension';
import {
  AppTab,
  BusinessProfile,
  GooglePostDraft,
  GridSize,
  RadiusKm,
  ReviewsSubTab,
  Trade,
  VisibilityGridPoint,
  VisibilityScan,
  VisibilitySubTab,
} from '../types';
import { AntiSuspensionCard } from './AntiSuspensionCard';
import { VisibilityMap } from './VisibilityMap';
import { AiVisibilityTab } from './visibility/AiVisibilityTab';
import { PostsAssistantTab } from './visibility/PostsAssistantTab';

interface VisibilityViewProps {
  profile: BusinessProfile;
  customTrades: Trade[];
  scans: VisibilityScan[];
  activeSubTab?: VisibilitySubTab;
  onSubTabChange?: (subTab: VisibilitySubTab) => void;
  onScansUpdated: (scans: VisibilityScan[], updatedBusiness?: BusinessProfile | null) => void;
  onToggleProofItem: (itemId: string) => void;
  onPostsSynced?: (posts: GooglePostDraft[]) => void;
  onNavigateTab?: (tab: AppTab, reviewsSubTab?: ReviewsSubTab) => void;
}

export const VisibilityView: React.FC<VisibilityViewProps> = ({
  profile,
  customTrades,
  scans,
  activeSubTab,
  onSubTabChange,
  onScansUpdated,
  onToggleProofItem,
  onPostsSynced,
  onNavigateTab,
}) => {
  const [internalSubTab, setInternalSubTab] = useState<VisibilitySubTab>('map');
  const subTab = activeSubTab ?? internalSubTab;
  const setSubTab = (next: VisibilitySubTab) => {
    if (onSubTabChange) onSubTabChange(next);
    else setInternalSubTab(next);
  };

  const trade = getTradeById(profile.metierId, customTrades);
  const { keywords } = getTradeTemplates(trade, profile.ville);

  const [keyword, setKeyword] = useState<string>(keywords[0]);
  const [radiusKm, setRadiusKm] = useState<RadiusKm>(5);
  const [gridSize, setGridSize] = useState<GridSize>(5);
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [quotaReached, setQuotaReached] = useState(false);

  const [activeScanId, setActiveScanId] = useState<string | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<VisibilityGridPoint | null>(null);

  // Synchroniser le mot-clé proposé quand le métier change
  useEffect(() => {
    setKeyword(keywords[0]);
  }, [trade.id, profile.ville]);

  // Charger les scans depuis le backend au montage / changement d'entreprise
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const serverScans = await fetchVisibilityScans(profile.id);
        if (!mounted) return;
        if (serverScans.length > 0) {
          onScansUpdated(serverScans, null);
        }
      } catch {
        // Garde les scans en cache local si disponibles
      }
    })();
    return () => {
      mounted = false;
    };
  }, [profile.id]);

  const activeScan = useMemo(() => {
    if (scans.length === 0) return null;
    if (activeScanId) {
      return scans.find((s) => s.id === activeScanId) ?? scans[0];
    }
    return scans[0];
  }, [scans, activeScanId]);

  useEffect(() => {
    if (!activeScan) {
      setSelectedPoint(null);
      return;
    }
    const centerPt =
      activeScan.points[Math.floor(activeScan.points.length / 2)] ??
      activeScan.points[0] ??
      null;
    setSelectedPoint(centerPt);
  }, [activeScan?.id]);

  const handleLaunchScan = async () => {
    const cleanKeyword = keyword.trim();
    if (cleanKeyword.length < 2) {
      setScanError('Saisissez un mot-clé de recherche client avant de lancer l’analyse.');
      return;
    }
    setScanError(null);
    setQuotaReached(false);
    setIsScanning(true);

    try {
      const result = await runVisibilityScanApi({
        businessId: profile.id,
        keyword: cleanKeyword,
        gridSize,
        radiusKm,
        demoOverrides: {
          nomEntreprise: profile.nomEntreprise,
          ville: profile.ville,
          metierId: profile.metierId,
        },
      });
      setActiveScanId(result.scan.id);
      onScansUpdated(result.scans, result.business);
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        setQuotaReached(true);
      }
      setScanError(
        err instanceof Error ? err.message : 'Impossible de lancer l’analyse pour le moment.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  // Calcul évolution par rapport au scan précédent pour le même commerce
  const evolutionDisplay = useMemo(() => {
    if (!activeScan) return { text: '—', positive: true };
    const idx = scans.findIndex((s) => s.id === activeScan.id);
    const prev = idx >= 0 ? scans[idx + 1] : undefined;
    if (!prev) return { text: 'Premier scan', positive: true };
    const diff = Number((prev.averageRank - activeScan.averageRank).toFixed(1));
    if (diff > 0) {
      return {
        text: `+${diff.toFixed(1).replace('.', ',')} place gagnée`,
        positive: true,
      };
    }
    if (diff < 0) {
      return {
        text: `${diff.toFixed(1).replace('.', ',')} place`,
        positive: false,
      };
    }
    return { text: 'Position stable', positive: true };
  }, [activeScan, scans]);

  // Conseil d'action concret face au concurrent #1
  const competitorAdvice = useMemo(() => {
    if (!activeScan || activeScan.competitors.length === 0) return null;
    const topCompetitor = [...activeScan.competitors].sort(
      (a, b) => b.reviewCount - a.reviewCount
    )[0];
    const diffReviews = topCompetitor.reviewCount - profile.nombreAvis;
    if (diffReviews > 0) {
      return `Obtenez ${diffReviews} avis de plus pour dépasser ${topCompetitor.name} dans ce secteur.`;
    }
    return `Bravo ! Vous avez déjà plus d’avis que ${topCompetitor.name}. Continuez à demander 2 avis par semaine pour garder l’avance.`;
  }, [activeScan, profile.nombreAvis]);

  const computedAudit = analyzeBusinessHealth({
    name: profile.nomEntreprise,
    city: profile.ville,
    address: profile.adresse,
    phone: profile.telephone,
    whatsappNumber: profile.whatsappNumber,
    websiteUrl: profile.websiteUrl,
    hasNoWebsite: profile.hasNoWebsite,
    googleRating: profile.noteGoogle,
    reviewCount: profile.nombreAvis,
    trade,
    proofChecklistIds: profile.auditSummary?.proofChecklistIds ?? [],
  });

  const zoneExplanation =
    trade.zoneType === 'service_area'
      ? `Vous vous déplacez chez vos clients (${profile.ville})`
      : trade.zoneType === 'storefront'
        ? `Vous accueillez vos clients à votre adresse (${profile.adresse || profile.ville})`
        : `Vous accueillez à l'atelier et vous intervenez sur place (${profile.ville})`;

  return (
    <div className="space-y-6">
      {/* Sous-onglets en haut de Visibilité */}
      <div className="grid grid-cols-1 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => setSubTab('map')}
          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold transition-colors sm:text-sm ${
            subTab === 'map'
              ? 'bg-[#1D4ED8] text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <Compass className="h-4 w-4 shrink-0" />
          <span>1. Ma position sur la carte</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('protection')}
          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold transition-colors sm:text-sm ${
            subTab === 'protection'
              ? 'bg-[#1D4ED8] text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>2. Protection & Anti-Suspension</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('posts')}
          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold transition-colors sm:text-sm ${
            subTab === 'posts'
              ? 'bg-[#1D4ED8] text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <Camera className="h-4 w-4 shrink-0" />
          <span>3. Photos & Actualités Google</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('ai-visibility')}
          className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-3 text-xs font-bold transition-colors sm:text-sm ${
            subTab === 'ai-visibility'
              ? 'bg-[#1D4ED8] text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <Bot className="h-4 w-4 shrink-0" />
          <span>4. Visibilité dans les IA</span>
        </button>
      </div>

      {/* SOUS-ONGLET 1 : MA POSITION SUR LA CARTE */}
      {subTab === 'map' && (
        <div className="space-y-6">
          {/* Panneau de lancement d'analyse */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
              <h2 className="text-xl font-bold text-slate-900">
                Carte de visibilité locale
              </h2>
              <p className="text-sm text-slate-500">
                Secteur analysé : {profile.ville}
              </p>
            </div>

            {/* Sélection du mot-clé client */}
            <div className="mt-4 space-y-3">
              <div>
                <p className="mb-2 text-xs font-semibold text-slate-600">
                  Choisissez une recherche client ou tapez la vôtre :
                </p>
                <div className="flex flex-wrap gap-2">
                  {keywords.map((kw) => {
                    const isSelected = keyword === kw;
                    return (
                      <button
                        key={kw}
                        type="button"
                        onClick={() => setKeyword(kw)}
                        className={`min-h-[40px] rounded-xl border px-3.5 text-xs font-semibold transition-colors sm:text-sm ${
                          isSelected
                            ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                            : 'border-slate-200 bg-[#F8FAFC] text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        {kw}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                <div className="relative lg:col-span-5">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="Mot-clé libre (ex. plombier urgence...)"
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 pl-10 pr-4 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>

                {/* Zone */}
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 lg:col-span-4">
                  {([
                    { value: 2, label: 'Proche (2 km)' },
                    { value: 5, label: 'Secteur (5 km)' },
                    { value: 10, label: 'Large (10 km)' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setRadiusKm(opt.value)}
                      className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                        radiusKm === opt.value
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                {/* Taille de grille */}
                <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 lg:col-span-3">
                  {([
                    { value: 3, label: '3×3 rapide' },
                    { value: 5, label: '5×5 std' },
                    { value: 7, label: '7×7 fin' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setGridSize(opt.value)}
                      className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors ${
                        gridSize === opt.value
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {scanError && (
                <div className="flex flex-col justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-semibold text-[#EA580C] sm:flex-row sm:items-center">
                  <span>{scanError}</span>
                  {quotaReached && onNavigateTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateTab('compte')}
                      className="inline-flex min-h-[38px] shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] px-3.5 text-xs font-bold text-white hover:bg-blue-800"
                    >
                      Passer au forfait supérieur
                    </button>
                  )}
                </div>
              )}

              <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  onClick={handleLaunchScan}
                  disabled={isScanning}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2.5 rounded-xl bg-[#1D4ED8] px-6 text-base font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
                >
                  {isScanning ? (
                    <>
                      <Loader2 className="h-5 w-5 animate-spin" />
                      <span>Analyse de la carte en cours...</span>
                    </>
                  ) : (
                    <>
                      <Compass className="h-5 w-5" />
                      <span>Lancer une analyse</span>
                    </>
                  )}
                </button>

                {activeScan?.isSimulated && (
                  <p className="inline-flex items-start gap-1.5 text-xs font-medium text-slate-500">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span>
                      Aperçu simulé (ajoutez vos identifiants DataForSEO côté serveur pour les données Google Maps en direct)
                    </span>
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Résultats de la carte ou état initial */}
          {!activeScan ? (
            <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#1D4ED8]">
                <MapPin className="h-6 w-6" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900">
                Découvrez votre position quartier par quartier
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                Cliquez sur <strong>Lancer une analyse</strong> ci-dessus pour voir où vous apparaissez dans le Top 3 autour de {profile.ville} et quels concurrents passent devant vous.
              </p>
            </section>
          ) : (
            <>
              {/* Résumé visuel en 3 chiffres simples */}
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold text-slate-500">Position moyenne</p>
                  <p className="font-mono-nums mt-1.5 text-3xl font-extrabold text-slate-900">
                    {activeScan.averageRank.toFixed(1).replace('.', ',')}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Sur {activeScan.points.length} quartiers analysés
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold text-slate-500">
                    Secteur couvert dans le Top 3
                  </p>
                  <p
                    className={`font-mono-nums mt-1.5 text-3xl font-extrabold ${
                      activeScan.top3Percentage >= 40
                        ? 'text-[#16A34A]'
                        : 'text-[#EA580C]'
                    }`}
                  >
                    {activeScan.top3Percentage} %
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Points où vous êtes dans les 3 premiers
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-semibold text-slate-500">Évolution</p>
                  <p
                    className={`mt-1.5 text-xl font-extrabold sm:text-2xl ${
                      evolutionDisplay.positive ? 'text-[#16A34A]' : 'text-[#EA580C]'
                    }`}
                  >
                    {evolutionDisplay.text}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Par rapport à l’analyse précédente
                  </p>
                </div>
              </section>

              {/* Carte interactive Leaflet + Détail du point cliqué */}
              <section className="grid grid-cols-1 gap-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:grid-cols-12">
                <div className="space-y-3 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      Quartiers couverts ({activeScan.gridSize}×{activeScan.gridSize} · {activeScan.radiusKm} km)
                    </h3>
                    <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-600">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#16A34A]" />
                        Top 1–3
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#EA580C]" />
                        4–10
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" />
                        10+
                      </span>
                    </div>
                  </div>

                  <VisibilityMap
                    points={activeScan.points}
                    selectedPointId={selectedPoint?.id ?? null}
                    onSelectPoint={setSelectedPoint}
                  />
                  <p className="text-xs text-slate-500">
                    Touchez ou cliquez sur une pastille numérotée pour voir qui est devant vous à cet endroit précis.
                  </p>
                </div>

                {/* Panneau au clic sur une pastille */}
                <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] p-5 lg:col-span-5">
                  {selectedPoint ? (
                    <div>
                      <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-3">
                        <div>
                          <p className="text-xs font-semibold text-slate-500">
                            Zone sélectionnée · {selectedPoint.areaLabel}
                          </p>
                          <h4 className="mt-0.5 text-base font-bold text-slate-900">
                            Les 3 entreprises en tête à cet endroit
                          </h4>
                        </div>
                        <span
                          className={`font-mono-nums flex h-9 min-w-[36px] items-center justify-center rounded-full px-2 text-sm font-bold text-white ${
                            selectedPoint.rank <= 3
                              ? 'bg-[#16A34A]'
                              : selectedPoint.rank <= 10
                                ? 'bg-[#EA580C]'
                                : 'bg-[#DC2626]'
                          }`}
                        >
                          {selectedPoint.rank > 10 ? '10+' : selectedPoint.rank}
                        </span>
                      </div>

                      <div className="mt-4 divide-y divide-slate-200">
                        {selectedPoint.top3.map((entry, idx) => {
                          const isSelf =
                            entry.name.toLowerCase() ===
                            profile.nomEntreprise.toLowerCase();
                          return (
                            <div
                              key={`${entry.name}-${idx}`}
                              className="flex items-center justify-between gap-3 py-3"
                            >
                              <div className="min-w-0">
                                <p
                                  className={`truncate text-sm font-bold ${
                                    isSelf ? 'text-[#1D4ED8]' : 'text-slate-900'
                                  }`}
                                >
                                  {idx + 1}. {entry.name}
                                  {isSelf ? ' (Vous)' : ''}
                                </p>
                                <p className="font-mono-nums mt-0.5 text-xs text-slate-500">
                                  {entry.reviewCount} avis clients
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-1 text-sm font-bold text-slate-900">
                                <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                                <span className="font-mono-nums">
                                  {entry.rating.toFixed(1).replace('.', ',')}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <p className="mt-4 text-xs leading-relaxed text-slate-600">
                        Votre position exacte à cet endroit :{' '}
                        <strong className="font-semibold text-slate-900">
                          {selectedPoint.rank > 10
                            ? 'au-delà de la 10e place'
                            : `${selectedPoint.rank}e position`}
                        </strong>
                        .
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm text-slate-500">
                      Cliquez sur un point de la carte pour afficher le classement local.
                    </p>
                  )}
                </div>
              </section>

              {/* Concurrents dans votre secteur + Historique */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                {/* Tableau comparatif concurrents */}
                <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7">
                  <h3 className="text-lg font-bold text-slate-900">
                    Vos concurrents dans votre secteur
                  </h3>
                  <p className="mt-1 text-sm text-slate-500">
                    Comparaison directe sur « {activeScan.keyword} »
                  </p>

                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                          <th className="py-2.5 pr-3">Entreprise</th>
                          <th className="py-2.5 px-3 text-right">Note Google</th>
                          <th className="py-2.5 pl-3 text-right">Nombre d’avis</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        <tr className="bg-blue-50/60">
                          <td className="py-3 pr-3 font-bold text-[#1D4ED8]">
                            {profile.nomEntreprise} (Vous)
                          </td>
                          <td className="font-mono-nums py-3 px-3 text-right font-bold text-slate-900">
                            {profile.noteGoogle.toFixed(1).replace('.', ',')}
                          </td>
                          <td className="font-mono-nums py-3 pl-3 text-right font-bold text-slate-900">
                            {profile.nombreAvis}
                          </td>
                        </tr>
                        {activeScan.competitors.map((comp) => (
                          <tr key={comp.name}>
                            <td className="py-3 pr-3 font-semibold text-slate-800">
                              {comp.name}
                            </td>
                            <td className="font-mono-nums py-3 px-3 text-right text-slate-700">
                              {comp.rating.toFixed(1).replace('.', ',')}
                            </td>
                            <td className="font-mono-nums py-3 pl-3 text-right font-semibold text-slate-900">
                              {comp.reviewCount}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {competitorAdvice && (
                    <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-sm font-semibold text-slate-900">
                      <TrendingUp className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                      <span>{competitorAdvice}</span>
                    </div>
                  )}
                </section>

                {/* Historique des derniers scans */}
                <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-5">
                  <div className="flex items-center gap-2 pb-3">
                    <History className="h-5 w-5 text-[#1D4ED8]" />
                    <h3 className="text-lg font-bold text-slate-900">
                      Dernières analyses
                    </h3>
                  </div>

                  <div className="divide-y divide-slate-100 border-t border-slate-100">
                    {scans.slice(0, 6).map((scan) => {
                      const isCurrent = scan.id === activeScan.id;
                      const formattedDate = new Date(scan.createdAt).toLocaleDateString(
                        'fr-FR',
                        { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }
                      );
                      return (
                        <button
                          key={scan.id}
                          type="button"
                          onClick={() => setActiveScanId(scan.id)}
                          className={`flex min-h-[54px] w-full items-center justify-between gap-3 py-3 text-left transition-colors ${
                            isCurrent ? 'text-[#1D4ED8]' : 'hover:bg-slate-50/70'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-slate-900">
                              {scan.keyword}
                            </p>
                            <p className="text-xs text-slate-500">
                              {formattedDate} · {scan.radiusKm} km · {scan.gridSize}×{scan.gridSize}
                            </p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-mono-nums text-sm font-bold text-slate-900">
                              Moy. {scan.averageRank.toFixed(1).replace('.', ',')}
                            </p>
                            <p className="font-mono-nums text-xs font-semibold text-[#16A34A]">
                              {scan.top3Percentage} % Top 3
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      )}

      {/* SOUS-ONGLET 2 : PROTECTION & ANTI-SUSPENSION */}
      {subTab === 'protection' && (
        <div className="space-y-6">
          {/* Statut de présence locale */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3.5">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                  {trade.zoneType === 'service_area' && <Truck className="h-6 w-6" />}
                  {trade.zoneType === 'storefront' && <Store className="h-6 w-6" />}
                  {trade.zoneType === 'hybrid' && <Building2 className="h-6 w-6" />}
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    Comment vos clients vous trouvent
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">{zoneExplanation}</p>
                  <p className="mt-0.5 text-xs font-medium text-slate-500">
                    {trade.name} · {getZoneLabel(trade.zoneType)}
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <p className="text-xs font-semibold text-slate-500">Score de santé</p>
                <p
                  className={`font-mono-nums text-2xl font-bold ${
                    computedAudit.healthScore >= 80
                      ? 'text-[#16A34A]'
                      : 'text-[#EA580C]'
                  }`}
                >
                  {computedAudit.healthScore} / 100
                </p>
              </div>
            </div>
          </section>

          <AntiSuspensionCard
            audit={computedAudit}
            onToggleProofItem={onToggleProofItem}
            showProofChecklist
          />

          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2.5 pb-3">
              <MapPin className="h-5 w-5 text-[#1D4ED8]" />
              <h3 className="text-lg font-bold text-slate-900">
                Points clés de votre présence locale
              </h3>
            </div>
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              <div className="flex items-start gap-3 py-3.5">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Téléphone et WhatsApp vérifiés
                  </p>
                  <p className="text-xs text-slate-500">
                    Numéro actif affiché : {profile.telephone || 'Non renseigné'}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 py-3.5">
                <Clock className="mt-0.5 h-5 w-5 shrink-0 text-[#EA580C]" />
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    Photos récentes de vos réalisations
                  </p>
                  <p className="text-xs text-slate-500">
                    Ajoutez 2 photos par semaine sur votre fiche pour rester devant vos concurrents locaux
                  </p>
                </div>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* SOUS-ONGLET 3 : PHOTOS & ACTUALITÉS GOOGLE */}
      {subTab === 'posts' && (
        <PostsAssistantTab
          profile={profile}
          trade={trade}
          onPostsSynced={onPostsSynced}
        />
      )}

      {/* SOUS-ONGLET 4 : VISIBILITÉ DANS LES IA */}
      {subTab === 'ai-visibility' && (
        <AiVisibilityTab
          profile={profile}
          trade={trade}
          onNavigateTab={onNavigateTab}
        />
      )}
    </div>
  );
};
