import React from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  ExternalLink,
  QrCode,
  Send,
  Star,
  Users,
} from 'lucide-react';
import { getTradeById, getZoneLabel } from '../data/trades';
import { buildDynamicWeeklyMissions } from '../lib/dynamicMissions';
import { slugifyBusinessName } from '../lib/urlSafety';
import {
  AppTab,
  BusinessProfile,
  DemoProfileId,
  ReviewsSubTab,
  RoiSummary,
  Trade,
  VisibilityScan,
  VisibilitySubTab,
} from '../types';

interface HomeViewProps {
  profile: BusinessProfile;
  customTrades: Trade[];
  latestScan?: VisibilityScan | null;
  pendingReviewsCount: number;
  hasWeeklyPost: boolean;
  roiSummary?: RoiSummary | null;
  isDemoMode: boolean;
  activeDemoId: DemoProfileId;
  onSwitchDemo: (id: DemoProfileId) => void;
  onExitDemoToAuth: () => void;
  onToggleMission: (missionId: string) => void;
  onNavigateReviewsSubTab: (subTab: ReviewsSubTab) => void;
  onNavigateVisibilitySubTab: (subTab: VisibilitySubTab) => void;
  onOpenPublicMiniSite?: (slug: string) => void;
  onNavigate: (tab: AppTab) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  customTrades,
  latestScan,
  pendingReviewsCount,
  hasWeeklyPost,
  roiSummary,
  isDemoMode,
  activeDemoId,
  onSwitchDemo,
  onExitDemoToAuth,
  onToggleMission,
  onNavigateReviewsSubTab,
  onNavigateVisibilitySubTab,
  onOpenPublicMiniSite,
  onNavigate,
}) => {
  const trade = getTradeById(profile.metierId, customTrades);
  const siteSlug = profile.slug || slugifyBusinessName(profile.nomEntreprise);
  const missions = buildDynamicWeeklyMissions({
    profile,
    trade,
    pendingReviewsCount,
    hasWeeklyPost,
    hasRecentScan: Boolean(latestScan || profile.latestScanSummary),
  });
  const completedCount = missions.filter((m) =>
    profile.missionsTermineesIds.includes(m.id)
  ).length;
  const isHealthy = profile.scoreSante >= 80;
  const realClicksCount = roiSummary ? roiSummary.totalContacts : profile.clicsMois;
  const newQuotesCount = roiSummary?.newLeadsCount ?? 0;

  return (
    <div className="space-y-6">
      {/* Sélecteur Mode Aperçu Démo (affiché uniquement en Mode Démo) */}
      {isDemoMode && (
        <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-500">Mode Aperçu Démo</p>
            <p className="text-sm font-medium text-slate-700">
              Basculez entre un artisan et un commerce ou{' '}
              <button
                type="button"
                onClick={onExitDemoToAuth}
                className="font-semibold text-[#1D4ED8] underline underline-offset-2 hover:text-blue-800"
              >
                configurez votre vraie fiche en 90 s
              </button>
            </p>
          </div>
          <div className="grid grid-cols-1 gap-1.5 rounded-xl bg-slate-100 p-1 sm:grid-cols-2 sm:gap-1">
            <button
              type="button"
              onClick={() => onSwitchDemo('atlas-menuiserie')}
              className={`min-h-[44px] min-w-0 truncate rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                activeDemoId === 'atlas-menuiserie'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Menuiserie & Agencement Atlas
            </button>
            <button
              type="button"
              onClick={() => onSwitchDemo('atelier-coiffure')}
              className={`min-h-[44px] min-w-0 truncate rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                activeDemoId === 'atelier-coiffure'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Atelier Coiffure & Style
            </button>
          </div>
        </div>
      )}

      {/* Bloc 1 (Prioritaire) : Obtenir des avis maintenant */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2 className="text-xl font-bold text-slate-900 sm:text-2xl">
            Obtenir des avis maintenant
          </h2>
          <p className="text-sm text-slate-500">
            Action rapide en 10 secondes après une intervention ou un rendez-vous
          </p>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
          <button
            type="button"
            onClick={() => onNavigateReviewsSubTab('send')}
            className="flex min-h-[64px] items-center justify-between gap-3 rounded-xl bg-[#1D4ED8] px-5 py-4 text-left text-white transition-colors hover:bg-blue-800 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15">
                <Send className="h-5 w-5" />
              </div>
              <div>
                <span className="block text-base font-bold leading-tight">
                  Envoyer une demande d'avis
                </span>
                <span className="mt-0.5 block text-xs text-blue-100">
                  Par WhatsApp, SMS ou photo
                </span>
              </div>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 opacity-80" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateReviewsSubTab('qr')}
            className="flex min-h-[64px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 text-left text-slate-900 transition-colors hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                <QrCode className="h-5 w-5" />
              </div>
              <div>
                <span className="block text-base font-bold leading-tight">
                  Mon Affiche QR / Lien NFC
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Affiche PDF & carte sans contact
                </span>
              </div>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateReviewsSubTab('csv')}
            className="flex min-h-[64px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 text-left text-slate-900 transition-colors hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <span className="block text-base font-bold leading-tight">
                  Importer d'anciens clients
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Envoi progressif sécurisé
                </span>
              </div>
            </div>
            <ArrowRight className="h-5 w-5 shrink-0 text-slate-400" />
          </button>
        </div>
      </section>

      {/* Grille bas de page : Bloc 2 (Missions) + Bloc 3 (Résultats) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Bloc 2 : Mes 3 missions de la semaine */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
                Mes 3 missions de la semaine
              </h2>
              <p className="text-sm text-slate-500">
                {trade.name} · {getZoneLabel(trade.zoneType)}
              </p>
            </div>
            <span
              className={`font-mono-nums text-sm font-semibold ${
                completedCount === 3 ? 'text-[#16A34A]' : 'text-[#1D4ED8]'
              }`}
            >
              {completedCount} / 3 terminées
            </span>
          </div>

          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {missions.map((mission) => {
              const checked = profile.missionsTermineesIds.includes(mission.id);
              const handleOpenMissionAction = () => {
                if (mission.actionTab === 'avis' && mission.reviewsSubTab) {
                  onNavigateReviewsSubTab(mission.reviewsSubTab);
                } else if (mission.actionTab === 'visibilite' && mission.visibilitySubTab) {
                  onNavigateVisibilitySubTab(mission.visibilitySubTab);
                } else if (mission.actionTab) {
                  onNavigate(mission.actionTab);
                }
              };

              return (
                <div
                  key={mission.id}
                  className="flex min-h-[68px] items-start gap-3.5 py-4"
                >
                  <button
                    type="button"
                    onClick={() => onToggleMission(mission.id)}
                    aria-label={
                      checked
                        ? `Marquer "${mission.titre}" comme à faire`
                        : `Marquer "${mission.titre}" comme terminée`
                    }
                    className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-slate-100"
                  >
                    {checked ? (
                      <CheckCircle2 className="h-6 w-6 text-[#16A34A]" />
                    ) : (
                      <Circle className="h-6 w-6 text-slate-300" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleMission(mission.id)}
                        className={`text-left text-base font-semibold ${
                          checked ? 'text-slate-500 line-through' : 'text-slate-900'
                        }`}
                      >
                        {mission.titre}
                      </button>
                      <span className="font-mono-nums text-xs font-medium text-slate-400">
                        {mission.dureeEstimee}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">
                      {mission.detail}
                    </p>
                    {mission.actionLabel && !checked && (
                      <button
                        type="button"
                        onClick={handleOpenMissionAction}
                        className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#1D4ED8] hover:underline"
                      >
                        <span>{mission.actionLabel}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Bloc 3 : Résultats de votre visibilité */}
        <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 sm:text-xl">
              Résultats de votre visibilité
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Vos 3 indicateurs essentiels ce mois-ci
            </p>

            <div className="mt-5 divide-y divide-slate-100 border-t border-slate-100">
              <div className="flex items-center justify-between gap-4 py-4">
                <div>
                  <p className="text-sm font-semibold text-slate-700">
                    Clics Appeler / WhatsApp ce mois-ci
                  </p>
                  <p className="text-xs text-slate-500">
                    {roiSummary
                      ? `${roiSummary.callClicks} appel(s) · ${roiSummary.whatsappClicks} WhatsApp · ${roiSummary.quoteCount} devis`
                      : 'Demandes directes de clients'}
                  </p>
                  {newQuotesCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onNavigate('mini-site')}
                      className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-orange-50 px-2 py-0.5 text-xs font-bold text-[#EA580C] hover:bg-orange-100"
                    >
                      {newQuotesCount} nouvelle{newQuotesCount > 1 ? 's' : ''} demande
                      {newQuotesCount > 1 ? 's' : ''} de devis à traiter →
                    </button>
                  )}
                </div>
                <span className="font-mono-nums text-2xl font-bold text-slate-900">
                  {realClicksCount}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4 py-4">
                <div>
                  <p className="text-sm font-semibold text-slate-700">
                    Note Google actuelle
                  </p>
                  <p className="text-xs text-slate-500">
                    Basée sur {profile.nombreAvis} avis clients
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-right">
                  <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
                  <span className="font-mono-nums text-2xl font-bold text-slate-900">
                    {profile.noteGoogle.toFixed(1).replace('.', ',')}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 py-4">
                <div>
                  <p className="text-sm font-semibold text-slate-700">
                    Score de santé de la fiche /100
                  </p>
                  <p
                    className={`text-xs font-semibold ${
                      isHealthy ? 'text-[#16A34A]' : 'text-[#EA580C]'
                    }`}
                  >
                    {isHealthy ? 'Fiche bien remplie et active' : 'Quelques points à compléter'}
                  </p>
                </div>
                <span
                  className={`font-mono-nums text-2xl font-bold ${
                    isHealthy ? 'text-[#16A34A]' : 'text-[#EA580C]'
                  }`}
                >
                  {profile.scoreSante}/100
                </span>
              </div>

              {/* Couverture Top 3 / Position moyenne issue du dernier scan */}
              <div className="flex items-center justify-between gap-4 py-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-700">
                    Secteur couvert dans le Top 3
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {latestScan
                      ? `Position moy. ${latestScan.averageRank.toFixed(1).replace('.', ',')} · « ${latestScan.keyword} »`
                      : profile.latestScanSummary
                        ? `Position moy. ${profile.latestScanSummary.averageRank.toFixed(1).replace('.', ',')} · « ${profile.latestScanSummary.keyword} »`
                        : 'Lancez votre 1ère carte de visibilité'}
                  </p>
                </div>
                {latestScan || profile.latestScanSummary ? (
                  <span
                    className={`font-mono-nums shrink-0 text-2xl font-bold ${
                      (latestScan?.top3Percentage ?? profile.latestScanSummary?.top3Percentage ?? 0) >= 40
                        ? 'text-[#16A34A]'
                        : 'text-[#EA580C]'
                    }`}
                  >
                    {latestScan?.top3Percentage ?? profile.latestScanSummary?.top3Percentage} %
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onNavigate('visibilite')}
                    className="shrink-0 text-xs font-bold text-[#1D4ED8] hover:underline"
                  >
                    Analyser
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('visibilite')}
              className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800"
            >
              Voir ma position sur la carte
            </button>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => onNavigate('mini-site')}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-[#F8FAFC] px-3 text-xs font-semibold text-slate-900 transition-colors hover:border-[#1D4ED8] hover:bg-blue-50 hover:text-[#1D4ED8] sm:text-sm"
              >
                Éditer mon Mini-Site
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenPublicMiniSite
                    ? onOpenPublicMiniSite(siteSlug)
                    : onNavigate('mini-site')
                }
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-[#1D4ED8] transition-colors hover:border-[#1D4ED8] hover:bg-blue-50 sm:text-sm"
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                <span>/site/{siteSlug}</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
