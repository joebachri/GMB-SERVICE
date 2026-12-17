import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ExternalLink, MessageCircle, ShieldCheck, Star } from 'lucide-react';
import { fetchPublicReviewPageApi, recordPublicReviewEventApi } from '../lib/api';
import { formatWhatsAppDigits, sanitizeExternalHttpUrl } from '../lib/urlSafety';
import type { PublicReviewPageData, QrNfcSource } from '../types';

interface PublicReviewPageProps {
  slug: string;
  source: QrNfcSource;
  fallbackLocalBusiness?: PublicReviewPageData | null;
  onBackToApp?: () => void;
}

export const PublicReviewPage: React.FC<PublicReviewPageProps> = ({
  slug,
  source,
  fallbackLocalBusiness,
  onBackToApp,
}) => {
  const [pageData, setPageData] = useState<PublicReviewPageData | null>(
    fallbackLocalBusiness ?? null
  );
  const [isLoading, setIsLoading] = useState(!fallbackLocalBusiness);
  const [notFound, setNotFound] = useState(false);
  const trackedRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const fetched = await fetchPublicReviewPageApi(slug);
        if (!active) return;
        setPageData(fetched);
        setNotFound(false);
      } catch {
        if (!active) return;
        if (!fallbackLocalBusiness) {
          setNotFound(true);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    const trackKey = `${slug}:${source}`;
    if (trackedRef.current !== trackKey) {
      trackedRef.current = trackKey;
      void recordPublicReviewEventApi(slug, source);
    }

    return () => {
      active = false;
    };
  }, [slug, source, fallbackLocalBusiness]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1D4ED8] font-display text-xl font-extrabold text-white">
            B
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-600">
            Chargement de la page d’avis...
          </p>
        </div>
      </div>
    );
  }

  if (notFound || !pageData) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] p-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center">
          <h1 className="text-xl font-bold text-slate-900">
            Entreprise introuvable
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Ce lien d’avis n’est pas encore actif ou a été modifié.
          </p>
          {onBackToApp && (
            <button
              type="button"
              onClick={onBackToApp}
              className="mt-5 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-semibold text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Retour à l’application
            </button>
          )}
        </div>
      </div>
    );
  }

  const safeGoogleUrl = sanitizeExternalHttpUrl(pageData.googleReviewUrl);
  const googleFallbackUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${pageData.nomEntreprise} ${pageData.ville}`
  )}`;
  const targetGoogleHref = safeGoogleUrl || googleFallbackUrl;

  const waDigits = formatWhatsAppDigits(pageData.whatsappNumber || pageData.telephone);
  const waSupportHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
        `Bonjour ${pageData.nomEntreprise}, je souhaite vous contacter suite à mon intervention.`
      )}`
    : pageData.telephone
      ? `tel:${pageData.telephone.replace(/\s+/g, '')}`
      : undefined;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAFC] px-4 py-8">
      <div className="w-full max-w-md space-y-5">
        {onBackToApp && (
          <button
            type="button"
            onClick={onBackToApp}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Retour à mon espace pro
          </button>
        )}

        <main className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
          {/* Photo d'équipe / atelier ou bandeau pro */}
          {pageData.teamPhotoData ? (
            <div className="relative h-48 w-full bg-slate-100">
              <img
                src={pageData.teamPhotoData}
                alt={pageData.nomEntreprise}
                className="h-full w-full object-cover"
              />
            </div>
          ) : (
            <div className="bg-[#1D4ED8] px-6 py-6 text-center text-white">
              <p className="text-xs font-semibold uppercase tracking-wider text-blue-100">
                {pageData.tradeName}
              </p>
              <h1 className="mt-1 font-display text-2xl font-extrabold">
                {pageData.nomEntreprise}
              </h1>
              <p className="mt-1 text-sm text-blue-100">{pageData.ville}</p>
            </div>
          )}

          <div className="space-y-5 p-6 text-center sm:p-7">
            {pageData.teamPhotoData && (
              <div>
                <p className="text-xs font-semibold text-[#1D4ED8]">
                  {pageData.tradeName} · {pageData.ville}
                </p>
                <h1 className="mt-1 font-display text-2xl font-extrabold text-slate-900">
                  {pageData.nomEntreprise}
                </h1>
              </div>
            )}

            <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-2 text-sm">
              <div className="flex items-center gap-0.5 text-amber-400">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-amber-400" />
                ))}
              </div>
              <span className="font-mono-nums font-bold text-slate-900">
                {pageData.noteGoogle.toFixed(1).replace('.', ',')} / 5
              </span>
              <span className="text-slate-500">
                ({pageData.nombreAvis} avis)
              </span>
            </div>

            <div className="space-y-2">
              <h2 className="text-lg font-bold text-slate-900">
                Merci pour votre confiance !
              </h2>
              <p className="text-sm leading-relaxed text-slate-600">
                Votre avis prend moins de 20 secondes et aide énormément un professionnel local à se faire connaître.
              </p>
            </div>

            {/* Gros bouton toujours accessible vers Google (zéro filtrage) */}
            <a
              href={targetGoogleHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#1D4ED8] px-5 text-base font-bold text-white shadow-sm transition-colors hover:bg-blue-800 active:scale-[0.99]"
            >
              <Star className="h-5 w-5 fill-amber-300 text-amber-300" />
              <span>Laisser un avis sur Google</span>
              <ExternalLink className="h-4 w-4 opacity-80" />
            </a>

            {!safeGoogleUrl && (
              <p className="text-xs text-slate-400">
                Lien direct Google Maps en aperçu (à personnaliser dans Mon Compte).
              </p>
            )}

            <div className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" />
              <span>Redirection directe vers votre compte Google</span>
            </div>
          </div>
        </main>

        {/* Lien discret en bas pour contacter l'artisan en direct sur WhatsApp en cas de souci */}
        {waSupportHref && (
          <div className="text-center">
            <a
              href={waSupportHref}
              target={waDigits ? '_blank' : undefined}
              rel={waDigits ? 'noopener noreferrer' : undefined}
              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 text-xs font-medium text-slate-500 underline underline-offset-2 hover:text-slate-800"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Un problème ? Contactez-nous sur WhatsApp
            </a>
          </div>
        )}
      </div>
    </div>
  );
};
