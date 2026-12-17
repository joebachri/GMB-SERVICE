import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Nfc,
  QrCode,
  RefreshCw,
  Smartphone,
  Star,
} from 'lucide-react';
import { downloadA4PosterPdf, generateQrDataUrl } from '../../lib/qrPosterPdf';
import { buildPublicReviewUrl } from '../../lib/urlSafety';
import type { BusinessProfile, QrNfcStats, Trade } from '../../types';

interface QrNfcPosterTabProps {
  profile: BusinessProfile;
  trade: Trade;
  slug: string;
  stats: QrNfcStats;
  onRefreshStats: () => Promise<void> | void;
  onOpenPublicPreview: (slug: string) => void;
}

const HEADLINE_PRESETS: Record<string, string[]> = {
  service_area: [
    'Votre avis aide un artisan local',
    'Satisfait de notre intervention ?',
    'Merci pour votre confiance ! Un avis en 20 s ?',
  ],
  storefront: [
    'Vous avez aimé votre passage ?',
    'Votre avis fait vivre notre commerce local',
    'Merci de votre visite ! Un avis en 20 s ?',
  ],
  hybrid: [
    'Votre avis aide un artisan local',
    'Vous avez aimé votre passage ?',
    'Merci pour votre confiance !',
  ],
};

const THEME_COLORS = [
  { id: 'blue', label: 'Bleu Confiance', hex: '#1D4ED8' },
  { id: 'slate', label: 'Noir Atelier', hex: '#0F172A' },
  { id: 'green', label: 'Vert Nature', hex: '#16A34A' },
  { id: 'orange', label: 'Orange Chaleureux', hex: '#EA580C' },
];

export const QrNfcPosterTab: React.FC<QrNfcPosterTabProps> = ({
  profile,
  trade,
  slug,
  stats,
  onRefreshStats,
  onOpenPublicPreview,
}) => {
  const presets = HEADLINE_PRESETS[trade.zoneType] ?? HEADLINE_PRESETS.hybrid;
  const [headline, setHeadline] = useState(presets[0]);
  const [subheadline, setSubheadline] = useState(
    'Scannez simplement ce QR code avec l’appareil photo de votre téléphone.'
  );
  const [themeHex, setThemeHex] = useState('#1D4ED8');
  const [qrPreviewUrl, setQrPreviewUrl] = useState<string>('');
  const [copiedNfc, setCopiedNfc] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const nfcUrl = useMemo(() => buildPublicReviewUrl(slug, 'nfc'), [slug]);
  const qrUrl = useMemo(() => buildPublicReviewUrl(slug, 'qr'), [slug]);

  useEffect(() => {
    setHeadline(presets[0]);
  }, [trade.id]);

  useEffect(() => {
    let active = true;
    generateQrDataUrl(qrUrl, '#0F172A').then((dataUrl) => {
      if (active) setQrPreviewUrl(dataUrl);
    });
    return () => {
      active = false;
    };
  }, [qrUrl]);

  const handleCopyNfcLink = async () => {
    try {
      await navigator.clipboard.writeText(nfcUrl);
      setCopiedNfc(true);
      setTimeout(() => setCopiedNfc(false), 2200);
    } catch {
      // Fallback silencieux
    }
  };

  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    try {
      await downloadA4PosterPdf({
        businessName: profile.nomEntreprise,
        tradeName: trade.name,
        city: profile.ville,
        headline: headline.trim() || presets[0],
        subheadline: subheadline.trim(),
        themeHex,
        reviewUrl: qrUrl,
        noteGoogle: profile.noteGoogle,
      });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await onRefreshStats();
    } finally {
      setIsRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Bloc Lien NFC + Compteur de scans + Guide 3 étapes */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                <Nfc className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Lien court & Carte NFC
                </h3>
                <p className="text-sm text-slate-600">
                  À copier sur une carte ou plaque sans contact
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleRefresh}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              title="Actualiser le compteur"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
          </div>

          {/* Lien court unique */}
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
            <p className="text-xs font-semibold text-slate-500">
              Votre lien unique prêt pour NFC
            </p>
            <p className="mt-1 break-all font-mono text-sm font-semibold text-slate-900">
              {nfcUrl}
            </p>
            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={handleCopyNfcLink}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-semibold text-white hover:bg-blue-800"
              >
                {copiedNfc ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedNfc ? 'Lien NFC copié !' : 'Copier le lien NFC'}
              </button>

              <button
                type="button"
                onClick={() => onOpenPublicPreview(slug)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
              >
                <ExternalLink className="h-4 w-4 text-[#1D4ED8]" />
                Tester la page client
              </button>
            </div>
          </div>

          {/* Compteur simple des scans QR / NFC */}
          <div className="grid grid-cols-3 gap-3 rounded-xl border border-slate-200 bg-white p-4 text-center">
            <div>
              <p className="font-mono-nums text-2xl font-extrabold text-slate-900">
                {stats.total}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-500">Scans au total</p>
            </div>
            <div className="border-x border-slate-100">
              <p className="font-mono-nums text-2xl font-extrabold text-[#1D4ED8]">
                {stats.qr}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-500">Via Affiche QR</p>
            </div>
            <div>
              <p className="font-mono-nums text-2xl font-extrabold text-[#16A34A]">
                {stats.nfc}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate-500">Via Carte NFC</p>
            </div>
          </div>

          {/* Guide visuel en 3 étapes NFC */}
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <Smartphone className="h-4 w-4 text-[#1D4ED8]" />
              <span>Comment enregistrer ce lien sur une carte ou plaque NFC</span>
            </div>
            <ol className="mt-3 space-y-2.5 text-sm text-slate-700">
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-xs font-bold text-white">
                  1
                </span>
                <span>
                  Touchez <strong>Copier le lien NFC</strong> juste au-dessus.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-xs font-bold text-white">
                  2
                </span>
                <span>
                  Ouvrez une application gratuite d’écriture NFC (ex. <strong>NFC Tools</strong> sur iPhone ou Android), puis choisissez <em>Écrire &gt; Ajouter un enregistrement &gt; URL</em>.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-xs font-bold text-white">
                  3
                </span>
                <span>
                  Collez votre lien et posez le haut de votre téléphone sur la carte ou plaque NFC : c’est prêt à vie !
                </span>
              </li>
            </ol>
          </div>
        </section>

        {/* Configurateur d'affiche A4 imprimable */}
        <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Configurateur d’Affiche A4 à imprimer
              </h3>
              <p className="text-sm text-slate-600">
                Pour comptoir, vitrine, porte d’atelier ou véhicule utilitaire
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                Phrases accrocheuses adaptées à votre métier
              </span>
              <div className="flex flex-wrap gap-2">
                {presets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setHeadline(preset)}
                    className={`min-h-[36px] rounded-lg border px-3 text-xs font-semibold transition-colors ${
                      headline === preset
                        ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="poster-headline"
                className="mb-1 block text-xs font-semibold text-slate-600"
              >
                Titre principal de l’affiche
              </label>
              <input
                id="poster-headline"
                type="text"
                value={headline}
                onChange={(e) => setHeadline(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm font-semibold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="poster-subheadline"
                className="mb-1 block text-xs font-semibold text-slate-600"
              >
                Consigne pour le client
              </label>
              <input
                id="poster-subheadline"
                type="text"
                value={subheadline}
                onChange={(e) => setSubheadline(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">
                Couleur de votre affiche
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {THEME_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setThemeHex(c.hex)}
                    className={`flex min-h-[40px] items-center gap-2 rounded-xl border px-2.5 text-xs font-semibold ${
                      themeHex === c.hex
                        ? 'border-slate-900 bg-slate-50 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded-full"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span className="truncate">{c.label.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Aperçu en direct de l'affiche A4 */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div
              className="px-5 py-4 text-center text-white"
              style={{ backgroundColor: themeHex }}
            >
              <p className="text-base font-extrabold">{profile.nomEntreprise}</p>
              <p className="text-xs opacity-90">
                {trade.name} · {profile.ville}
              </p>
            </div>
            <div className="flex flex-col items-center px-6 py-5 text-center">
              <p className="text-lg font-extrabold text-slate-900">
                {headline || presets[0]}
              </p>
              <p className="mt-1 max-w-xs text-xs text-slate-600">{subheadline}</p>

              <div
                className="mt-4 rounded-2xl border-2 bg-white p-3"
                style={{ borderColor: themeHex }}
              >
                {qrPreviewUrl ? (
                  <img
                    src={qrPreviewUrl}
                    alt="Aperçu du QR code vers la page d'avis"
                    className="h-36 w-36"
                  />
                ) : (
                  <div className="h-36 w-36 animate-pulse rounded-lg bg-slate-100" />
                )}
              </div>

              <div className="mt-3 flex items-center gap-1 text-amber-400">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="h-4 w-4 fill-amber-400" />
                ))}
              </div>
              <p className="mt-1 font-mono-nums text-xs font-semibold text-slate-600">
                {profile.noteGoogle.toFixed(1).replace('.', ',')} / 5 sur Google
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isDownloadingPdf}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-base font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
          >
            <Download className="h-5 w-5" />
            {isDownloadingPdf
              ? 'Préparation du PDF A4...'
              : 'Télécharger mon Affiche PDF (Prêt à imprimer)'}
          </button>
        </section>
      </div>
    </div>
  );
};
