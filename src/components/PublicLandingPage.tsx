import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Camera,
  Check,
  ChevronDown,
  Compass,
  Globe,
  MessageCircle,
  QrCode,
  ShieldCheck,
  Star,
  Wrench,
} from 'lucide-react';
import {
  CURRENCY_SETTINGS,
  DEFAULT_CURRENCY,
  formatPlanPrice,
  PRICING_PLANS,
} from '../data/pricing';
import { TRADE_CATEGORIES, TRADES } from '../data/trades';
import type { BillingCurrency, BillingCycle } from '../types';
import heroArtisanImg from '../assets/images/hero_artisan_atelier_1797545011806.jpg';
import featureNfcImg from '../assets/images/feature_nfc_client_1797545014089.jpg';
import { PublicFooter } from './PublicFooter';
import { PublicHeader } from './PublicHeader';

interface PublicLandingPageProps {
  isAuthenticatedOrDemo: boolean;
  onNavigateLanding: (sectionId?: string) => void;
  onNavigateFreeTools: (initialTool?: 'audit' | 'qr' | 'calculator') => void;
  onNavigateLegal: (page: 'mentions-legales' | 'confidentialite' | 'cgu') => void;
  onNavigateAuth: (mode: 'login' | 'register', preselectedPlan?: 'essentiel' | 'autopilote') => void;
  onEnterDemo: () => void;
  onReturnToApp?: () => void;
}

const FAQ_ITEMS = [
  {
    q: 'Est-ce compliqué à utiliser si je passe mes journées sur les chantiers ?',
    a: 'Non. La configuration prend 90 secondes depuis votre téléphone. Ensuite, pour demander un avis, vous tapez simplement le prénom et le numéro du client et vous appuyez sur Envoyer sur WhatsApp. Aucun réglage technique n’est nécessaire.',
  },
  {
    q: 'Dois-je déjà avoir un site internet pour utiliser Business Pro Local ?',
    a: 'Non. Votre Mini-Site Vitrine professionnel est créé automatiquement en 1 clic à partir de votre métier, de votre ville et de vos meilleurs avis Google. Il dispose d’un lien direct, d’un formulaire de devis et des boutons Appeler / WhatsApp.',
  },
  {
    q: 'Comment fonctionnent l’affiche QR Code et les plaques NFC sans contact ?',
    a: 'Votre espace génère une affiche A4 prête à imprimer et un lien dédié. Vos clients n’ont qu’à scanner le carré avec leur appareil photo ou approcher leur téléphone d’une carte/plaque NFC pour arriver directement sur votre page d’avis Google en 20 secondes.',
  },
  {
    q: 'Que se passe-t-il si un client déjà sollicité revient ou si un concurrent met un faux avis ?',
    a: 'La protection anti-répétition bloque automatiquement tout nouvel envoi vers un client déjà contacté récemment (délai réglable, 45 jours par défaut). En cas de baisse suspecte ou d’avis abusif, le module Anti-Sabotage vous aide à préparer le signalement Google en 1 clic.',
  },
  {
    q: 'Combien de temps faut-il pour voir des résultats sur Google Maps ?',
    a: 'La plupart des artisans observent une hausse nette de leurs avis dès les 2 premières semaines grâce aux envois WhatsApp avec photo personnalisée et aux relances douces J+3 / J+7. La progression sur votre carte par quartier se suit ensuite scan après scan.',
  },
  {
    q: 'Puis-je annuler ou changer de formule à tout moment ?',
    a: 'Oui, sans engagement ni frais cachés. Vous démarrez avec 14 jours d’essai gratuit, et vous pouvez passer d’Essentiel à Autopilote ou annuler en 1 clic depuis votre onglet Mon Compte.',
  },
];

const HERO_IMG_SRC = heroArtisanImg;
const NFC_IMG_SRC = featureNfcImg;

export const PublicLandingPage: React.FC<PublicLandingPageProps> = ({
  isAuthenticatedOrDemo,
  onNavigateLanding,
  onNavigateFreeTools,
  onNavigateLegal,
  onNavigateAuth,
  onEnterDemo,
  onReturnToApp,
}) => {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('yearly');
  const [currency, setCurrency] = useState<BillingCurrency>(DEFAULT_CURRENCY);
  const [selectedTradeCat, setSelectedTradeCat] = useState<string>('all');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [nfcImgFailed, setNfcImgFailed] = useState(false);

  const displayedTrades = useMemo(() => {
    if (selectedTradeCat === 'all') {
      return TRADES.slice(0, 24);
    }
    return TRADES.filter((t) => t.category === selectedTradeCat);
  }, [selectedTradeCat]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <PublicHeader
        currentPath="/"
        isAuthenticatedOrDemo={isAuthenticatedOrDemo}
        onNavigateLanding={onNavigateLanding}
        onNavigateFreeTools={() => onNavigateFreeTools('audit')}
        onNavigateAuth={(mode) => onNavigateAuth(mode)}
        onEnterDemo={onEnterDemo}
        onReturnToApp={onReturnToApp}
      />

      {/* Section Hero */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-xs font-semibold text-[#1D4ED8] sm:text-sm">
                Artisans du bâtiment · Commerçants · Professionnels locaux
              </p>
              <h1
                className="mt-3 font-display font-extrabold tracking-tight text-slate-900"
                style={{
                  fontSize: 'clamp(2rem, 3.8vw, 3.25rem)',
                  lineHeight: 1.1,
                  textWrap: 'balance',
                }}
              >
                Plus d’avis 5 étoiles, n° 1 sur Google Maps et des demandes de devis en direct, sans jargon technique
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Envoyez vos demandes d’avis sur WhatsApp en 10 secondes, suivez vos positions quartier par quartier, publiez vos photos de chantier et recevez des appels directement depuis votre Mini-Site Vitrine.
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <button
                  type="button"
                  onClick={() => onNavigateAuth('register')}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-6 text-base font-bold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
                >
                  <span>Démarrer l’essai 14 jours</span>
                  <ArrowRight className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateFreeTools('audit')}
                  className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 text-sm font-bold text-slate-900 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  <span>Tester ma fiche gratuitement</span>
                </button>
              </div>

              <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-500">
                <span>14 jours d’essai sans engagement</span>
                <span aria-hidden="true">·</span>
                <span>Prise en main 90 secondes</span>
                <span aria-hidden="true">·</span>
                <span>{TRADES.length} métiers pré-configurés</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[280px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMG_SRC}
                    alt="Artisan menuisier dans son atelier consultant un avis client sur son téléphone"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover lg:min-h-[420px]"
                  />
                ) : (
                  <div className="flex h-full min-h-[320px] flex-col items-center justify-center bg-gradient-to-br from-slate-800 to-slate-900 p-8 text-center text-white">
                    <Wrench className="h-10 w-10 text-blue-300" />
                    <p className="mt-3 font-display text-lg font-bold">
                      Conçu pour le terrain et les chantiers
                    </p>
                  </div>
                )}

                <div className="bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent absolute inset-x-0 bottom-0 p-5 text-white">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-blue-200">
                        Exemple réel · Menuiserie & Agencement Atlas
                      </p>
                      <p className="mt-0.5 font-display text-base font-bold">
                        4,8 / 5 sur Google · 47 avis vérifiés · 18 demandes de devis / mois
                      </p>
                    </div>
                    <div className="flex items-center gap-1 text-amber-400">
                      <Star className="h-4 w-4 fill-amber-400" />
                      <Star className="h-4 w-4 fill-amber-400" />
                      <Star className="h-4 w-4 fill-amber-400" />
                      <Star className="h-4 w-4 fill-amber-400" />
                      <Star className="h-4 w-4 fill-amber-400" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section Comment ça marche en 3 étapes + Piliers */}
      <section id="fonctionnalites" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-[#1D4ED8]">Comment ça marche</p>
          <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            3 étapes simples pour remplir votre carnet de commandes local
          </h2>
          <p className="mt-3 text-base text-slate-600">
            Pas de tableau incompréhensible : vous exécutez une action rapide par semaine, nous guidons le reste.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <p className="font-mono-nums text-sm font-bold text-[#1D4ED8]">01. Fin de chantier</p>
            <h3 className="mt-2 font-display text-lg font-bold text-slate-900">
              Collectez des avis sur WhatsApp, QR ou NFC
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Générez une carte image personnalisée avec la photo de votre équipe et le prénom du client, ou faites scanner votre affiche QR Code / plaque NFC sur place.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <p className="font-mono-nums text-sm font-bold text-[#1D4ED8]">02. Visibilité & sécurité</p>
            <h3 className="mt-2 font-display text-lg font-bold text-slate-900">
              Visualisez votre secteur et sécurisez votre fiche
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Voyez votre classement rue par rue sur la carte locale, publiez vos photos notées /10 via WhatsApp et évitez toute suspension de fiche Google.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <p className="font-mono-nums text-sm font-bold text-[#1D4ED8]">03. Appels & Devis</p>
            <h3 className="mt-2 font-display text-lg font-bold text-slate-900">
              Convertissez chaque visite en demande de devis
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Activez votre Mini-Site Vitrine en 1 clic, mesurez chaque appel et rendez votre entreprise recommandable par ChatGPT, Gemini et Perplexity.
            </p>
          </div>
        </div>

        {/* Présentation visuelle des piliers */}
        <div className="mt-12 grid grid-cols-1 items-stretch gap-8 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="h-full min-h-[240px] overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              {!nfcImgFailed ? (
                <img
                  src={NFC_IMG_SRC}
                  alt="Artisan présentant une carte d'avis sans contact à une cliente satisfaite"
                  referrerPolicy="no-referrer"
                  onError={() => setNfcImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full min-h-[240px] items-center justify-center bg-slate-100 p-6 text-slate-500">
                  <QrCode className="h-12 w-12" />
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                <MessageCircle className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Demandes WhatsApp & Relances J+3 / J+7
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Avec photo personnalisée, import CSV et stop automatique dès que l’avis est laissé.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                <Compass className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Carte de visibilité par quartier
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Repérez les zones où vos concurrents vous devancent sur 2, 5 ou 10 km autour de vous.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                <Camera className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Assistant Photos & Publications Google
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Envoyez une photo de réalisation : l’IA la note sur 10 et rédige l’actualité Google prête à publier.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                <Globe className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Mini-Site 1-clic & Visibilité IA
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Page vitrine avec formulaire de devis, suivi des appels et indexation pour ChatGPT, Gemini et Perplexity.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Protection Anti-Suspension & Anti-Sabotage
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Vérification continue des règles Google et assistant de contestation contre les faux avis.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                <Bot className="h-5 w-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  Réponses IA aux avis en 1 clic
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Répondez chaleureusement à chaque avis positif ou délicat en gardant un ton humain et professionnel.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bandeau Adapté à +85 métiers */}
      <section className="border-y border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <p className="text-xs font-semibold text-[#1D4ED8]">
                Adapté à +{TRADES.length > 85 ? 85 : TRADES.length} métiers ({TRADES.length} métiers intégrés)
              </p>
              <h2 className="mt-1 font-display text-2xl font-extrabold text-slate-900">
                Missions, mots-clés et Mini-Site adaptés à votre activité
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filtrer par famille de métiers"
                value={selectedTradeCat}
                onChange={(e) => setSelectedTradeCat(e.target.value)}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
              >
                <option value="all">Aperçu de tous les métiers ({TRADES.length})</option>
                {TRADE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {displayedTrades.map((trade) => (
              <div
                key={trade.id}
                className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-2.5 text-xs font-semibold text-slate-800"
              >
                <p className="truncate">{trade.name}</p>
              </div>
            ))}
          </div>
          {selectedTradeCat === 'all' && TRADES.length > displayedTrades.length && (
            <p className="mt-4 text-xs text-slate-500">
              Et {TRADES.length - displayedTrades.length} autres métiers spécialisés disponibles dès l’inscription (plus ajout de métier personnalisé).
            </p>
          )}
        </div>
      </section>

      {/* Bandeau Aimant à prospects : 3 Outils Gratuits */}
      <section className="mx-auto max-w-6xl px-4 pt-14 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 rounded-2xl border border-blue-200 bg-blue-50/70 p-6 sm:flex-row sm:items-center sm:p-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-[#1D4ED8]">
              100 % gratuits et sans création de compte
            </p>
            <h2 className="mt-1 font-display text-xl font-extrabold text-slate-900 sm:text-2xl">
              Testez nos 3 outils gratuits avant même de vous inscrire
            </h2>
            <p className="mt-2 text-sm text-slate-700">
              Auditez la santé de votre fiche Google, générez votre affiche QR Code A4 prête à imprimer et calculez le nombre exact d’avis 5 étoiles pour atteindre votre objectif.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateFreeTools('audit')}
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
          >
            <span>Accéder aux 3 outils gratuits</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Section Tarifs */}
      <section id="tarifs" className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="text-xs font-semibold text-[#1D4ED8]">Tarifs transparents</p>
            <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              2 formules claires, sans engagement ni frais cachés
            </h2>
            <p className="mt-2 text-sm text-slate-600 sm:text-base">
              Chaque formule inclut 14 jours d’essai gratuit pour tester avec votre propre établissement.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Bascule Mensuel / Annuel -20% */}
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  billingCycle === 'monthly'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mensuel
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  billingCycle === 'yearly'
                    ? 'bg-[#1D4ED8] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Annuel (-20 %)
              </button>
            </div>

            {/* Sélecteur devise EUR / MAD / USD */}
            <select
              aria-label="Devise d’affichage"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as BillingCurrency)}
              className="min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 focus:border-[#1D4ED8] focus:outline-none"
            >
              {Object.values(CURRENCY_SETTINGS).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {PRICING_PLANS.map((plan) => {
            const price = formatPlanPrice(plan.id, billingCycle, currency);
            const isRecommended = Boolean(plan.recommended);

            return (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-6 sm:p-8 ${
                  isRecommended
                    ? 'border-[#1D4ED8] ring-1 ring-[#1D4ED8]/20'
                    : 'border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-display text-xl font-extrabold text-slate-900">
                      Formule {plan.name}
                    </h3>
                    {isRecommended && (
                      <span className="text-xs font-bold text-[#1D4ED8]">
                        Recommandé
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-slate-600">{plan.tagline}</p>

                  <div className="mt-6 flex items-baseline gap-2 border-b border-slate-100 pb-6">
                    <span className="font-mono-nums font-display text-4xl font-extrabold text-slate-900">
                      {price.formatted}
                    </span>
                    <span className="text-sm font-medium text-slate-500">
                      / mois {billingCycle === 'yearly' ? '· facturé à l’année (-20 %)' : ''}
                    </span>
                  </div>

                  <ul className="mt-6 space-y-3">
                    {plan.features.map((feat) => (
                      <li key={feat} className="flex items-start gap-2.5 text-sm text-slate-700">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-8">
                  <button
                    type="button"
                    onClick={() => onNavigateAuth('register', plan.id)}
                    className={`flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold transition-colors ${
                      isRecommended
                        ? 'bg-[#1D4ED8] text-white hover:bg-blue-800'
                        : 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <span>
                      {isRecommended
                        ? 'Démarrer l’essai 14 jours (Autopilote)'
                        : 'Démarrer l’essai 14 jours (Essentiel)'}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section FAQ */}
      <section className="border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="text-xs font-semibold text-[#1D4ED8]">Questions fréquentes</p>
            <h2 className="mt-2 font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Les réponses claires avant de vous lancer
            </h2>
          </div>

          <div className="mt-8 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="flex min-h-[56px] w-full items-center justify-between gap-4 px-5 py-4 text-left"
                  >
                    <span className="text-sm font-bold text-slate-900 sm:text-base">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`h-5 w-5 shrink-0 text-slate-500 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 text-sm leading-relaxed text-slate-600">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <PublicFooter
        onNavigateLanding={onNavigateLanding}
        onNavigateFreeTools={() => onNavigateFreeTools('audit')}
        onNavigateLegal={onNavigateLegal}
        onNavigateAuth={(mode) => onNavigateAuth(mode)}
        onEnterDemo={onEnterDemo}
      />
    </div>
  );
};
