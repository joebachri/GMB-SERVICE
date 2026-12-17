import React, { useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';

interface PublicHeaderProps {
  currentPath: string;
  isAuthenticatedOrDemo: boolean;
  onNavigateLanding: (sectionId?: string) => void;
  onNavigateFreeTools: () => void;
  onNavigateAuth: (mode: 'login' | 'register') => void;
  onEnterDemo: () => void;
  onReturnToApp?: () => void;
}

export const PublicHeader: React.FC<PublicHeaderProps> = ({
  currentPath,
  isAuthenticatedOrDemo,
  onNavigateLanding,
  onNavigateFreeTools,
  onNavigateAuth,
  onEnterDemo,
  onReturnToApp,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:gap-8 lg:px-8">
        {/* Zone 1 : Marque sur une ligne */}
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onNavigateLanding();
          }}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1D4ED8] font-display text-base font-extrabold text-white">
            B
          </span>
          <span className="font-display text-base font-bold tracking-tight text-slate-900">
            Business Pro Local
          </span>
        </button>

        {/* Zone 2 : Liens de navigation concis */}
        <nav
          className="hidden items-center gap-6 text-sm font-semibold text-slate-600 md:flex"
          aria-label="Navigation vitrine"
        >
          <button
            type="button"
            onClick={() => onNavigateLanding('fonctionnalites')}
            className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Fonctionnalités
          </button>
          <button
            type="button"
            onClick={onNavigateFreeTools}
            className={`hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0 ${
              currentPath === '/outils-gratuits' ? 'text-[#1D4ED8] underline' : ''
            }`}
          >
            Outils gratuits
          </button>
          <button
            type="button"
            onClick={() => onNavigateLanding('tarifs')}
            className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Tarifs
          </button>
          <button
            type="button"
            onClick={onEnterDemo}
            className="text-slate-500 hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Mode Démo
          </button>
        </nav>

        {/* Zone 3 : Connexion & CTA principal */}
        <div className="hidden items-center gap-3 md:flex shrink-0">
          {isAuthenticatedOrDemo && onReturnToApp ? (
            <button
              type="button"
              onClick={onReturnToApp}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <span>Mon espace</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onNavigateAuth('login')}
                className="min-h-[40px] rounded-xl px-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0"
              >
                Se connecter
              </button>
              <button
                type="button"
                onClick={() => onNavigateAuth('register')}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#1D4ED8] px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
              >
                <span>Essayer gratuitement</span>
              </button>
            </>
          )}
        </div>

        {/* Bouton menu mobile */}
        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={() =>
              isAuthenticatedOrDemo && onReturnToApp
                ? onReturnToApp()
                : onNavigateAuth('register')
            }
            className="inline-flex min-h-[40px] items-center rounded-xl bg-[#1D4ED8] px-3 text-xs font-bold text-white whitespace-nowrap shrink-0"
          >
            {isAuthenticatedOrDemo && onReturnToApp ? 'Mon espace' : 'Essai 14j'}
          </button>
          <button
            type="button"
            aria-label={mobileOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            onClick={() => setMobileOpen((v) => !v)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-700"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Menu déroulant mobile */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigateLanding('fonctionnalites');
              }}
              className="min-h-[44px] rounded-xl px-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Fonctionnalités
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigateFreeTools();
              }}
              className="min-h-[44px] rounded-xl px-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Outils gratuits
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onNavigateLanding('tarifs');
              }}
              className="min-h-[44px] rounded-xl px-3 text-left text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Tarifs
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                onEnterDemo();
              }}
              className="min-h-[44px] rounded-xl px-3 text-left text-sm font-semibold text-slate-600 hover:bg-slate-50"
            >
              Accéder au Mode Démo
            </button>
            <div className="mt-2 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onNavigateAuth('login');
                }}
                className="min-h-[44px] rounded-xl border border-slate-300 text-sm font-semibold text-slate-800"
              >
                Se connecter
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onNavigateAuth('register');
                }}
                className="min-h-[44px] rounded-xl bg-[#1D4ED8] text-sm font-bold text-white"
              >
                Essai 14 jours
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
