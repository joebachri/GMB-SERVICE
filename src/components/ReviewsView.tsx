import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  QrCode,
  Send,
  Sparkles,
  Users,
} from 'lucide-react';
import { getTradeById } from '../data/trades';
import {
  fetchReviewCustomersWorkspace,
  fetchReviewsListApi,
} from '../lib/api';
import { slugifyBusinessName } from '../lib/urlSafety';
import type {
  BusinessProfile,
  BusinessReview,
  QrNfcStats,
  ReviewCustomer,
  ReviewRequestRecord,
  ReviewsSubTab,
  Trade,
} from '../types';
import { AiRepliesTab } from './reviews/AiRepliesTab';
import { AutomationTab } from './reviews/AutomationTab';
import { CsvImportTab } from './reviews/CsvImportTab';
import { QrNfcPosterTab } from './reviews/QrNfcPosterTab';
import { SendReviewRequestTab } from './reviews/SendReviewRequestTab';

interface ReviewsViewProps {
  profile: BusinessProfile;
  customTrades: Trade[];
  activeSubTab: ReviewsSubTab;
  onSubTabChange: (subTab: ReviewsSubTab) => void;
  onUpdateProfile: (updates: Partial<BusinessProfile>) => Promise<void> | void;
  onOpenPublicPreview: (slug: string) => void;
  onReviewsLoaded?: (reviews: BusinessReview[]) => void;
  onUpgradePlan?: () => void;
}

const SUB_TABS: Array<{
  id: ReviewsSubTab;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'send',
    label: '1. Envoyer une demande',
    shortLabel: '1. Envoyer',
    icon: Send,
  },
  {
    id: 'qr',
    label: '2. Affiche QR & Carte NFC',
    shortLabel: '2. QR & NFC',
    icon: QrCode,
  },
  {
    id: 'csv',
    label: '3. Anciens clients (CSV)',
    shortLabel: '3. CSV',
    icon: Users,
  },
  {
    id: 'replies',
    label: '4. Avis reçus & Réponses IA',
    shortLabel: '4. Réponses IA',
    icon: Sparkles,
  },
  {
    id: 'automation',
    label: '5. Automatisations & Suivi',
    shortLabel: '5. Relances',
    icon: CalendarClock,
  },
];

export const ReviewsView: React.FC<ReviewsViewProps> = ({
  profile,
  customTrades,
  activeSubTab,
  onSubTabChange,
  onUpdateProfile,
  onOpenPublicPreview,
  onReviewsLoaded,
  onUpgradePlan,
}) => {
  const trade = getTradeById(profile.metierId, customTrades);
  const fallbackSlug = profile.slug || slugifyBusinessName(profile.nomEntreprise);

  const [slug, setSlug] = useState<string>(fallbackSlug);
  const [cooldownDays, setCooldownDays] = useState<number>(profile.cooldownDays ?? 45);
  const [customers, setCustomers] = useState<ReviewCustomer[]>([]);
  const [requests, setRequests] = useState<ReviewRequestRecord[]>([]);
  const [qrNfcStats, setQrNfcStats] = useState<QrNfcStats>({
    total: 0,
    qr: 0,
    nfc: 0,
    direct: 0,
    recentEvents: [],
  });
  const [reviews, setReviews] = useState<BusinessReview[]>(() =>
    profile.avisRecents.map((a) => ({
      id: a.id,
      businessId: profile.id,
      authorName: a.auteur,
      rating: a.note,
      comment: a.commentaire,
      publishedAt: a.date,
      status: a.repondu ? 'replied' : 'pending',
      createdAt: new Date().toISOString(),
    }))
  );

  const loadWorkspace = useCallback(async () => {
    try {
      const [custData, reviewsList] = await Promise.all([
        fetchReviewCustomersWorkspace(profile.id),
        fetchReviewsListApi(profile.id),
      ]);
      setCustomers(custData.customers);
      setRequests(custData.requests);
      setQrNfcStats(custData.qrNfcStats);
      setCooldownDays(custData.cooldownDays);
      setSlug(custData.slug || fallbackSlug);
      setReviews(reviewsList);
      onReviewsLoaded?.(reviewsList);
    } catch {
      // Conserve l'affichage de repli en cas d'erreur réseau
    }
  }, [profile.id, fallbackSlug, onReviewsLoaded]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const pendingRepliesCount = reviews.filter((r) => r.status === 'pending').length;

  return (
    <div className="space-y-6">
      {/* En-tête synthétique */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            Collecte & Gestion des Avis Google
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Note actuelle :{' '}
            <span className="font-mono-nums font-bold text-slate-900">
              {profile.noteGoogle.toFixed(1).replace('.', ',')} / 5
            </span>{' '}
            ·{' '}
            <span className="font-mono-nums">{profile.nombreAvis}</span> avis clients
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-600">
          <span>
            Scans QR / NFC :{' '}
            <strong className="font-mono-nums text-sm text-[#1D4ED8]">
              {qrNfcStats.total}
            </strong>
          </span>
          <span>
            À répondre :{' '}
            <strong className="font-mono-nums text-sm text-[#EA580C]">
              {pendingRepliesCount}
            </strong>
          </span>
        </div>
      </section>

      {/* Navigation 5 sous-onglets */}
      <div
        className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 sm:grid-cols-3 xl:grid-cols-5"
        role="tablist"
        aria-label="Modules de gestion des avis"
      >
        {SUB_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onSubTabChange(tab.id)}
              className={`flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold transition-colors ${
                isActive
                  ? 'bg-[#1D4ED8] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="hidden xl:inline">{tab.label}</span>
              <span className="xl:hidden">{tab.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* Contenu du sous-onglet actif */}
      {activeSubTab === 'send' && (
        <SendReviewRequestTab
          profile={profile}
          trade={trade}
          slug={slug}
          cooldownDays={cooldownDays}
          requests={requests}
          onDataUpdated={(nextCustomers, nextRequests) => {
            setCustomers(nextCustomers);
            setRequests(nextRequests);
          }}
          onSaveDefaultTeamPhoto={(photoDataUrl) =>
            onUpdateProfile({ teamPhotoData: photoDataUrl || undefined })
          }
          onUpgradePlan={onUpgradePlan}
        />
      )}

      {activeSubTab === 'qr' && (
        <QrNfcPosterTab
          profile={profile}
          trade={trade}
          slug={slug}
          stats={qrNfcStats}
          onRefreshStats={loadWorkspace}
          onOpenPublicPreview={onOpenPublicPreview}
        />
      )}

      {activeSubTab === 'csv' && (
        <CsvImportTab
          profile={profile}
          slug={slug}
          cooldownDays={cooldownDays}
          customers={customers}
          onDataUpdated={(nextCustomers, nextRequests) => {
            setCustomers(nextCustomers);
            if (nextRequests) setRequests(nextRequests);
          }}
          onUpgradePlan={onUpgradePlan}
        />
      )}

      {activeSubTab === 'replies' && (
        <AiRepliesTab
          profile={profile}
          trade={trade}
          reviews={reviews}
          onReviewsUpdated={(nextReviews) => {
            setReviews(nextReviews);
            onReviewsLoaded?.(nextReviews);
          }}
        />
      )}

      {activeSubTab === 'automation' && (
        <AutomationTab
          profile={profile}
          onCustomersSynced={setCustomers}
        />
      )}
    </div>
  );
};
