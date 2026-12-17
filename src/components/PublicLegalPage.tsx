import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { PublicFooter } from './PublicFooter';
import { PublicHeader } from './PublicHeader';

export type LegalPageSlug = 'mentions-legales' | 'confidentialite' | 'cgu';

interface PublicLegalPageProps {
  page: LegalPageSlug;
  isAuthenticatedOrDemo: boolean;
  onNavigateLanding: (sectionId?: string) => void;
  onNavigateFreeTools: () => void;
  onNavigateLegal: (page: LegalPageSlug) => void;
  onNavigateAuth: (mode: 'login' | 'register') => void;
  onEnterDemo: () => void;
  onReturnToApp?: () => void;
}

export const PublicLegalPage: React.FC<PublicLegalPageProps> = ({
  page,
  isAuthenticatedOrDemo,
  onNavigateLanding,
  onNavigateFreeTools,
  onNavigateLegal,
  onNavigateAuth,
  onEnterDemo,
  onReturnToApp,
}) => {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <PublicHeader
        currentPath={`/${page}`}
        isAuthenticatedOrDemo={isAuthenticatedOrDemo}
        onNavigateLanding={onNavigateLanding}
        onNavigateFreeTools={onNavigateFreeTools}
        onNavigateAuth={(mode) => onNavigateAuth(mode)}
        onEnterDemo={onEnterDemo}
        onReturnToApp={onReturnToApp}
      />

      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <button
          type="button"
          onClick={() => onNavigateLanding()}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D4ED8] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Retour à l’accueil</span>
        </button>

        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          {page === 'mentions-legales' && (
            <div className="space-y-5">
              <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
                Mentions légales
              </h1>
              <section className="space-y-2 text-sm leading-relaxed text-slate-700">
                <h2 className="text-base font-bold text-slate-900">1. Éditeur du service</h2>
                <p>
                  Le service <strong>Business Pro Local</strong> est édité par{' '}
                  <strong>[Nom de votre société]</strong>, immatriculée sous le numéro{' '}
                  <strong>[SIRET / RC]</strong>.
                </p>
                <p>Siège social : [Adresse]</p>
                <p>Directeur de la publication : [Nom du responsable]</p>
                <p>Contact : [Email] · Téléphone : [Téléphone]</p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-slate-700">
                <h2 className="text-base font-bold text-slate-900">2. Hébergement</h2>
                <p>
                  L’application et les données sont hébergées sur l’infrastructure cloud de{' '}
                  <strong>[Nom de l’hébergeur]</strong>, [Adresse de l’hébergeur].
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-slate-700">
                <h2 className="text-base font-bold text-slate-900">3. Propriété intellectuelle</h2>
                <p>
                  L’ensemble des contenus, interfaces, textes et visuels de Business Pro Local reste la propriété exclusive de [Nom de votre société], à l’exception des contenus saisis par chaque professionnel pour son établissement.
                </p>
              </section>
            </div>
          )}

          {page === 'confidentialite' && (
            <div className="space-y-5">
              <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
                Politique de confidentialité
              </h1>
              <section className="space-y-2 text-sm leading-relaxed text-slate-700">
                <h2 className="text-base font-bold text-slate-900">1. Responsable du traitement</h2>
                <p>
                  [Nom de votre société], domiciliée à [Adresse], est responsable du traitement des données collectées via Business Pro Local (contact : [Email]).
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-slate-700">
                <h2 className="text-base font-bold text-slate-900">2. Données collectées</h2>
                <p>
                  Nous traitons uniquement les données nécessaires à la gestion de votre compte professionnel, à l’envoi de vos demandes d’avis (prénom, téléphone ou e-mail des clients saisis par vos soins), au suivi de votre Mini-Site et à la facturation de votre abonnement.
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-slate-700">
                <h2 className="text-base font-bold text-slate-900">3. Conservation & droits RGPD</h2>
                <p>
                  Conformément au RGPD, vous disposez d’un droit d’accès, de rectification et de suppression de vos données en écrivant à [Email]. Aucune donnée client n’est revendue à des tiers.
                </p>
              </section>
            </div>
          )}

          {page === 'cgu' && (
            <div className="space-y-5">
              <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
                Conditions générales d’utilisation (CGU)
              </h1>
              <section className="space-y-2 text-sm leading-relaxed text-slate-700">
                <h2 className="text-base font-bold text-slate-900">1. Objet</h2>
                <p>
                  Les présentes CGU encadrent l’accès et l’utilisation de la plateforme Business Pro Local proposée par [Nom de votre société] ([Adresse], [Email]).
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-slate-700">
                <h2 className="text-base font-bold text-slate-900">2. Essai gratuit, abonnements et résiliation</h2>
                <p>
                  Chaque nouvel établissement bénéficie d’un essai gratuit de 14 jours. Les abonnements Essentiel et Autopilote sont mensuels ou annuels et résiliables à tout moment depuis l’espace « Mon Compte » avant la date de renouvellement.
                </p>
              </section>

              <section className="space-y-2 text-sm leading-relaxed text-slate-700">
                <h2 className="text-base font-bold text-slate-900">3. Bon usage et conformité Google</h2>
                <p>
                  L’utilisateur s’engage à ne solliciter que de véritables clients ayant bénéficié de ses services et à respecter les règles de publication de Google Business Profile.
                </p>
              </section>
            </div>
          )}

          <div className="mt-8 flex flex-wrap gap-3 border-t border-slate-100 pt-5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onNavigateLegal('mentions-legales')}
              className={page === 'mentions-legales' ? 'text-[#1D4ED8] underline' : 'text-slate-600 hover:text-slate-900'}
            >
              Mentions légales
            </button>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <button
              type="button"
              onClick={() => onNavigateLegal('confidentialite')}
              className={page === 'confidentialite' ? 'text-[#1D4ED8] underline' : 'text-slate-600 hover:text-slate-900'}
            >
              Politique de confidentialité
            </button>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <button
              type="button"
              onClick={() => onNavigateLegal('cgu')}
              className={page === 'cgu' ? 'text-[#1D4ED8] underline' : 'text-slate-600 hover:text-slate-900'}
            >
              Conditions générales (CGU)
            </button>
          </div>
        </div>
      </main>

      <PublicFooter
        onNavigateLanding={onNavigateLanding}
        onNavigateFreeTools={onNavigateFreeTools}
        onNavigateLegal={onNavigateLegal}
        onNavigateAuth={(mode) => onNavigateAuth(mode)}
        onEnterDemo={onEnterDemo}
      />
    </div>
  );
};
