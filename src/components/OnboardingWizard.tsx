import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Plus,
  Search,
  Sparkles,
  Star,
  Store,
  Truck,
  X,
} from 'lucide-react';
import {
  getTradeById,
  getZoneLabel,
  TRADE_CATEGORIES,
  TRADES,
} from '../data/trades';
import {
  analyzeOnboardingApi,
  createBusiness,
  createCustomTradeApi,
  searchPlacesQuick,
} from '../lib/api';
import {
  AuditSummary,
  BusinessProfile,
  Trade,
  WeeklyMissionTemplate,
  ZoneType,
} from '../types';
import { AntiSuspensionCard } from './AntiSuspensionCard';

interface OnboardingWizardProps {
  customTrades: Trade[];
  onAddCustomTrade: (trade: Trade) => void;
  onCompleted: (business: BusinessProfile) => void;
  onCancelToDemo?: () => void;
}

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  customTrades,
  onAddCustomTrade,
  onCompleted,
  onCancelToDemo,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Étape 1 : Votre entreprise
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [hasNoWebsite, setHasNoWebsite] = useState(false);
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [googleRating, setGoogleRating] = useState('4.7');
  const [reviewCount, setReviewCount] = useState('18');
  const [placesQuery, setPlacesQuery] = useState('');
  const [placesNote, setPlacesNote] = useState<string | null>(null);
  const [placesResults, setPlacesResults] = useState<
    Array<{ name: string; address: string; rating: number; reviewCount: number }>
  >([]);
  const [searchingPlaces, setSearchingPlaces] = useState(false);

  // Étape 2 : Votre métier
  const [selectedTradeId, setSelectedTradeId] = useState<string>('menuisier');
  const [tradeSearch, setTradeSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCategory, setCustomCategory] = useState<string>(TRADE_CATEGORIES[0]);
  const [customZoneType, setCustomZoneType] = useState<ZoneType>('service_area');

  // Étape 3 : Diagnostic immédiat
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [auditResult, setAuditResult] = useState<AuditSummary | null>(null);
  const [weeklyMissions, setWeeklyMissions] = useState<WeeklyMissionTemplate[]>([]);
  const [createdBusiness, setCreatedBusiness] = useState<BusinessProfile | null>(null);

  const allTrades = useMemo(() => [...customTrades, ...TRADES], [customTrades]);
  const selectedTrade = getTradeById(selectedTradeId, customTrades);

  const filteredTrades = useMemo(() => {
    const q = normalizeSearch(tradeSearch.trim());
    return allTrades.filter((trade) => {
      const catMatch = selectedCategory === 'all' || trade.category === selectedCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        normalizeSearch(trade.name).includes(q) ||
        normalizeSearch(trade.category).includes(q)
      );
    });
  }, [allTrades, tradeSearch, selectedCategory]);

  const handleQuickPlaceSearch = async () => {
    const q = (placesQuery || name).trim();
    if (q.length < 2) {
      setPlacesNote('Saisissez le nom de votre entreprise pour lancer la recherche.');
      return;
    }
    setSearchingPlaces(true);
    setPlacesNote(null);
    try {
      const res = await searchPlacesQuick(`${q} ${city}`.trim());
      if (!res.configured) {
        setPlacesNote(
          'Recherche automatique Google Places non configurée sur cet environnement : utilisez la saisie directe ci-dessous en 5 secondes.'
        );
        setPlacesResults([]);
      } else if (res.results.length === 0) {
        setPlacesNote('Aucune fiche trouvée pour cette recherche. Vous pouvez saisir vos chiffres ci-dessous.');
        setPlacesResults([]);
      } else {
        setPlacesResults(res.results);
      }
    } catch {
      setPlacesNote('Saisie manuelle rapide activée ci-dessous.');
    } finally {
      setSearchingPlaces(false);
    }
  };

  const handleCreateCustomTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;
    setError(null);
    try {
      const created = await createCustomTradeApi({
        name: customName.trim(),
        category: customCategory,
        zoneType: customZoneType,
      });
      onAddCustomTrade(created);
      setSelectedTradeId(created.id);
      setCustomName('');
      setShowCustomForm(false);
      setTradeSearch('');
      setSelectedCategory('all');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de la création du métier.');
    }
  };

  const handleGoToStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (name.trim().length < 2 || city.trim().length < 2) {
      setError('Merci d’indiquer le nom de votre entreprise et votre ville principale.');
      return;
    }
    setStep(2);
  };

  const handleRunDiagnosis = async () => {
    setError(null);
    setIsAnalyzing(true);
    try {
      const parsedRating = Number.parseFloat(googleRating.replace(',', '.'));
      const parsedReviews = Number.parseInt(reviewCount, 10);

      const analysis = await analyzeOnboardingApi({
        name: name.trim(),
        tradeId: selectedTrade.id,
        city: city.trim(),
        address: address.trim() || undefined,
        phone: phone.trim(),
        websiteUrl: hasNoWebsite ? undefined : websiteUrl.trim() || undefined,
        hasNoWebsite,
        googleRating: Number.isFinite(parsedRating) ? parsedRating : 4.7,
        reviewCount: Number.isFinite(parsedReviews) ? parsedReviews : 0,
      });

      const saved = await createBusiness({
        name: name.trim(),
        tradeId: selectedTrade.id,
        city: city.trim(),
        address: address.trim() || undefined,
        phone: phone.trim(),
        whatsappNumber: phone.trim(),
        websiteUrl: hasNoWebsite ? undefined : websiteUrl.trim() || undefined,
        hasNoWebsite,
        googleRating: Number.isFinite(parsedRating) ? parsedRating : 4.7,
        reviewCount: Number.isFinite(parsedReviews) ? parsedReviews : 0,
      });

      setAuditResult(analysis.audit);
      setWeeklyMissions(analysis.missions);
      setCreatedBusiness(saved);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible d’analyser votre fiche.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFinish = async () => {
    if (!createdBusiness) return;
    setIsSaving(true);
    onCompleted(createdBusiness);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] px-4 py-6 sm:px-6 lg:py-10">
      <div className="mx-auto max-w-3xl space-y-6">
        {/* Barre supérieure */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D4ED8] font-display text-base font-extrabold text-white">
              B
            </div>
            <div>
              <p className="font-display text-base font-bold text-slate-900">
                Business Pro Local
              </p>
              <p className="text-xs text-slate-500">Configuration guidée en 90 secondes</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono-nums text-sm font-bold text-[#1D4ED8]">
              Étape {step} / 3
            </span>
            {onCancelToDemo && (
              <button
                type="button"
                onClick={onCancelToDemo}
                className="min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Mode Démo
              </button>
            )}
          </div>
        </div>

        {/* Barre de progression */}
        <div className="grid grid-cols-3 gap-2">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-2 rounded-full transition-colors ${
                idx <= step ? 'bg-[#1D4ED8]' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        {error && (
          <div className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-semibold text-[#EA580C]">
            {error}
          </div>
        )}

        {/* ÉTAPE 1 : Votre entreprise */}
        {step === 1 && (
          <form
            onSubmit={handleGoToStep2}
            className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7"
          >
            <div>
              <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                1. Parlez-nous de votre entreprise
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Ces informations permettent d’évaluer votre visibilité et de vérifier les risques de blocage Google.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Nom officiel de l’entreprise *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex. Menuiserie Dupont"
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Ville principale *
                </label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Ex. Lyon, Toulouse, Nantes..."
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Téléphone / WhatsApp
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="06 12 34 56 78"
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Adresse (si vous recevez du public)
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Laissez vide si vous vous déplacez uniquement"
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            {/* Site web */}
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
              <label className="flex min-h-[44px] cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={hasNoWebsite}
                  onChange={(e) => setHasNoWebsite(e.target.checked)}
                  className="h-5 w-5 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                />
                <span className="text-sm font-semibold text-slate-800">
                  Je n’ai pas encore de site web
                </span>
              </label>

              {!hasNoWebsite && (
                <div className="mt-3">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Adresse de votre site web actuel
                  </label>
                  <input
                    type="url"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://www.monentreprise.fr"
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              )}
            </div>

            {/* Note Google actuelle + recherche rapide assistée */}
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Votre fiche Google actuelle (optionnel)
                  </p>
                  <p className="text-xs text-slate-500">
                    Estimez ou recherchez votre note et votre nombre d’avis actuels
                  </p>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={placesQuery}
                    onChange={(e) => setPlacesQuery(e.target.value)}
                    placeholder="Nom sur Google..."
                    className="min-h-[40px] w-40 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleQuickPlaceSearch}
                    disabled={searchingPlaces}
                    className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {searchingPlaces ? '...' : 'Rechercher'}
                  </button>
                </div>
              </div>

              {placesNote && (
                <p className="text-xs font-medium text-slate-600">{placesNote}</p>
              )}

              {placesResults.length > 0 && (
                <div className="space-y-1.5">
                  {placesResults.map((place, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setName(place.name);
                        setGoogleRating(String(place.rating));
                        setReviewCount(String(place.reviewCount));
                        setPlacesResults([]);
                      }}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs hover:border-[#1D4ED8]"
                    >
                      <span className="font-semibold text-slate-900">
                        {place.name} · {place.address}
                      </span>
                      <span className="font-mono-nums font-bold text-[#1D4ED8]">
                        {place.rating} ({place.reviewCount})
                      </span>
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Note Google actuelle (/5)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={googleRating}
                    onChange={(e) => setGoogleRating(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono-nums text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nombre d’avis estimé
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={reviewCount}
                    onChange={(e) => setReviewCount(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-mono-nums text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 text-base font-bold text-white transition-colors hover:bg-blue-800 sm:w-auto"
              >
                <span>Continuer vers mon métier</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </form>
        )}

        {/* ÉTAPE 2 : Votre métier */}
        {step === 2 && (
          <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                  2. Choisissez votre métier
                </h1>
                <p className="mt-1 text-sm text-slate-600">
                  Nous adaptons automatiquement vos missions et votre vérification anti-suspension.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCustomForm((prev) => !prev)}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#1D4ED8] bg-blue-50 px-3.5 text-sm font-semibold text-[#1D4ED8] hover:bg-blue-100"
              >
                {showCustomForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {showCustomForm ? 'Fermer' : '+ Ajouter un métier personnalisé'}
              </button>
            </div>

            {showCustomForm && (
              <form
                onSubmit={handleCreateCustomTrade}
                className="space-y-3 rounded-xl border border-blue-200 bg-[#F8FAFC] p-4"
              >
                <p className="text-sm font-bold text-slate-900">
                  Nouveau métier personnalisé
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <input
                    type="text"
                    required
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Ex. Poseur de vérandas"
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  />
                  <select
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  >
                    {TRADE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="Autre service local">Autre service local</option>
                  </select>
                  <select
                    value={customZoneType}
                    onChange={(e) => setCustomZoneType(e.target.value as ZoneType)}
                    className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="service_area">Chez le client</option>
                    <option value="storefront">Adresse fixe (atelier/salon)</option>
                    <option value="hybrid">Hybride (atelier + déplacements)</option>
                  </select>
                </div>
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-semibold text-white"
                >
                  <Check className="h-4 w-4" />
                  Ajouter ce métier
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="relative sm:col-span-7">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={tradeSearch}
                  onChange={(e) => setTradeSearch(e.target.value)}
                  placeholder="Rechercher parmi 90+ métiers..."
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 pl-10 pr-4 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-5">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm focus:border-[#1D4ED8] focus:outline-none"
                >
                  <option value="all">Toutes les catégories ({allTrades.length})</option>
                  {TRADE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100">
              {filteredTrades.map((trade) => {
                const active = trade.id === selectedTrade.id;
                return (
                  <button
                    key={trade.id}
                    type="button"
                    onClick={() => setSelectedTradeId(trade.id)}
                    className={`flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${
                      active ? 'bg-blue-50' : 'bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                          active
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
                            active ? 'text-[#1D4ED8]' : 'text-slate-900'
                          }`}
                        >
                          {trade.name}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {trade.category} · {getZoneLabel(trade.zoneType)}
                        </p>
                      </div>
                    </div>
                    {active && <Check className="h-5 w-5 shrink-0 text-[#1D4ED8]" />}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-between">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ArrowLeft className="h-4 w-4" />
                Retour
              </button>
              <button
                type="button"
                onClick={handleRunDiagnosis}
                disabled={isAnalyzing}
                className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 text-base font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
              >
                <Sparkles className="h-5 w-5" />
                {isAnalyzing ? 'Analyse en cours...' : 'Lancer mon diagnostic immédiat'}
              </button>
            </div>
          </div>
        )}

        {/* ÉTAPE 3 : Diagnostic immédiat ("Effet Waouh") */}
        {step === 3 && auditResult && (
          <div className="space-y-6">
            {/* Score de santé /100 */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#1D4ED8]">
                    Diagnostic immédiat · {name}
                  </p>
                  <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
                    Votre Score de Santé locale
                  </h1>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {auditResult.healthScore >= 80
                      ? 'Excellente base ! Votre fiche inspire confiance et reste bien protégée. Voici vos 3 priorités de la semaine pour attirer encore plus d’appels.'
                      : 'Votre entreprise a un fort potentiel local. Quelques ajustements simples vont vite sécuriser votre fiche et augmenter vos appels.'}
                  </p>
                </div>

                <div className="shrink-0 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-6 py-4 text-center">
                  <p className="text-xs font-semibold text-slate-500">Score actuel</p>
                  <p
                    className={`font-mono-nums mt-1 text-4xl font-extrabold ${
                      auditResult.healthScore >= 80 ? 'text-[#16A34A]' : 'text-[#EA580C]'
                    }`}
                  >
                    {auditResult.healthScore}
                    <span className="text-lg text-slate-400">/100</span>
                  </p>
                  <div className="mt-1 flex items-center justify-center gap-1 text-xs font-semibold text-slate-600">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    <span>
                      {googleRating} ({reviewCount} avis)
                    </span>
                  </div>
                </div>
              </div>

              {/* 3 actions prioritaires de la semaine */}
              <div className="mt-6 border-t border-slate-100 pt-5">
                <h2 className="text-base font-bold text-slate-900">
                  Vos 3 actions prioritaires pour cette semaine ({selectedTrade.name})
                </h2>
                <div className="mt-3 divide-y divide-slate-100">
                  {weeklyMissions.map((mission, idx) => (
                    <div key={mission.id} className="flex items-start gap-3 py-3">
                      <span className="font-mono-nums flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-xs font-bold text-[#1D4ED8]">
                        0{idx + 1}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-slate-900">{mission.titre}</p>
                        <p className="mt-0.5 text-xs text-slate-600">{mission.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Encadré dédié Vérification Anti-Suspension Google */}
            <AntiSuspensionCard audit={auditResult} showProofChecklist={false} />

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#16A34A]">
                <CheckCircle2 className="h-5 w-5" />
                <span>Fiche enregistrée et prête dans votre tableau de bord</span>
              </div>
              <button
                type="button"
                onClick={handleFinish}
                disabled={isSaving}
                className="flex min-h-[54px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-7 text-base font-bold text-white transition-colors hover:bg-blue-800"
              >
                <span>Accéder à mon Tableau de Bord</span>
                <ArrowRight className="h-5 w-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
