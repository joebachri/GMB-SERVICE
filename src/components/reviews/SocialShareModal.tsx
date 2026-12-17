import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Share2, X } from 'lucide-react';
import {
  renderSocialReviewCanvas,
  type SocialVisualTheme,
} from '../../lib/socialReviewCanvas';
import type { BusinessProfile, BusinessReview, Trade } from '../../types';

interface SocialShareModalProps {
  review: BusinessReview;
  profile: BusinessProfile;
  trade: Trade;
  onClose: () => void;
}

export const SocialShareModal: React.FC<SocialShareModalProps> = ({
  review,
  profile,
  trade,
  onClose,
}) => {
  const [theme, setTheme] = useState<SocialVisualTheme>('blue');
  const [pngUrl, setPngUrl] = useState<string>('');
  const [copiedCaption, setCopiedCaption] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const url = renderSocialReviewCanvas(canvas, {
      quote: review.comment,
      authorName: review.authorName,
      rating: review.rating,
      businessName: profile.nomEntreprise,
      tradeName: trade.name,
      city: profile.ville,
      theme,
    });
    if (url) setPngUrl(url);
  }, [review, profile.nomEntreprise, profile.ville, trade.name, theme]);

  const suggestedCaption = useMemo(() => {
    return `Merci à ${review.authorName} pour son avis ${review.rating}★ ! « ${review.comment} » — Toute l’équipe ${profile.nomEntreprise} (${trade.name} à ${profile.ville}) reste à votre écoute.`;
  }, [review, profile.nomEntreprise, profile.ville, trade.name]);

  const handleDownload = () => {
    if (!pngUrl) return;
    const safeName = review.authorName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = `avis-${safeName || 'client'}-${profile.slug || 'reseaux'}.png`;
    a.click();
  };

  const handleCopyCaption = async () => {
    try {
      await navigator.clipboard.writeText(suggestedCaption);
      setCopiedCaption(true);
      setTimeout(() => setCopiedCaption(false), 2200);
    } catch {
      // Ignorer si presse-papier indisponible
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="social-share-modal-title"
    >
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
              <Share2 className="h-5 w-5" />
            </div>
            <div>
              <h3
                id="social-share-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                Image prête pour Facebook & Instagram
              </h3>
              <p className="text-xs text-slate-500">
                Format carré 1080×1080 px généré instantanément sans quitter l’application
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer la fenêtre"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-12">
          {/* Aperçu carré */}
          <div className="sm:col-span-7">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#F8FAFC]">
              <canvas
                ref={canvasRef}
                className="block aspect-square w-full object-contain"
              />
            </div>
          </div>

          {/* Options & Actions */}
          <div className="flex flex-col justify-between gap-4 sm:col-span-5">
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-xs font-semibold text-slate-600">
                  Style du visuel :
                </p>
                <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setTheme('blue')}
                    className={`min-h-[40px] rounded-lg px-3 text-xs font-bold transition-colors ${
                      theme === 'blue'
                        ? 'bg-white text-[#1D4ED8] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Bleu Pro
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    className={`min-h-[40px] rounded-lg px-3 text-xs font-bold transition-colors ${
                      theme === 'light'
                        ? 'bg-white text-[#1D4ED8] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Clair épuré
                  </button>
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-600">
                    Texte prêt à accompagner votre post :
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs leading-relaxed text-slate-700">
                  {suggestedCaption}
                </div>
                <button
                  type="button"
                  onClick={handleCopyCaption}
                  className="mt-2 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {copiedCaption ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                      Texte copié !
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copier le texte du post
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={handleDownload}
                disabled={!pngUrl}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-50"
              >
                <Download className="h-4 w-4" />
                Télécharger l’image (PNG)
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex min-h-[42px] w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
