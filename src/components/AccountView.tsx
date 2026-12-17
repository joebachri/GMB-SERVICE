import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Camera,
  Check,
  CreditCard,
  Download,
  ExternalLink,
  LogOut,
  Plus,
  Receipt,
  Search,
  Share,
  Smartphone,
  Sparkles,
  Star,
  Store,
  Trash2,
  Truck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  CURRENCY_SETTINGS,
  DEFAULT_CURRENCY,
  formatPlanPrice,
  PRICING_PLANS,
} from '../data/pricing';
import {
  getTradeById,
  getZoneLabel,
  TRADE_CATEGORIES,
  TRADES,
} from '../data/trades';
import { usePWAInstall } from '../hooks/usePWAInstall';
import {
  createBillingCheckoutApi,
  fetchBillingStatusApi,
  openBillingPortalApi,
} from '../lib/api';
import { resizePhotoFileToDataUrl } from '../lib/reviewImageCanvas';
import {
  AuthUser,
  BillingCurrency,
  BillingCycle,
  BillingInvoiceItem,
  BillingStatusSummary,
  BusinessProfile,
  Trade,
  ZoneType,
} from '../types';

interface AccountViewProps {
  profile: BusinessProfile;
  customTrades: Trade[];
  currentUser: AuthUser | null;
  isDemoMode: boolean;
  onUpdateProfile: (updates: Partial<BusinessProfile>) => void;
  onAddCustomTrade: (trade: {
    name: string;
    category: string;
    zoneType: ZoneType;
  }) => Promise<void> | void;
  onLogout: () => void;
  onExitDemoToAuth: () => void;
  onOpenPublicSite?: () => void;
}

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export const AccountView: React.FC<AccountViewProps> = ({
  profile,
  customTrades,
  currentUser,
  isDemoMode,
  onUpdateProfile,
  onAddCustomTrade,
  onLogout,
  onExitDemoToAuth,
  onOpenPublicSite,
}) => {
  const [savedNotice, setSavedNotice] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<string>(TRADE_CATEGORIES[0]);
  const [customZoneType, setCustomZoneType] = useState<ZoneType>('service_area');
  const [customAddedName, setCustomAddedName] = useState<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // État Abonnement & Facturation
  const [billingStatus, setBillingStatus] = useState<BillingStatusSummary | null>(null);
  const [billingLoading, setBillingLoading] = useState(true);
  const [billingNotice, setBillingNotice] = useState<string | null>(null);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [selectedCycle, setSelectedCycle] = useState<BillingCycle>('yearly');
  const [selectedCurrency, setSelectedCurrency] = useState<BillingCurrency>(DEFAULT_CURRENCY);
  const [checkoutBusyPlan, setCheckoutBusyPlan] = useState<'essentiel' | 'autopilote' | null>(null);
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalPreview, setPortalPreview] = useState<{
    paymentMethodSummary: string;
    invoices: BillingInvoiceItem[];
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    setBillingLoading(true);
    fetchBillingStatusApi(profile.id)
      .then((res) => {
        if (mounted) {
          setBillingStatus(res);
          setSelectedCycle(res.subscription.billingCycle);
        }
      })
      .catch(() => {
        // Ignore si hors-ligne
      })
      .finally(() => {
        if (mounted) setBillingLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [profile.id]);

  const handleSelectPlan = async (plan: 'essentiel' | 'autopilote') => {
    setBillingError(null);
    setBillingNotice(null);
    setCheckoutBusyPlan(plan);
    try {
      const res = await createBillingCheckoutApi({
        businessId: profile.id,
        plan,
        billingCycle: selectedCycle,
        currency: selectedCurrency,
      });
      if (res.mode === 'stripe' && res.checkoutUrl) {
        window.location.assign(res.checkoutUrl);
        return;
      }
      if (res.billing) {
        setBillingStatus(res.billing);
      }
      setBillingNotice(res.message || 'Forfait activé instantanément.');
      setShowPlanModal(false);
    } catch (err) {
      setBillingError(
        err instanceof Error ? err.message : 'Impossible de changer de forfait pour le moment.'
      );
    } finally {
      setCheckoutBusyPlan(null);
    }
  };

  const handleOpenPortal = async () => {
    setBillingError(null);
    setPortalBusy(true);
    try {
      const res = await openBillingPortalApi(profile.id);
      if (res.mode === 'stripe' && res.portalUrl) {
        window.location.assign(res.portalUrl);
        return;
      }
      setPortalPreview({
        paymentMethodSummary:
          res.paymentMethodSummary || 'Mode Test Stripe actif',
        invoices: res.invoices || [],
      });
    } catch (err) {
      setBillingError(
        err instanceof Error ? err.message : 'Impossible d’ouvrir le portail de facturation.'
      );
    } finally {
      setPortalBusy(false);
    }
  };

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const allTrades = useMemo(() => [...customTrades, ...TRADES], [customTrades]);
  const currentTrade = getTradeById(profile.metierId, customTrades);

  const filteredTrades = useMemo(() => {
    const q = normalizeSearch(searchQuery.trim());
    return allTrades.filter((trade) => {
      const matchesCategory =
        selectedCategory === 'all' ||
        (selectedCategory === '__custom__'
          ? Boolean(trade.isCustom)
          : trade.category === selectedCategory);
      if (!matchesCategory) return false;
      if (!q) return true;
      return (
        normalizeSearch(trade.name).includes(q) ||
        normalizeSearch(trade.category).includes(q)
      );
    });
  }, [allTrades, searchQuery, selectedCategory]);

  const handleFieldChange = (
    field: keyof BusinessProfile,
    value: string | boolean | number | undefined
  ) => {
    onUpdateProfile({ [field]: value });
  };

  const handleUploadTeamPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resized = await resizePhotoFileToDataUrl(file, 960);
      handleFieldChange('teamPhotoData', resized);
    } finally {
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleSaveFeedback = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2600);
  };

  const handleCreateCustomTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    if (!trimmed) return;

    await onAddCustomTrade({
      name: trimmed,
      category: customCategory,
      zoneType: customZoneType,
    });
    setCustomName('');
    setShowCustomForm(false);
    setSearchQuery('');
    setSelectedCategory('all');
    setCustomAddedName(trimmed);
    setTimeout(() => setCustomAddedName(null), 3500);
  };

  return (
    <div className="space-y-6">
      {/* Statut du compte / Session */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <p className="text-xs font-semibold text-slate-500">
            {isDemoMode ? 'Mode Aperçu Démo actif' : 'Compte professionnel connecté'}
          </p>
          <p className="mt-0.5 text-base font-bold text-slate-900">
            {isDemoMode
              ? 'Aperçu instantané sans compte'
              : `${currentUser?.fullName || 'Professionnel'} · ${currentUser?.email || ''}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {onOpenPublicSite && (
            <button
              type="button"
              onClick={onOpenPublicSite}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              <ExternalLink className="h-4 w-4" />
              Voir la vitrine publique
            </button>
          )}
          {isDemoMode ? (
            <button
              type="button"
              onClick={onExitDemoToAuth}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-semibold text-white hover:bg-blue-800"
            >
              <UserPlus className="h-4 w-4" />
              Créer mon compte et ma fiche
            </button>
          ) : (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" />
              Se déconnecter
            </button>
          )}
        </div>
      </section>

      {/* Mon Abonnement & Facturation */}
      <section
        id="abonnement"
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-semibold text-[#1D4ED8]">
              Mon Abonnement & Facturation
            </p>
            <h2 className="mt-0.5 text-xl font-bold text-slate-900">
              {billingLoading
                ? 'Chargement de votre formule...'
                : billingStatus?.planLabel || 'Essai gratuit — 14 jours restants'}
            </h2>
          </div>

          {billingStatus && (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                billingStatus.subscription.status === 'canceled' ||
                billingStatus.subscription.status === 'past_due'
                  ? 'text-[#EA580C]'
                  : 'text-[#16A34A]'
              }`}
            >
              <Check className="h-4 w-4" />
              {billingStatus.stripeConfigured
                ? 'Paiement sécurisé Stripe'
                : 'Mode Test Stripe actif'}
            </span>
          )}
        </div>

        {billingStatus && (
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Jauge Demandes d'avis */}
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-semibold text-slate-700">
                  Demandes d’avis ce mois-ci
                </span>
                <span className="font-mono-nums font-bold text-slate-900">
                  {billingStatus.usage.reviewRequestsUsed} / {billingStatus.subscription.whatsappQuota}
                </span>
              </div>
              <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-[#1D4ED8] transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (billingStatus.usage.reviewRequestsUsed /
                          Math.max(1, billingStatus.subscription.whatsappQuota)) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {billingStatus.usage.reviewRequestsUsed} / {billingStatus.subscription.whatsappQuota} demandes d’avis utilisées
              </p>
            </div>

            {/* Jauge Cartes de visibilité */}
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="font-semibold text-slate-700">
                  Cartes de visibilité ce mois-ci
                </span>
                <span className="font-mono-nums font-bold text-slate-900">
                  {billingStatus.usage.geogridScansUsed} / {billingStatus.subscription.geogridQuota}
                </span>
              </div>
              <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-[#16A34A] transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(
                        (billingStatus.usage.geogridScansUsed /
                          Math.max(1, billingStatus.subscription.geogridQuota)) *
                          100
                      )
                    )}%`,
                  }}
                />
              </div>
              <p className="mt-2 text-xs text-slate-500">
                {billingStatus.usage.geogridScansUsed} / {billingStatus.subscription.geogridQuota} cartes de visibilité utilisées
              </p>
            </div>
          </div>
        )}

        {billingNotice && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-[#16A34A]">
            <Check className="h-4 w-4 shrink-0" />
            <span>{billingNotice}</span>
          </div>
        )}

        {billingError && (
          <div className="mt-4 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-semibold text-[#EA580C]">
            {billingError}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setShowPlanModal(true)}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white transition-colors hover:bg-blue-800"
          >
            <Sparkles className="h-4 w-4" />
            <span>Choisir / Changer de forfait</span>
          </button>

          <button
            type="button"
            onClick={handleOpenPortal}
            disabled={portalBusy}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            <CreditCard className="h-4 w-4 text-slate-600" />
            <span>
              {portalBusy ? 'Ouverture...' : 'Gérer mon paiement & mes factures'}
            </span>
          </button>
        </div>
      </section>

      {/* Coordonnées générales */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-xl font-bold text-slate-900">Mon Compte Entreprise</h2>
          <p className="mt-1 text-sm text-slate-600">
            Modifiez vos informations : les missions, votre Score de Santé et la vérification anti-suspension se mettent à jour automatiquement.
          </p>
        </div>

        <form onSubmit={handleSaveFeedback} className="mt-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="nom-entreprise"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Nom de l’entreprise
              </label>
              <input
                id="nom-entreprise"
                type="text"
                value={profile.nomEntreprise}
                onChange={(e) => handleFieldChange('nomEntreprise', e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="telephone-pro"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Téléphone / WhatsApp
              </label>
              <input
                id="telephone-pro"
                type="tel"
                value={profile.telephone}
                onChange={(e) => handleFieldChange('telephone', e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ville-zone"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                {currentTrade.zoneType === 'storefront'
                  ? 'Ville du local / salon'
                  : 'Ville et zone d’intervention'}
              </label>
              <input
                id="ville-zone"
                type="text"
                value={profile.ville}
                onChange={(e) => handleFieldChange('ville', e.target.value)}
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="adresse-pro"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Adresse du local (laisser vide si itinérant)
              </label>
              <input
                id="adresse-pro"
                type="text"
                value={profile.adresse || ''}
                onChange={(e) => handleFieldChange('adresse', e.target.value)}
                placeholder="Ex. 18 rue des Remparts"
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
            <label className="flex min-h-[40px] cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={Boolean(profile.hasNoWebsite)}
                onChange={(e) => handleFieldChange('hasNoWebsite', e.target.checked)}
                className="h-5 w-5 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
              />
              <span className="text-sm font-semibold text-slate-800">
                Je n’ai pas encore de site web (utiliser mon Mini-Site Business Pro Local)
              </span>
            </label>

            {!profile.hasNoWebsite && (
              <div className="mt-3">
                <label
                  htmlFor="site-web-pro"
                  className="mb-1 block text-xs font-semibold text-slate-600"
                >
                  URL de votre site web
                </label>
                <input
                  id="site-web-pro"
                  type="url"
                  value={profile.websiteUrl || ''}
                  onChange={(e) => handleFieldChange('websiteUrl', e.target.value)}
                  placeholder="https://www.monentreprise.fr"
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
              <div className="sm:col-span-8">
                <label
                  htmlFor="google-review-url"
                  className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-slate-800"
                >
                  <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                  Lien direct d’avis Google
                </label>
                <input
                  id="google-review-url"
                  type="url"
                  value={profile.googleReviewUrl || ''}
                  onChange={(e) => handleFieldChange('googleReviewUrl', e.target.value)}
                  placeholder="https://g.page/r/..."
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Dans votre fiche Google : cliquez sur « Demander des avis » puis collez le lien court ici.
                </p>
              </div>

              <div className="sm:col-span-4">
                <label
                  htmlFor="cooldown-days"
                  className="mb-1.5 block text-sm font-semibold text-slate-800"
                >
                  Délai anti-répétition (jours)
                </label>
                <input
                  id="cooldown-days"
                  type="number"
                  min={7}
                  max={180}
                  value={profile.cooldownDays ?? 45}
                  onChange={(e) =>
                    handleFieldChange(
                      'cooldownDays',
                      Math.max(7, Math.min(180, Number(e.target.value) || 45))
                    )
                  }
                  className="font-mono-nums min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 pt-3">
              <p className="text-sm font-semibold text-slate-800">
                Photo par défaut pour vos demandes d’avis
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Affichée sur vos cartes personnalisées WhatsApp et votre page QR / NFC.
              </p>
              <input
                ref={photoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleUploadTeamPhoto}
                className="hidden"
              />
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {profile.teamPhotoData && (
                  <img
                    src={profile.teamPhotoData}
                    alt="Photo d'équipe"
                    className="h-14 w-20 rounded-xl border border-slate-200 object-cover"
                  />
                )}
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Camera className="h-4 w-4 text-[#1D4ED8]" />
                  {profile.teamPhotoData ? 'Changer la photo' : 'Ajouter une photo'}
                </button>
                {profile.teamPhotoData && (
                  <button
                    type="button"
                    onClick={() => handleFieldChange('teamPhotoData', undefined)}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-slate-500 hover:bg-slate-200/60 hover:text-slate-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Retirer
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 text-sm font-semibold text-white transition-colors hover:bg-blue-800"
            >
              Enregistrer les informations
            </button>

            {savedNotice && (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#16A34A]">
                <Check className="h-4 w-4" />
                Modifications enregistrées
              </span>
            )}
          </div>
        </form>
      </section>

      {/* Sélecteur de métier avec recherche instantanée + filtre + création personnalisée */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Votre métier ({allTrades.length} métiers disponibles)
            </h3>
            <p className="mt-0.5 text-sm text-slate-600">
              Métier actif :{' '}
              <strong className="font-semibold text-slate-900">{currentTrade.name}</strong>{' '}
              <span aria-hidden="true">·</span> {getZoneLabel(currentTrade.zoneType)}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCustomForm((prev) => !prev)}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-[#1D4ED8] bg-blue-50 px-4 text-sm font-semibold text-[#1D4ED8] transition-colors hover:bg-blue-100"
          >
            {showCustomForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {showCustomForm ? 'Fermer' : '+ Ajouter un métier personnalisé'}
          </button>
        </div>

        {/* Formulaire d'ajout de métier personnalisé */}
        {showCustomForm && (
          <form
            onSubmit={handleCreateCustomTrade}
            className="mt-4 space-y-4 rounded-2xl border border-blue-200 bg-[#F8FAFC] p-4 sm:p-5"
          >
            <p className="text-sm font-bold text-slate-900">
              Créer un métier personnalisé
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Nom du métier
                </label>
                <input
                  type="text"
                  required
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Ex. Poseur de vérandas"
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Catégorie
                </label>
                <select
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                >
                  {TRADE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                  <option value="Autre service local">Autre service local</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Mode d’activité
                </label>
                <select
                  value={customZoneType}
                  onChange={(e) => setCustomZoneType(e.target.value as ZoneType)}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                >
                  <option value="service_area">Chez le client (déplacement)</option>
                  <option value="storefront">Adresse fixe (atelier / salon)</option>
                  <option value="hybrid">Hybride (atelier + déplacements)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white hover:bg-blue-800"
              >
                <Check className="h-4 w-4" />
                Ajouter et activer ce métier
              </button>
              <button
                type="button"
                onClick={() => setShowCustomForm(false)}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Annuler
              </button>
            </div>
          </form>
        )}

        {customAddedName && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-[#16A34A]">
            <Check className="h-4 w-4 shrink-0" />
            <span>
              Le métier « {customAddedName} » a été ajouté et sélectionné : vos missions d’Accueil ont été mises à jour.
            </span>
          </div>
        )}

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="relative sm:col-span-7">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un métier (ex. Électricien, Coutelier, Barbier...)"
              className="min-h-[48px] w-full rounded-xl border border-slate-300 pl-10 pr-4 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <div className="sm:col-span-5">
            <select
              aria-label="Filtrer par catégorie"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
            >
              <option value="all">Toutes les catégories ({allTrades.length})</option>
              {customTrades.length > 0 && (
                <option value="__custom__">
                  Métiers personnalisés ({customTrades.length})
                </option>
              )}
              {TRADE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 max-h-80 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
          {filteredTrades.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-sm font-medium text-slate-700">
                Aucun métier ne correspond à « {searchQuery} ».
              </p>
              <button
                type="button"
                onClick={() => {
                  setCustomName(searchQuery.trim());
                  setShowCustomForm(true);
                }}
                className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-semibold text-white hover:bg-blue-800"
              >
                <Plus className="h-4 w-4" />
                Créer « {searchQuery.trim() || 'un métier personnalisé'} »
              </button>
            </div>
          ) : (
            filteredTrades.map((trade) => {
              const isSelected = trade.id === currentTrade.id;
              return (
                <button
                  key={trade.id}
                  type="button"
                  onClick={() => handleFieldChange('metierId', trade.id)}
                  className={`flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                    isSelected ? 'bg-blue-50/80' : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                        isSelected
                          ? 'bg-[#1D4ED8] text-white'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {trade.zoneType === 'service_area' && <Truck className="h-4 w-4" />}
                      {trade.zoneType === 'storefront' && <Store className="h-4 w-4" />}
                      {trade.zoneType === 'hybrid' && <Building2 className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-bold ${
                          isSelected ? 'text-[#1D4ED8]' : 'text-slate-900'
                        }`}
                      >
                        {trade.name}
                        {trade.isCustom ? ' · Personnalisé' : ''}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {trade.category} · {getZoneLabel(trade.zoneType)}
                      </p>
                    </div>
                  </div>

                  {isSelected && (
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-[#1D4ED8]">
                      <Check className="h-4 w-4" />
                      Actif
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </section>

      {/* Section installation sur téléphone (PWA) */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Ajouter sur l’écran d’accueil
            </h3>
            <p className="mt-0.5 text-sm text-slate-600">
              {isInstalled
                ? 'Business Pro Local est déjà installé sur cet appareil.'
                : 'Ouvrez Business Pro Local en un geste entre deux interventions ou deux clients.'}
            </p>
          </div>
        </div>

        {!isInstalled && (
          <div className="shrink-0">
            {isInstallable ? (
              <button
                type="button"
                onClick={install}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50"
              >
                <Download className="h-4 w-4 text-[#1D4ED8]" />
                Installer l’application
              </button>
            ) : isIOS ? (
              <button
                type="button"
                onClick={() => setShowIOSGuide(true)}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-900 hover:bg-slate-50"
              >
                <Share className="h-4 w-4 text-[#1D4ED8]" />
                Ajouter sur iPhone / iPad
              </button>
            ) : (
              <span className="text-xs font-medium text-slate-500">
                Compatible ajout écran d’accueil
              </span>
            )}
          </div>
        )}
      </section>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h4 className="text-lg font-bold text-slate-900">
              Installer sur iPhone / iPad
            </h4>
            <ol className="mt-3 space-y-2 text-sm text-slate-700">
              <li>1. Touchez le bouton <strong>Partager</strong> en bas de Safari.</li>
              <li>2. Faites défiler et touchez <strong>Sur l’écran d’accueil</strong>.</li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#1D4ED8] text-sm font-semibold text-white"
            >
              Compris
            </button>
          </div>
        </div>
      )}

      {/* Modal Choisir / Changer de forfait */}
      {showPlanModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h4 className="font-display text-xl font-extrabold text-slate-900">
                  Choisir votre forfait Business Pro Local
                </h4>
                <p className="mt-1 text-sm text-slate-600">
                  {billingStatus?.stripeConfigured
                    ? 'Paiement sécurisé via Stripe. Changement ou annulation en 1 clic.'
                    : 'Mode Test Stripe actif : votre forfait est activé instantanément sans prélèvement.'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setShowPlanModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                <button
                  type="button"
                  onClick={() => setSelectedCycle('monthly')}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-bold ${
                    selectedCycle === 'monthly'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600'
                  }`}
                >
                  Mensuel
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedCycle('yearly')}
                  className={`min-h-[36px] rounded-lg px-3 text-xs font-bold ${
                    selectedCycle === 'yearly'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-slate-600'
                  }`}
                >
                  Annuel (-20 %)
                </button>
              </div>

              <select
                aria-label="Devise"
                value={selectedCurrency}
                onChange={(e) => setSelectedCurrency(e.target.value as BillingCurrency)}
                className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"
              >
                {Object.values(CURRENCY_SETTINGS).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              {PRICING_PLANS.map((plan) => {
                const price = formatPlanPrice(plan.id, selectedCycle, selectedCurrency);
                const isCurrent =
                  billingStatus?.subscription.plan === plan.id &&
                  billingStatus?.subscription.status === 'active';
                return (
                  <div
                    key={plan.id}
                    className={`flex flex-col justify-between rounded-2xl border p-5 ${
                      plan.recommended
                        ? 'border-[#1D4ED8] bg-blue-50/30'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-display text-lg font-extrabold text-slate-900">
                          {plan.name}
                        </p>
                        {plan.recommended && (
                          <span className="text-xs font-bold text-[#1D4ED8]">
                            Recommandé
                          </span>
                        )}
                      </div>
                      <p className="mt-2 font-mono-nums font-display text-3xl font-extrabold text-slate-900">
                        {price.formatted}
                        <span className="text-xs font-medium text-slate-500"> / mois</span>
                      </p>
                      <ul className="mt-4 space-y-2">
                        {plan.features.slice(0, 5).map((f) => (
                          <li key={f} className="flex items-start gap-2 text-xs text-slate-700">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16A34A]" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      disabled={checkoutBusyPlan !== null || isCurrent}
                      onClick={() => handleSelectPlan(plan.id)}
                      className={`mt-5 flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl text-sm font-bold transition-colors disabled:opacity-60 ${
                        plan.recommended
                          ? 'bg-[#1D4ED8] text-white hover:bg-blue-800'
                          : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <span>
                        {checkoutBusyPlan === plan.id
                          ? 'Activation...'
                          : isCurrent
                            ? 'Forfait actuel'
                            : `Activer ${plan.name}`}
                      </span>
                      {!isCurrent && <ArrowRight className="h-4 w-4" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal Aperçu Portail Paiement & Factures (Mode Test Stripe) */}
      {portalPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Receipt className="h-5 w-5 text-[#1D4ED8]" />
                <h4 className="font-display text-lg font-extrabold text-slate-900">
                  Paiement & Factures (Mode Test Stripe)
                </h4>
              </div>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setPortalPreview(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                <p className="text-xs font-semibold text-slate-500">Moyen de paiement</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {portalPreview.paymentMethodSummary}
                </p>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-700">Dernières factures</p>
                <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {portalPreview.invoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-3 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900">{inv.label}</p>
                        <p className="text-slate-500">{inv.date}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono-nums font-bold text-slate-900">
                          {inv.amountLabel}
                        </p>
                        <p className="font-semibold text-[#16A34A]">{inv.statusLabel}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPortalPreview(null)}
              className="mt-5 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-slate-900 text-sm font-bold text-white"
            >
              Fermer
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
