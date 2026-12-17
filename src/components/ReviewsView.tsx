import React, { useState } from 'react';
import {
  Check,
  MessageSquareReply,
  QrCode,
  Send,
  Sparkles,
  Star,
} from 'lucide-react';
import { BusinessProfile } from '../types';
import { ReviewModalType } from './ReviewActionModals';

interface ReviewsViewProps {
  profile: BusinessProfile;
  onOpenReviewModal: (modal: ReviewModalType) => void;
}

export const ReviewsView: React.FC<ReviewsViewProps> = ({
  profile,
  onOpenReviewModal,
}) => {
  const [replyOpenId, setReplyOpenId] = useState<string | null>(null);
  const [repliedIds, setRepliedIds] = useState<string[]>([]);

  const handleMarkReplied = (id: string) => {
    setRepliedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    setReplyOpenId(null);
  };

  return (
    <div className="space-y-6">
      {/* En-tête synthétique + actions rapides */}
      <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Gestion des avis Google</h2>
          <p className="mt-1 text-sm text-slate-600">
            Note actuelle :{' '}
            <span className="font-mono-nums font-bold text-slate-900">
              {profile.noteGoogle.toFixed(1).replace('.', ',')} / 5
            </span>{' '}
            ·{' '}
            <span className="font-mono-nums">{profile.nombreAvis}</span> avis clients
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => onOpenReviewModal('send')}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800"
          >
            <Send className="h-4 w-4" />
            Demander un avis
          </button>
          <button
            type="button"
            onClick={() => onOpenReviewModal('qr')}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            <QrCode className="h-4 w-4" />
            Affiche QR
          </button>
        </div>
      </section>

      {/* Modules qui seront activés aux prochaines étapes */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Send className="h-4 w-4 text-[#1D4ED8]" />
            <span>Envoi SMS & WhatsApp en 1 clic</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Historique des demandes envoyées et relance automatique douce si le client n’a pas encore cliqué.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <QrCode className="h-4 w-4 text-[#1D4ED8]" />
            <span>Plaques NFC & Affiches comptoir</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Téléchargement PDF haute qualité à imprimer pour votre atelier, salon, caisse ou véhicule utilitaire.
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Sparkles className="h-4 w-4 text-[#1D4ED8]" />
            <span>Réponses rapides assistées</span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
            Publication directe des réponses sur Google avec modèles adaptés aux clients satisfaits ou mécontents.
          </p>
        </div>
      </section>

      {/* Liste des derniers avis */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-1 pb-4 sm:flex-row sm:items-baseline sm:justify-between">
          <h3 className="text-lg font-bold text-slate-900">Derniers avis reçus (aperçu)</h3>
          <p className="text-xs text-slate-500">
            Synchronisation directe avec votre fiche activée à l’étape suivante
          </p>
        </div>

        <div className="divide-y divide-slate-100 border-t border-slate-100">
          {profile.avisRecents.map((avis) => {
            const isReplied = avis.repondu || repliedIds.includes(avis.id);
            const isOpen = replyOpenId === avis.id;

            return (
              <div key={avis.id} className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-bold text-slate-900">{avis.auteur}</span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-slate-500">{avis.date}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div
                      className="flex items-center gap-0.5"
                      aria-label={`${avis.note} étoiles sur 5`}
                    >
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <Star
                          key={idx}
                          className={`h-4 w-4 ${
                            idx < avis.note
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        isReplied ? 'text-[#16A34A]' : 'text-[#EA580C]'
                      }`}
                    >
                      {isReplied ? 'Répondu' : 'À répondre'}
                    </span>
                  </div>
                </div>

                <p className="mt-2 text-sm leading-relaxed text-slate-700">
                  {avis.commentaire}
                </p>

                {!isReplied && (
                  <div className="mt-3">
                    {!isOpen ? (
                      <button
                        type="button"
                        onClick={() => setReplyOpenId(avis.id)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                      >
                        <MessageSquareReply className="h-4 w-4" />
                        Préparer une réponse rapide
                      </button>
                    ) : (
                      <div className="mt-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5">
                        <p className="text-xs font-semibold text-slate-500">
                          Suggestion de réponse courtoise :
                        </p>
                        <p className="mt-1 text-sm text-slate-700">
                          « Merci beaucoup {avis.auteur.split(' ')[0]} pour votre confiance et ce retour positif ! Ce fut un plaisir de vous accompagner. À bientôt, l’équipe {profile.nomEntreprise}. »
                        </p>
                        <div className="mt-3 flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleMarkReplied(avis.id)}
                            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#16A34A] px-3.5 text-xs font-semibold text-white hover:bg-green-700"
                          >
                            <Check className="h-4 w-4" />
                            Valider la réponse (aperçu)
                          </button>
                          <button
                            type="button"
                            onClick={() => setReplyOpenId(null)}
                            className="inline-flex min-h-[40px] items-center rounded-lg px-3 text-xs font-semibold text-slate-600 hover:bg-slate-200/60"
                          >
                            Annuler
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
