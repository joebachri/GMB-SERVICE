import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Flag,
  Image as ImageIcon,
  Sparkles,
  Star,
} from 'lucide-react';
import {
  generateAiReviewReplyApi,
  publishReviewReplyApi,
} from '../../lib/api';
import type { BusinessProfile, BusinessReview, Trade } from '../../types';
import { SocialShareModal } from './SocialShareModal';

interface AiRepliesTabProps {
  profile: BusinessProfile;
  trade: Trade;
  reviews: BusinessReview[];
  onReviewsUpdated: (reviews: BusinessReview[]) => void;
}

export const AiRepliesTab: React.FC<AiRepliesTabProps> = ({
  profile,
  trade,
  reviews,
  onReviewsUpdated,
}) => {
  const [draftById, setDraftById] = useState<Record<string, string>>({});
  const [openEditorId, setOpenEditorId] = useState<string | null>(null);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [socialModalReview, setSocialModalReview] = useState<BusinessReview | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGenerateAi = async (review: BusinessReview) => {
    setErrorMsg(null);
    setGeneratingId(review.id);
    setOpenEditorId(review.id);
    try {
      const res = await generateAiReviewReplyApi(review.id);
      setDraftById((prev) => ({ ...prev, [review.id]: res.reply }));
      if (res.review) {
        onReviewsUpdated(
          reviews.map((r) => (r.id === review.id ? res.review! : r))
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de rédiger la réponse automatiquement pour le moment.'
      );
    } finally {
      setGeneratingId(null);
    }
  };

  const handleSaveAndCopy = async (review: BusinessReview) => {
    const text = (
      draftById[review.id] ??
      review.aiReplyDraft ??
      review.finalReply ??
      ''
    ).trim();
    if (!text) return;

    setSavingId(review.id);
    setErrorMsg(null);
    try {
      const res = await publishReviewReplyApi(review.id, {
        finalReply: text,
        status: 'replied',
      });
      onReviewsUpdated(res.reviews);
      setOpenEditorId(null);
      try {
        await navigator.clipboard.writeText(text);
        setCopiedId(review.id);
        setTimeout(() => setCopiedId(null), 2400);
      } catch {
        // Presse-papier indisponible
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.'
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleDeletedAlert = async (review: BusinessReview) => {
    const nextStatus =
      review.status === 'deleted_by_google'
        ? review.finalReply
          ? 'replied'
          : 'pending'
        : 'deleted_by_google';
    try {
      const res = await publishReviewReplyApi(review.id, { status: nextStatus });
      onReviewsUpdated(res.reviews);
    } catch {
      // Ignorer
    }
  };

  const pendingCount = reviews.filter((r) => r.status === 'pending').length;
  const deletedCount = reviews.filter((r) => r.status === 'deleted_by_google').length;

  return (
    <div className="space-y-5">
      {/* Résumé rapide */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5">
        <div>
          <h3 className="text-lg font-bold text-slate-900">
            Avis reçus & Réponses IA
          </h3>
          <p className="mt-0.5 text-sm text-slate-600">
            Adaptées à votre métier ({trade.name}) et au prénom de chaque client pour {profile.nomEntreprise}.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-sm font-bold">
          <span className="text-[#EA580C]">
            {pendingCount} à répondre
          </span>
          {deletedCount > 0 && (
            <span className="text-red-600">
              {deletedCount} alerte{deletedCount > 1 ? 's' : ''} avis disparu
            </span>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-medium text-[#EA580C]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Liste des avis */}
      <section className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
        {reviews.map((review) => {
          const isEditing = openEditorId === review.id;
          const isDeleted = review.status === 'deleted_by_google';
          const isReplied = review.status === 'replied';
          const currentDraft =
            draftById[review.id] ?? review.aiReplyDraft ?? review.finalReply ?? '';

          return (
            <div key={review.id} className="p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm">
                  <span className="font-bold text-slate-900">{review.authorName}</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="text-slate-500">{review.publishedAt}</span>
                </div>

                <div className="flex items-center gap-3">
                  <div
                    className="flex items-center gap-0.5"
                    aria-label={`${review.rating} étoiles sur 5`}
                  >
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <Star
                        key={idx}
                        className={`h-4 w-4 ${
                          idx < review.rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                  <span
                    className={`text-xs font-bold ${
                      isDeleted
                        ? 'text-red-600'
                        : isReplied
                          ? 'text-[#16A34A]'
                          : 'text-[#EA580C]'
                    }`}
                  >
                    {isDeleted
                      ? 'Disparu / Supprimé par Google'
                      : isReplied
                        ? 'Répondu'
                        : 'À répondre'}
                  </span>
                </div>
              </div>

              <p className="mt-2.5 text-sm leading-relaxed text-slate-700">
                {review.comment}
              </p>

              {/* Alerte si signalé disparu */}
              {isDeleted && (
                <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Avis signalé comme disparu ou filtré par Google. Gardez votre rythme régulier de nouveaux avis et invitez vos clients satisfaits à laisser leur message depuis leur téléphone personnel.
                  </span>
                </div>
              )}

              {/* Réponse enregistrée */}
              {isReplied && review.finalReply && !isEditing && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#16A34A]">
                      Votre réponse enregistrée :
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(review.finalReply || '').catch(() => {});
                        setCopiedId(review.id);
                        setTimeout(() => setCopiedId(null), 2000);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline"
                    >
                      {copiedId === review.id ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === review.id ? 'Copiée' : 'Copier'}
                    </button>
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{review.finalReply}</p>
                </div>
              )}

              {/* Éditeur IA */}
              {isEditing && (
                <div className="mt-4 space-y-3 rounded-xl border border-blue-200 bg-[#F8FAFC] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#1D4ED8]">
                      Réponse personnalisée modifiable :
                    </span>
                    <button
                      type="button"
                      onClick={() => handleGenerateAi(review)}
                      disabled={generatingId === review.id}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D4ED8] hover:underline disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {generatingId === review.id ? 'Rédaction...' : 'Regénérer avec l’IA'}
                    </button>
                  </div>

                  <textarea
                    rows={3}
                    value={currentDraft}
                    onChange={(e) =>
                      setDraftById((prev) => ({
                        ...prev,
                        [review.id]: e.target.value,
                      }))
                    }
                    placeholder="Cliquez sur Rédiger avec l’IA ou écrivez votre réponse..."
                    className="w-full rounded-xl border border-slate-300 bg-white p-3 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />

                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleSaveAndCopy(review)}
                      disabled={savingId === review.id || !currentDraft.trim()}
                      className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#16A34A] px-4 text-xs font-bold text-white hover:bg-green-700 disabled:opacity-50"
                    >
                      <Check className="h-4 w-4" />
                      {savingId === review.id
                        ? 'Enregistrement...'
                        : 'Enregistrer / Copier la réponse'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenEditorId(null)}
                      className="inline-flex min-h-[42px] items-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      Fermer
                    </button>
                  </div>
                </div>
              )}

              {/* Boutons d'action sous l'avis */}
              <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                {!isReplied && !isEditing && (
                  <button
                    type="button"
                    onClick={() => handleGenerateAi(review)}
                    disabled={generatingId === review.id}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-xs font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
                  >
                    <Sparkles className="h-4 w-4" />
                    {generatingId === review.id
                      ? 'Rédaction avec l’IA...'
                      : 'Rédiger avec l’IA'}
                  </button>
                )}

                {isReplied && !isEditing && (
                  <button
                    type="button"
                    onClick={() => setOpenEditorId(review.id)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Modifier ma réponse
                  </button>
                )}

                {review.rating >= 4 && !isDeleted && (
                  <button
                    type="button"
                    onClick={() => setSocialModalReview(review)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 text-xs font-bold text-[#1D4ED8] transition-colors hover:bg-blue-100"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    Créer une image pour Facebook / Instagram
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleToggleDeletedAlert(review)}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors ${
                    isDeleted
                      ? 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      : 'text-slate-500 hover:bg-red-50 hover:text-red-600'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {isDeleted
                    ? 'Retirer l’alerte disparition'
                    : 'Signaler disparu / supprimé par Google'}
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {socialModalReview && (
        <SocialShareModal
          review={socialModalReview}
          profile={profile}
          trade={trade}
          onClose={() => setSocialModalReview(null)}
        />
      )}
    </div>
  );
};
