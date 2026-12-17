import React from 'react';

interface PublicFooterProps {
  onNavigateLanding: (sectionId?: string) => void;
  onNavigateFreeTools: () => void;
  onNavigateLegal: (page: 'mentions-legales' | 'confidentialite' | 'cgu') => void;
  onNavigateAuth: (mode: 'login' | 'register') => void;
  onEnterDemo: () => void;
}

export const PublicFooter: React.FC<PublicFooterProps> = ({
  onNavigateLanding,
  onNavigateFreeTools,
  onNavigateLegal,
  onNavigateAuth,
  onEnterDemo,
}) => {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#1D4ED8] font-display text-sm font-extrabold text-white">
                B
              </span>
              <span className="font-display text-base font-bold text-slate-900">
                Business Pro Local
              </span>
            </div>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600">
              L’outil simple conçu pour les artisans du bâtiment, créateurs et professionnels de proximité : plus d’avis Google 5 étoiles, meilleure visibilité par quartier et demandes de devis en direct.
            </p>
          </div>

          <div>
            <p className="text-sm font-bold text-slate-900">Plateforme</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateLanding('fonctionnalites')}
                  className="hover:text-slate-900 hover:underline"
                >
                  Fonctionnalités
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onNavigateFreeTools}
                  className="hover:text-slate-900 hover:underline"
                >
                  3 Outils gratuits
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateLanding('tarifs')}
                  className="hover:text-slate-900 hover:underline"
                >
                  Tarifs transparents
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateAuth('login')}
                  className="hover:text-slate-900 hover:underline"
                >
                  Se connecter
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onEnterDemo}
                  className="hover:text-slate-900 hover:underline"
                >
                  Tester le Mode Démo
                </button>
              </li>
            </ul>
          </div>

          <div>
            <p className="text-sm font-bold text-slate-900">Informations légales</p>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateLegal('mentions-legales')}
                  className="hover:text-slate-900 hover:underline"
                >
                  Mentions légales
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateLegal('confidentialite')}
                  className="hover:text-slate-900 hover:underline"
                >
                  Politique de confidentialité
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateLegal('cgu')}
                  className="hover:text-slate-900 hover:underline"
                >
                  Conditions générales (CGU)
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-slate-100 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Business Pro Local. Tous droits réservés.</p>
          <p>Conçu pour les artisans et commerçants locaux · 100 % en français</p>
        </div>
      </div>
    </footer>
  );
};
