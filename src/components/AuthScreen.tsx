import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Lock, Mail, Play, User } from 'lucide-react';
import { loginAccount, registerAccount } from '../lib/api';
import { AuthUser } from '../types';

interface AuthScreenProps {
  initialMode?: 'login' | 'register';
  preselectedPlan?: 'essentiel' | 'autopilote' | null;
  onAuthenticated: (user: AuthUser) => void;
  onEnterDemo: () => void;
  onBackToPublicSite?: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  initialMode = 'register',
  preselectedPlan = null,
  onAuthenticated,
  onEnterDemo,
  onBackToPublicSite,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setMode(initialMode);
    setError(null);
  }, [initialMode]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const result =
        mode === 'register'
          ? await registerAccount({ email, fullName, password })
          : await loginAccount({ email, password });
      onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur de connexion.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-[#F8FAFC] px-4 py-10 sm:px-6">
      <div className="mx-auto w-full max-w-md space-y-6">
        {onBackToPublicSite && (
          <div>
            <button
              type="button"
              onClick={onBackToPublicSite}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D4ED8] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Retour au site public</span>
            </button>
          </div>
        )}

        {/* En-tête de marque */}
        <div className="text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1D4ED8] font-display text-2xl font-extrabold text-white shadow-sm">
            B
          </div>
          <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            Business Pro Local
          </h1>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Plus d’avis Google et plus d’appels locaux en 90 secondes, sans jargon technique.
          </p>
        </div>

        {preselectedPlan && mode === 'register' && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-center text-xs font-semibold text-[#1D4ED8]">
            Formule choisie : {preselectedPlan === 'autopilote' ? 'Autopilote' : 'Essentiel'} · 14 jours d’essai gratuit inclus
          </div>
        )}

        {/* Carte de connexion / inscription */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {/* Sélecteur Connexion / Inscription */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                mode === 'register'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Créer un compte
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                mode === 'login'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Se connecter
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-fullname"
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Prénom et Nom
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex. Karim Benali"
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 pl-10 pr-4 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Adresse e-mail professionnelle
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="contact@monentreprise.fr"
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 pl-10 pr-4 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Mot de passe
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="6 caractères minimum"
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 pl-10 pr-4 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-semibold text-[#EA580C]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-base font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
            >
              <span>
                {isSubmitting
                  ? 'Chargement...'
                  : mode === 'register'
                    ? 'Créer mon compte et démarrer'
                    : 'Accéder à mon espace'}
              </span>
              <ArrowRight className="h-5 w-5" />
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-200" />
            <span className="text-xs font-semibold text-slate-400">ou</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <button
            type="button"
            onClick={onEnterDemo}
            className="flex min-h-[50px] w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-[#F8FAFC] px-4 text-sm font-bold text-slate-900 transition-colors hover:border-[#1D4ED8] hover:bg-blue-50 hover:text-[#1D4ED8]"
          >
            <Play className="h-4 w-4" />
            Tester en Mode Démo sans compte
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs font-medium text-slate-500">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
            Configuration en 90 secondes
          </span>
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
            100 % adapté mobile
          </span>
        </div>
      </div>
    </div>
  );
};
