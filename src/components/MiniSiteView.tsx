import React, { useState } from 'react';
import {
  Check,
  Copy,
  MapPin,
  MessageSquare,
  Phone,
  Sparkles,
  Star,
} from 'lucide-react';
import { getTradeById, getTradeTemplates } from '../data/trades';
import { BusinessProfile, Trade } from '../types';

interface MiniSiteViewProps {
  profile: BusinessProfile;
  customTrades: Trade[];
}

export const MiniSiteView: React.FC<MiniSiteViewProps> = ({
  profile,
  customTrades,
}) => {
  const trade = getTradeById(profile.metierId, customTrades);
  const { keywords } = getTradeTemplates(trade, profile.ville);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const slug = profile.nomEntreprise
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const siteUrl = `https://${slug || 'mon-entreprise'}.businesspro.fr`;

  const cleanPhone = profile.telephone.replace(/\s+/g, '');
  const waDigits = cleanPhone.startsWith('0')
    ? `33${cleanPhone.slice(1)}`
    : cleanPhone.replace(/^\+/, '');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(siteUrl);
    } catch {
      // Ignorer si indisponible
    }
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Colonne gauche : Infos & modules à venir */}
      <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Votre Mini-Site en 1 page</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
            Une page rapide à partager par SMS ou à relier à votre fiche Google pour transformer vos visites en appels directs.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
          <p className="text-xs font-semibold text-slate-500">Adresse de votre page</p>
          <p className="mt-1 break-all font-mono text-sm font-semibold text-[#1D4ED8]">
            {siteUrl}
          </p>
          <button
            type="button"
            onClick={handleCopy}
            className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800"
          >
            {copiedUrl ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copiedUrl ? 'Lien copié !' : 'Copier le lien du Mini-Site'}
          </button>
        </div>

        <div className="border-t border-slate-100 pt-4">
          <h3 className="text-sm font-bold text-slate-900">
            Modules activés aux prochaines étapes
          </h3>
          <ul className="mt-3 space-y-2.5 text-sm text-slate-600">
            <li className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
              <span>Galerie photos avant / après ou photos de l’atelier</span>
            </li>
            <li className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
              <span>Affichage automatique de vos meilleurs avis Google</span>
            </li>
            <li className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
              <span>Bouton de demande de devis ou prise de rendez-vous directe</span>
            </li>
          </ul>
        </div>
      </section>

      {/* Colonne droite : Aperçu réaliste téléphone */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900">
            Aperçu en direct sur téléphone
          </h3>
          <span className="text-xs font-medium text-slate-500">Mise à jour automatique</span>
        </div>

        <div className="mx-auto max-w-sm overflow-hidden rounded-3xl border border-slate-200 bg-[#F8FAFC] shadow-sm">
          {/* En-tête mini-site */}
          <div className="bg-[#1D4ED8] px-5 py-6 text-white">
            <p className="text-xs font-semibold text-blue-100">{trade.name}</p>
            <h4 className="mt-1 text-xl font-bold leading-snug">
              {profile.nomEntreprise}
            </h4>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-blue-50">
              <span className="inline-flex items-center gap-1 font-semibold">
                <Star className="h-4 w-4 fill-amber-300 text-amber-300" />
                <span className="font-mono-nums">
                  {profile.noteGoogle.toFixed(1).replace('.', ',')}
                </span>
                <span>({profile.nombreAvis} avis)</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-4 w-4" />
                {profile.ville}
              </span>
            </div>
          </div>

          {/* Actions directes client */}
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={`tel:${cleanPhone}`}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-3 text-sm font-bold text-white transition-colors hover:bg-green-700"
              >
                <Phone className="h-4 w-4" />
                Appeler
              </a>
              <a
                href={`https://wa.me/${waDigits}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900 transition-colors hover:bg-slate-50"
              >
                <MessageSquare className="h-4 w-4 text-[#16A34A]" />
                WhatsApp
              </a>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-semibold text-slate-500">Prestations & recherches associées</p>
              <ul className="mt-2.5 space-y-2 text-sm font-medium text-slate-800">
                {keywords.map((service) => (
                  <li key={service} className="flex items-center gap-2">
                    <Check className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
                    <span className="capitalize">{service}</span>
                  </li>
                ))}
              </ul>
            </div>

            {profile.avisRecents[0] && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <p className="text-xs font-semibold text-slate-500">Dernier avis client</p>
                <p className="mt-1.5 text-sm italic text-slate-700">
                  « {profile.avisRecents[0].commentaire} »
                </p>
                <p className="mt-1.5 text-xs font-semibold text-slate-900">
                  {profile.avisRecents[0].auteur} · {profile.avisRecents[0].note}/5
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
