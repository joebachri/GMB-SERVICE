import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  ShieldCheck,
  Star,
} from 'lucide-react';
import {
  fetchPublicMiniSiteApi,
  submitPublicQuoteLeadApi,
  trackPublicMiniSiteEventApi,
} from '../lib/api';
import { formatWhatsAppDigits } from '../lib/urlSafety';
import type { PublicMiniSiteData, RoiTrafficSource } from '../types';

interface PublicMiniSitePageProps {
  slug: string;
  trafficSource: RoiTrafficSource;
  previewMode?: boolean;
  onBackToApp?: () => void;
}

export const PublicMiniSitePage: React.FC<PublicMiniSitePageProps> = ({
  slug,
  trafficSource,
  previewMode = false,
  onBackToApp,
}) => {
  const [data, setData] = useState<PublicMiniSiteData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmittingQuote, setIsSubmittingQuote] = useState(false);
  const [quoteSent, setQuoteSent] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [openFaqId, setOpenFaqId] = useState<string | null>('faq-1');

  const viewTrackedRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setIsLoading(true);
      try {
        const fetched = await fetchPublicMiniSiteApi(slug, previewMode);
        if (!active) return;
        setData(fetched);
        setNotFound(false);
      } catch {
        if (!active) return;
        setNotFound(true);
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [slug, previewMode]);

  useEffect(() => {
    if (!data) return;
    const trackKey = `${slug}:${trafficSource}`;
    if (viewTrackedRef.current !== trackKey) {
      viewTrackedRef.current = trackKey;
      void trackPublicMiniSiteEventApi(slug, 'page_view', trafficSource);
    }
  }, [data, slug, trafficSource]);

  // Injection automatique des données structurées JSON-LD dans le document
  useEffect(() => {
    if (!data) return;
    const prevTitle = document.title;
    document.title = `${data.nomEntreprise} · ${data.tradeName} à ${data.ville}`;

    const scriptEl = document.createElement('script');
    scriptEl.type = 'application/ld+json';
    scriptEl.id = 'bpl-minisite-jsonld';
    scriptEl.text = JSON.stringify(data.jsonLd).replace(/</g, '\\u003c');
    document.head.appendChild(scriptEl);

    return () => {
      document.title = prevTitle;
      scriptEl.remove();
    };
  }, [data]);

  const handleQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (clientName.trim().length < 2 || clientPhone.trim().length < 6) {
      setQuoteError('Merci d’indiquer votre nom et votre numéro de téléphone.');
      return;
    }

    setQuoteError(null);
    setIsSubmittingQuote(true);
    try {
      await submitPublicQuoteLeadApi(slug, {
        clientName: clientName.trim(),
        clientPhone: clientPhone.trim(),
        description: description.trim(),
        trafficSource,
      });
      setQuoteSent(true);
      setClientName('');
      setClientPhone('');
      setDescription('');
    } catch (err) {
      setQuoteError(
        err instanceof Error
          ? err.message
          : 'Impossible d’envoyer votre demande pour le moment.'
      );
    } finally {
      setIsSubmittingQuote(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="flex items-center gap-3 text-slate-700">
          <Loader2 className="h-5 w-5 animate-spin text-[#1D4ED8]" />
          <span className="text-sm font-semibold">Chargement de la page professionnelle...</span>
        </div>
      </div>
    );
  }

  if (notFound || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center">
          <h1 className="text-xl font-bold text-slate-900">
            Mini-Site introuvable ou hors ligne
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Cette page professionnelle n’est pas encore publiée ou l’adresse a changé.
          </p>
          {onBackToApp && (
            <button
              type="button"
              onClick={onBackToApp}
              className="mt-5 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Revenir à mon espace
            </button>
          )}
        </div>
      </div>
    );
  }

  const { site } = data;
  const accentColor = site.primaryColor || '#1D4ED8';
  const cleanPhoneHref = data.telephone.replace(/\s+/g, '');
  const waDigits = formatWhatsAppDigits(data.whatsappNumber || data.telephone);
  const waHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
        `Bonjour ${data.nomEntreprise}, je vous contacte depuis votre page professionnelle pour un renseignement ou un devis.`
      )}`
    : undefined;

  const isDarkHero = site.themeStyle === 'atelier_moderne';
  const isLightHero = site.themeStyle === 'epure';

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Barre propriétaire discrète si aperçu depuis l'application */}
      {onBackToApp && (
        <div className="border-b border-slate-200 bg-white px-4 py-2.5">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBackToApp}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Retour à l’éditeur
            </button>
            <span className="text-xs font-semibold text-slate-500">
              {site.isPublished ? 'Site en ligne' : 'Aperçu privé (Site hors ligne)'}
            </span>
          </div>
        </div>
      )}

      {/* En-tête professionnel */}
      <header
        className={`border-b ${
          isLightHero
            ? 'border-slate-200 bg-white text-slate-900'
            : isDarkHero
              ? 'border-slate-800 bg-slate-900 text-white'
              : 'border-transparent text-white'
        }`}
        style={
          !isLightHero && !isDarkHero
            ? { backgroundColor: accentColor }
            : isLightHero
              ? { borderTopWidth: '6px', borderTopColor: accentColor }
              : undefined
        }
      >
        <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide">
            <span
              className={
                isLightHero
                  ? 'rounded-lg bg-blue-50 px-2.5 py-1 text-[#1D4ED8]'
                  : 'rounded-lg bg-white/15 px-2.5 py-1 text-white'
              }
              style={isLightHero ? { color: accentColor } : undefined}
            >
              {data.tradeName}
            </span>
            <span
              className={`inline-flex items-center gap-1 ${
                isLightHero ? 'text-slate-600' : 'text-white/90'
              }`}
            >
              <MapPin className="h-3.5 w-3.5" />
              {data.ville}
            </span>
          </div>

          <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight sm:text-4xl">
            {data.nomEntreprise}
          </h1>
          <p
            className={`mt-2 text-base font-medium sm:text-lg ${
              isLightHero ? 'text-slate-600' : 'text-white/90'
            }`}
          >
            {site.headline}
          </p>

          {/* Note Google */}
          <div className="mt-4 flex flex-wrap items-center gap-3 text-sm font-bold">
            <span
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 ${
                isLightHero
                  ? 'border border-slate-200 bg-[#F8FAFC] text-slate-900'
                  : 'bg-white/15 text-white'
              }`}
            >
              <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
              <span className="font-mono-nums">
                {data.noteGoogle.toFixed(1).replace('.', ',')} / 5
              </span>
              <span className="font-normal opacity-90">
                ({data.nombreAvis} avis Google)
              </span>
            </span>
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                isLightHero ? 'text-slate-600' : 'text-white/90'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              {site.serviceAreasText || data.ville}
            </span>
          </div>

          {/* Gros boutons d'action immédiats */}
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <a
              href={`tel:${cleanPhoneHref}`}
              onClick={() =>
                void trackPublicMiniSiteEventApi(slug, 'call_click', trafficSource)
              }
              className="flex min-h-[54px] items-center justify-center gap-2.5 rounded-xl bg-[#16A34A] px-5 text-base font-bold text-white shadow-sm transition-colors hover:bg-green-700"
            >
              <Phone className="h-5 w-5" />
              Appeler maintenant ({data.telephone})
            </a>

            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  void trackPublicMiniSiteEventApi(slug, 'whatsapp_click', trafficSource)
                }
                className="flex min-h-[54px] items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-5 text-base font-bold text-slate-900 shadow-sm transition-colors hover:bg-slate-50"
              >
                <MessageCircle className="h-5 w-5 text-[#16A34A]" />
                Écrire sur WhatsApp
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-7 sm:px-6 sm:py-10">
        {/* À propos */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">À propos de {data.nomEntreprise}</h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-700 sm:text-base">
            {site.aboutText}
          </p>
        </section>

        {/* Nos prestations */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <h2 className="text-lg font-bold text-slate-900">Nos prestations</h2>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {site.services.map((srv) => (
              <div
                key={srv.id}
                className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">{srv.title}</h3>
                  {srv.priceHint && (
                    <span
                      className="shrink-0 text-xs font-bold"
                      style={{ color: accentColor }}
                    >
                      {srv.priceHint}
                    </span>
                  )}
                </div>
                {srv.description && (
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 sm:text-sm">
                    {srv.description}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Nos réalisations en photos */}
        {site.gallery.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">Nos réalisations en photos</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
              {site.gallery.map((photo) => (
                <figure
                  key={photo.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-[#F8FAFC]"
                >
                  <img
                    src={photo.imageData}
                    alt={photo.caption || data.nomEntreprise}
                    className="h-44 w-full object-cover"
                  />
                  {photo.caption && (
                    <figcaption className="p-2.5 text-xs font-semibold text-slate-700">
                      {photo.caption}
                    </figcaption>
                  )}
                </figure>
              ))}
            </div>
          </section>
        )}

        {/* Avis de nos clients (4-5 étoiles réels) */}
        {data.reviews.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">Avis de nos clients</h2>
              <span className="font-mono-nums text-sm font-bold text-[#16A34A]">
                {data.noteGoogle.toFixed(1).replace('.', ',')}/5 sur Google
              </span>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
              {data.reviews.slice(0, 4).map((rev) => (
                <article
                  key={rev.id}
                  className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">{rev.authorName}</span>
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`h-3.5 w-3.5 ${
                            i < rev.rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-slate-700">
                    « {rev.comment} »
                  </p>
                  <p className="mt-2 text-xs text-slate-500">{rev.publishedAt}</p>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Questions fréquentes */}
        {site.faq.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">Questions fréquentes</h2>
            <div className="mt-3 divide-y divide-slate-100 border-t border-slate-100">
              {site.faq.map((item) => {
                const isOpen = openFaqId === item.id;
                return (
                  <div key={item.id} className="py-3.5">
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                      className="flex w-full items-center justify-between gap-3 text-left text-sm font-bold text-slate-900"
                    >
                      <span>{item.question}</span>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-slate-500" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                      )}
                    </button>
                    {isOpen && (
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">
                        {item.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Formulaire ultra-rapide : Demander un devis / rappel gratuit */}
        <section
          id="demande-devis"
          className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
        >
          <h2 className="text-xl font-bold text-slate-900">
            Demander un devis ou un rappel gratuit
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Laissez vos coordonnées : {data.nomEntreprise} vous rappelle rapidement sans engagement.
          </p>

          {quoteSent ? (
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-green-200 bg-green-50 p-4 text-sm font-semibold text-[#16A34A]">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
              <div>
                <p>Demande envoyée avec succès !</p>
                <p className="mt-1 text-xs font-medium text-slate-700">
                  Vous pouvez aussi appeler directement au {data.telephone} si c’est urgent.
                </p>
                <button
                  type="button"
                  onClick={() => setQuoteSent(false)}
                  className="mt-2 text-xs font-bold text-[#1D4ED8] hover:underline"
                >
                  Envoyer une autre demande
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleQuoteSubmit} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="quote-name"
                    className="mb-1 block text-xs font-semibold text-slate-600"
                  >
                    Votre prénom et nom *
                  </label>
                  <input
                    id="quote-name"
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Ex. Sophie Bernard"
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="quote-phone"
                    className="mb-1 block text-xs font-semibold text-slate-600"
                  >
                    Votre téléphone *
                  </label>
                  <input
                    id="quote-phone"
                    type="tel"
                    required
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="Ex. 06 12 34 56 78"
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="quote-desc"
                  className="mb-1 block text-xs font-semibold text-slate-600"
                >
                  Votre besoin en quelques mots
                </label>
                <textarea
                  id="quote-desc"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex. Précisez votre quartier, le type de prestation souhaitée ou vos disponibilités..."
                  className="w-full rounded-xl border border-slate-300 p-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>

              {quoteError && (
                <p className="rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs font-semibold text-[#EA580C]">
                  {quoteError}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmittingQuote}
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl px-6 text-base font-bold text-white transition-opacity hover:opacity-95 disabled:opacity-60 sm:w-auto"
                style={{ backgroundColor: accentColor }}
              >
                {isSubmittingQuote ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Envoi en cours...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Envoyer ma demande de rappel
                  </>
                )}
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
};
