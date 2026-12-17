import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Download,
  QrCode,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import { getTradeById, getTradeTemplates, TRADES } from '../data/trades';
import { analyzeBusinessHealth } from '../lib/antiSuspension';
import { downloadA4PosterPdf, generateQrDataUrl } from '../lib/qrPosterPdf';
import { sanitizeExternalHttpUrl } from '../lib/urlSafety';
import { PublicFooter } from './PublicFooter';
import { PublicHeader } from './PublicHeader';

export type FreeToolTab = 'audit' | 'qr' | 'calculator';

export interface AuditPrefillData {
  name?: string;
  city?: string;
  trade?: string;
}

function resolveTradeIdFromParam(rawTrade?: string): string | null {
  const cleaned = (rawTrade || '').trim().toLowerCase();
  if (!cleaned) return null;
  const exactId = TRADES.find((t) => t.id.toLowerCase() === cleaned);
  if (exactId) return exactId.id;
  const exactName = TRADES.find((t) => t.name.toLowerCase() === cleaned);
  if (exactName) return exactName.id;
  const partialName = TRADES.find((t) => t.name.toLowerCase().includes(cleaned));
  return partialName ? partialName.id : null;
}

interface PublicFreeToolsPageProps {
  initialTool?: FreeToolTab;
  initialAuditPrefill?: AuditPrefillData | null;
  isAuthenticatedOrDemo: boolean;
  onNavigateLanding: (sectionId?: string) => void;
  onNavigateLegal: (page: 'mentions-legales' | 'confidentialite' | 'cgu') => void;
  onNavigateAuth: (mode: 'login' | 'register') => void;
  onEnterDemo: () => void;
  onReturnToApp?: () => void;
}

export const PublicFreeToolsPage: React.FC<PublicFreeToolsPageProps> = ({
  initialTool = 'audit',
  initialAuditPrefill = null,
  isAuthenticatedOrDemo,
  onNavigateLanding,
  onNavigateLegal,
  onNavigateAuth,
  onEnterDemo,
  onReturnToApp,
}) => {
  const [activeTool, setActiveTool] = useState<FreeToolTab>(initialTool);

  useEffect(() => {
    setActiveTool(initialTool);
  }, [initialTool]);

  // --- Outil 1 : Audit gratuit ---
  const [auditName, setAuditName] = useState(
    () => initialAuditPrefill?.name?.trim() || 'Menuiserie Moreau'
  );
  const [auditCity, setAuditCity] = useState(
    () => initialAuditPrefill?.city?.trim() || 'Nantes'
  );
  const [auditTradeId, setAuditTradeId] = useState(
    () => resolveTradeIdFromParam(initialAuditPrefill?.trade) || 'menuisier'
  );
  const [auditRating, setAuditRating] = useState('4.4');
  const [auditReviews, setAuditReviews] = useState('14');
  const [auditHasWebsite, setAuditHasWebsite] = useState(false);
  const [auditWebsiteUrl, setAuditWebsiteUrl] = useState('');
  const [auditSubmitted, setAuditSubmitted] = useState(() =>
    Boolean(
      initialAuditPrefill?.name?.trim() ||
        initialAuditPrefill?.city?.trim() ||
        initialAuditPrefill?.trade?.trim()
    )
  );

  useEffect(() => {
    if (!initialAuditPrefill) return;
    const hasPrefill = Boolean(
      initialAuditPrefill.name?.trim() ||
        initialAuditPrefill.city?.trim() ||
        initialAuditPrefill.trade?.trim()
    );
    if (!hasPrefill) return;

    if (initialAuditPrefill.name?.trim()) {
      setAuditName(initialAuditPrefill.name.trim());
    }
    if (initialAuditPrefill.city?.trim()) {
      setAuditCity(initialAuditPrefill.city.trim());
    }
    const matchedTradeId = resolveTradeIdFromParam(initialAuditPrefill.trade);
    if (matchedTradeId) {
      setAuditTradeId(matchedTradeId);
    }
    setActiveTool('audit');
    setAuditSubmitted(true);
  }, [initialAuditPrefill]);

  const auditResult = useMemo(() => {
    const trade = getTradeById(auditTradeId);
    const parsedRating = Math.min(5, Math.max(1, parseFloat(auditRating) || 4.4));
    const parsedCount = Math.max(0, parseInt(auditReviews, 10) || 0);
    const summary = analyzeBusinessHealth({
      name: auditName.trim() || 'Mon Entreprise',
      city: auditCity.trim() || 'Lyon',
      phone: '06 00 00 00 00',
      websiteUrl: auditHasWebsite ? auditWebsiteUrl : undefined,
      hasNoWebsite: !auditHasWebsite,
      googleRating: parsedRating,
      reviewCount: parsedCount,
      trade,
    });
    const templates = getTradeTemplates(trade, auditCity.trim() || undefined);
    return { summary, trade, templates };
  }, [auditName, auditCity, auditTradeId, auditRating, auditReviews, auditHasWebsite, auditWebsiteUrl]);

  // --- Outil 2 : Générateur gratuit d'Affiche QR Code ---
  const [qrBusinessName, setQrBusinessName] = useState('Plomberie Lefèvre');
  const [qrCity, setQrCity] = useState('Bordeaux');
  const [qrGoogleUrl, setQrGoogleUrl] = useState('https://g.page/r/exemple-avis-google/review');
  const [qrThemeColor, setQrThemeColor] = useState('#1D4ED8');
  const [qrPreviewDataUrl, setQrPreviewDataUrl] = useState<string>('');
  const [qrDownloading, setQrDownloading] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);

  const safeQrUrl = useMemo(() => {
    return sanitizeExternalHttpUrl(qrGoogleUrl) || 'https://www.google.com/maps';
  }, [qrGoogleUrl]);

  useEffect(() => {
    let active = true;
    generateQrDataUrl(safeQrUrl, '#0F172A').then((url) => {
      if (active) setQrPreviewDataUrl(url);
    });
    return () => {
      active = false;
    };
  }, [safeQrUrl]);

  const handleDownloadFreePoster = async (e: React.FormEvent) => {
    e.preventDefault();
    setQrError(null);
    const validatedUrl = sanitizeExternalHttpUrl(qrGoogleUrl);
    if (!validatedUrl) {
      setQrError('Saisissez un lien Google valide commençant par https://');
      return;
    }
    setQrDownloading(true);
    try {
      await downloadA4PosterPdf({
        businessName: qrBusinessName.trim() || 'Votre Entreprise',
        tradeName: 'Votre avis compte pour nous',
        city: qrCity.trim() || 'France',
        headline: 'Votre avis compte énormément !',
        subheadline: 'Scannez ce code avec votre téléphone pour laisser un avis Google en 20 secondes.',
        themeHex: qrThemeColor,
        reviewUrl: validatedUrl,
        footerCredit: 'Créé gratuitement avec Business Pro Local',
      });
    } finally {
      setQrDownloading(false);
    }
  };

  // --- Outil 3 : Calculateur d'avis 5 étoiles ---
  const [calcCurrentRating, setCalcCurrentRating] = useState('4.1');
  const [calcCurrentCount, setCalcCurrentCount] = useState('16');
  const [calcTargetRating, setCalcTargetRating] = useState('4.7');

  const calcResult = useMemo(() => {
    const r = Math.min(5, Math.max(1, parseFloat(calcCurrentRating.replace(',', '.')) || 4.1));
    const n = Math.max(1, parseInt(calcCurrentCount, 10) || 16);
    const target = Math.min(4.99, Math.max(1.1, parseFloat(calcTargetRating.replace(',', '.')) || 4.7));

    if (r >= target) {
      return {
        alreadyReached: true,
        neededReviews: 0,
        projectedRating: r,
        weeksAtSlowPace: 0,
        weeksAtFastPace: 0,
      };
    }

    const rawNeeded = (n * (target - r)) / (5 - target);
    const neededReviews = Math.max(1, Math.ceil(rawNeeded));
    const projectedRating = (n * r + neededReviews * 5) / (n + neededReviews);
    const weeksAtSlowPace = Math.ceil(neededReviews / 2); // ~2 avis/semaine avec WhatsApp
    const weeksAtFastPace = Math.ceil(neededReviews / 4); // ~4 avis/semaine avec relances + QR

    return {
      alreadyReached: false,
      neededReviews,
      projectedRating,
      weeksAtSlowPace,
      weeksAtFastPace,
    };
  }, [calcCurrentRating, calcCurrentCount, calcTargetRating]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <PublicHeader
        currentPath="/outils-gratuits"
        isAuthenticatedOrDemo={isAuthenticatedOrDemo}
        onNavigateLanding={onNavigateLanding}
        onNavigateFreeTools={() => setActiveTool('audit')}
        onNavigateAuth={(mode) => onNavigateAuth(mode)}
        onEnterDemo={onEnterDemo}
        onReturnToApp={onReturnToApp}
      />

      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="text-center">
          <p className="text-xs font-semibold text-[#1D4ED8]">
            Outils 100 % gratuits · Sans création de compte
          </p>
          <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            3 outils gratuits pour vérifier et booster votre présence locale
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600 sm:text-base">
            Auditez votre fiche Google, téléchargez votre affiche QR Code A4 et calculez exactement combien d’avis 5 étoiles il vous manque.
          </p>
        </div>

        {/* Sélecteur des 3 onglets */}
        <div className="mt-8 grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 sm:grid-cols-3">
          <button
            type="button"
            onClick={() => setActiveTool('audit')}
            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors ${
              activeTool === 'audit'
                ? 'bg-[#1D4ED8] text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>1. Audit fiche Google</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTool('qr')}
            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors ${
              activeTool === 'qr'
                ? 'bg-[#1D4ED8] text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <QrCode className="h-4 w-4 shrink-0" />
            <span>2. Affiche QR Code PDF</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTool('calculator')}
            className={`flex min-h-[48px] items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-colors ${
              activeTool === 'calculator'
                ? 'bg-[#1D4ED8] text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Calculator className="h-4 w-4 shrink-0" />
            <span>3. Calculateur d’avis 5★</span>
          </button>
        </div>

        {/* OUTIL 1 : AUDIT GRATUIT */}
        {activeTool === 'audit' && (
          <section className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setAuditSubmitted(true);
              }}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5"
            >
              <h2 className="font-display text-lg font-bold text-slate-900">
                Vos informations actuelles
              </h2>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nom de votre entreprise
                </label>
                <input
                  type="text"
                  required
                  value={auditName}
                  onChange={(e) => setAuditName(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Ville principale
                  </label>
                  <input
                    type="text"
                    required
                    value={auditCity}
                    onChange={(e) => setAuditCity(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Métier
                  </label>
                  <select
                    value={auditTradeId}
                    onChange={(e) => setAuditTradeId(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  >
                    {TRADES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Note Google actuelle
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="1"
                    max="5"
                    value={auditRating}
                    onChange={(e) => setAuditRating(e.target.value)}
                    className="font-mono-nums min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Nombre d’avis estimé
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={auditReviews}
                    onChange={(e) => setAuditReviews(e.target.value)}
                    className="font-mono-nums min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-slate-800">
                  <input
                    type="checkbox"
                    checked={auditHasWebsite}
                    onChange={(e) => setAuditHasWebsite(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
                  />
                  <span>J’ai déjà un site internet</span>
                </label>
                {auditHasWebsite && (
                  <input
                    type="url"
                    value={auditWebsiteUrl}
                    onChange={(e) => setAuditWebsiteUrl(e.target.value)}
                    placeholder="https://www.monentreprise.fr"
                    className="mt-2.5 min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                )}
              </div>

              <button
                type="submit"
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white hover:bg-blue-800"
              >
                <Sparkles className="h-4 w-4" />
                <span>Calculer mon Score de Santé</span>
              </button>
            </form>

            <div className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-semibold text-slate-500">
                    Diagnostic instantané · {auditResult.trade.name}
                  </p>
                  <h3 className="mt-0.5 font-display text-xl font-extrabold text-slate-900">
                    {auditName.trim() || 'Votre fiche Google'} ({auditCity.trim() || 'Secteur'})
                  </h3>
                </div>
                <div className="text-right">
                  <span className="font-mono-nums font-display text-3xl font-extrabold text-[#1D4ED8]">
                    {auditResult.summary.healthScore}/100
                  </span>
                  <p
                    className={`text-xs font-bold ${
                      auditResult.summary.status === 'safe'
                        ? 'text-[#16A34A]'
                        : 'text-[#EA580C]'
                    }`}
                  >
                    {auditResult.summary.statusLabel}
                  </p>
                </div>
              </div>

              {auditResult.summary.alerts.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-bold text-slate-700">
                    Alertes anti-suspension détectées ({auditResult.summary.alerts.length})
                  </p>
                  {auditResult.summary.alerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="rounded-xl border border-orange-200 bg-orange-50/70 p-3.5"
                    >
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#EA580C]" />
                        <div>
                          <p className="text-sm font-bold text-slate-900">{alert.title}</p>
                          <p className="mt-0.5 text-xs text-slate-700">{alert.description}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div>
                <p className="text-xs font-bold text-slate-700">
                  Aperçu de vos 3 opportunités prioritaires
                </p>
                <ul className="mt-2.5 space-y-2">
                  {auditResult.templates.missions.map((m) => (
                    <li
                      key={m.id}
                      className="flex items-start gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-800"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                      <div>
                        <span className="font-semibold">{m.titre}</span>
                        <span className="text-slate-500"> · {m.dureeEstimee}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>

              {auditSubmitted && (
                <p className="text-xs font-medium text-[#16A34A]">
                  Audit actualisé avec vos données.
                </p>
              )}

              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                <p className="text-sm font-bold text-slate-900">
                  Passez de {auditResult.summary.healthScore}/100 à 95+/100 sans effort
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateAuth('register')}
                  className="mt-3 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white hover:bg-blue-800"
                >
                  <span>Corriger automatiquement avec 14 jours d’essai gratuit</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* OUTIL 2 : GÉNÉRATEUR GRATUIT D'AFFICHE QR CODE */}
        {activeTool === 'qr' && (
          <section className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form
              onSubmit={handleDownloadFreePoster}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6"
            >
              <h2 className="font-display text-lg font-bold text-slate-900">
                Créez votre affiche A4 prête à imprimer
              </h2>
              <p className="text-sm text-slate-600">
                Posez-la au comptoir, dans votre camion ou sur votre dossier devis pour récolter des avis sur place.
              </p>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nom de votre entreprise
                </label>
                <input
                  type="text"
                  required
                  value={qrBusinessName}
                  onChange={(e) => setQrBusinessName(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ville / Secteur
                </label>
                <input
                  type="text"
                  value={qrCity}
                  onChange={(e) => setQrCity(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Votre lien d’avis Google
                </label>
                <input
                  type="url"
                  required
                  value={qrGoogleUrl}
                  onChange={(e) => setQrGoogleUrl(e.target.value)}
                  placeholder="https://g.page/r/..."
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Astuce : dans votre fiche Google, cliquez sur « Demander des avis » pour copier ce lien.
                </p>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-slate-700">
                  Couleur du bandeau
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { hex: '#1D4ED8', label: 'Bleu Pro' },
                    { hex: '#0F172A', label: 'Anthracite' },
                    { hex: '#15803D', label: 'Vert Artisan' },
                    { hex: '#C2410C', label: 'Terracotta' },
                  ].map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      onClick={() => setQrThemeColor(c.hex)}
                      className={`inline-flex min-h-[38px] items-center gap-2 rounded-xl border px-3 text-xs font-semibold ${
                        qrThemeColor === c.hex
                          ? 'border-slate-900 bg-slate-100 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: c.hex }}
                      />
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              {qrError && (
                <p className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-semibold text-[#EA580C]">
                  {qrError}
                </p>
              )}

              <button
                type="submit"
                disabled={qrDownloading}
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
              >
                <Download className="h-4 w-4" />
                <span>
                  {qrDownloading
                    ? 'Génération du PDF A4...'
                    : 'Télécharger gratuitement mon affiche PDF A4'}
                </span>
              </button>
            </form>

            {/* Aperçu en direct de l'affiche */}
            <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-6">
              <div className="w-full max-w-[320px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div
                  className="px-4 py-4 text-center text-white"
                  style={{ backgroundColor: qrThemeColor }}
                >
                  <p className="truncate font-display text-base font-extrabold">
                    {qrBusinessName.trim() || 'Votre Entreprise'}
                  </p>
                  <p className="truncate text-xs opacity-90">
                    {qrCity.trim() || 'Votre secteur'}
                  </p>
                </div>

                <div className="p-5 text-center">
                  <p className="font-display text-base font-extrabold text-slate-900">
                    Votre avis compte énormément !
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Scannez avec votre téléphone (20 sec)
                  </p>

                  <div
                    className="mx-auto mt-4 flex h-44 w-44 items-center justify-center rounded-xl border-2 p-2"
                    style={{ borderColor: qrThemeColor }}
                  >
                    {qrPreviewDataUrl ? (
                      <img
                        src={qrPreviewDataUrl}
                        alt="Aperçu du QR Code d'avis"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <QrCode className="h-12 w-12 text-slate-300" />
                    )}
                  </div>

                  <div className="mt-3 flex items-center justify-center gap-1 text-amber-400">
                    <Star className="h-4 w-4 fill-amber-400" />
                    <Star className="h-4 w-4 fill-amber-400" />
                    <Star className="h-4 w-4 fill-amber-400" />
                    <Star className="h-4 w-4 fill-amber-400" />
                    <Star className="h-4 w-4 fill-amber-400" />
                  </div>

                  <p className="mt-4 text-[10px] text-slate-400">
                    Créé gratuitement avec Business Pro Local
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* OUTIL 3 : CALCULATEUR D'AVIS 5 ÉTOILES */}
        {activeTool === 'calculator' && (
          <section className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Calculez votre objectif de note Google
              </h2>
              <p className="text-sm text-slate-600">
                Découvrez exactement combien de nouveaux avis 5 étoiles sont nécessaires pour remonter votre moyenne.
              </p>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Votre note Google actuelle (sur 5)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="1"
                  max="5"
                  value={calcCurrentRating}
                  onChange={(e) => setCalcCurrentRating(e.target.value)}
                  className="font-mono-nums min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Votre nombre d’avis actuel
                </label>
                <input
                  type="number"
                  min="1"
                  value={calcCurrentCount}
                  onChange={(e) => setCalcCurrentCount(e.target.value)}
                  className="font-mono-nums min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Note visée (max 4,9)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="1.5"
                  max="4.9"
                  value={calcTargetRating}
                  onChange={(e) => setCalcTargetRating(e.target.value)}
                  className="font-mono-nums min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
              {calcResult.alreadyReached ? (
                <div className="rounded-xl border border-green-200 bg-green-50 p-5">
                  <p className="font-display text-xl font-extrabold text-[#16A34A]">
                    Objectif déjà atteint !
                  </p>
                  <p className="mt-2 text-sm text-slate-700">
                    Votre note actuelle est déjà supérieure ou égale à la note visée. Continuez à demander 2 avis par semaine pour garder votre avance.
                  </p>
                </div>
              ) : (
                <div>
                  <p className="text-xs font-semibold text-[#1D4ED8]">Résultat mathématique exact</p>
                  <div className="mt-3 flex flex-wrap items-baseline gap-3">
                    <span className="font-mono-nums font-display text-5xl font-extrabold text-slate-900">
                      {calcResult.neededReviews}
                    </span>
                    <span className="text-lg font-bold text-slate-700">
                      nouveaux avis 5 étoiles nécessaires
                    </span>
                  </div>

                  <p className="mt-3 text-sm text-slate-600">
                    Avec {calcResult.neededReviews} avis 5★ supplémentaires, votre fiche passera à une moyenne de{' '}
                    <strong className="font-mono-nums text-slate-900">
                      {calcResult.projectedRating.toFixed(2).replace('.', ',')} / 5
                    </strong>
                    .
                  </p>

                  <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
                      <p className="text-xs font-semibold text-slate-500">
                        Rythme normal (WhatsApp fin de chantier)
                      </p>
                      <p className="font-mono-nums mt-1 text-xl font-extrabold text-slate-900">
                        ~{calcResult.weeksAtSlowPace} semaines
                      </p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Sur la base de 2 avis reçus par semaine
                      </p>
                    </div>
                    <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4">
                      <p className="text-xs font-semibold text-[#1D4ED8]">
                        Rythme Autopilote (WhatsApp + CSV + Relances J+3)
                      </p>
                      <p className="font-mono-nums mt-1 text-xl font-extrabold text-[#1D4ED8]">
                        ~{calcResult.weeksAtFastPace} semaines
                      </p>
                      <p className="mt-0.5 text-xs text-slate-700">
                        En sollicitant aussi vos clients récents par import CSV
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-6 border-t border-slate-100 pt-5">
                <button
                  type="button"
                  onClick={() => onNavigateAuth('register')}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white hover:bg-blue-800"
                >
                  <span>Obtenir ces avis avec 14 jours d’essai gratuit</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </section>
        )}
      </main>

      <PublicFooter
        onNavigateLanding={onNavigateLanding}
        onNavigateFreeTools={() => setActiveTool('audit')}
        onNavigateLegal={onNavigateLegal}
        onNavigateAuth={(mode) => onNavigateAuth(mode)}
        onEnterDemo={onEnterDemo}
      />
    </div>
  );
};
