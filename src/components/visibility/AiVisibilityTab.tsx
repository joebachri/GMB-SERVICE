import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Info,
  Loader2,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  fetchAiVisibilityChecksApi,
  runAiVisibilityCheckApi,
} from '../../lib/api';
import type {
  AiEngineStatus,
  AiVisibilityCheck,
  AppTab,
  BusinessProfile,
  ReviewsSubTab,
  Trade,
} from '../../types';

interface AiVisibilityTabProps {
  profile: BusinessProfile;
  trade: Trade;
  onNavigateTab?: (tab: AppTab, reviewsSubTab?: ReviewsSubTab) => void;
}

function getBadgeClasses(status: AiEngineStatus): string {
  if (status === 'yes') {
    return 'bg-green-50 text-[#16A34A] border-green-200';
  }
  if (status === 'improve') {
    return 'bg-orange-50 text-[#EA580C] border-orange-200';
  }
  return 'bg-red-50 text-red-600 border-red-200';
}

export const AiVisibilityTab: React.FC<AiVisibilityTabProps> = ({
  profile,
  trade,
  onNavigateTab,
}) => {
  const [checks, setChecks] = useState<AiVisibilityCheck[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadChecks = useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await fetchAiVisibilityChecksApi(profile.id);
      setChecks(list);
    } catch {
      // Conserve l'état vide si indisponible
    } finally {
      setIsLoading(false);
    }
  }, [profile.id]);

  useEffect(() => {
    void loadChecks();
  }, [loadChecks]);

  const handleRunCheck = async () => {
    setErrorMsg(null);
    setIsChecking(true);
    try {
      const res = await runAiVisibilityCheckApi(profile.id);
      setChecks(res.checks);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible d’effectuer la vérification IA pour le moment.'
      );
    } finally {
      setIsChecking(false);
    }
  };

  const latest = checks[0] ?? null;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Visibilité dans les assistants IA
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Testez 3 questions locales que posent vos futurs clients ({trade.name} à {profile.ville}) sur ChatGPT, Gemini et Perplexity.
            </p>
          </div>

          <button
            type="button"
            onClick={handleRunCheck}
            disabled={isChecking}
            className="inline-flex min-h-[52px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
          >
            {isChecking ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analyse des 3 assistants en cours...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                Vérifier si ChatGPT, Gemini et Perplexity vous recommandent
              </>
            )}
          </button>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-semibold text-[#EA580C]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
      </section>

      {isLoading ? (
        <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" />
          Chargement de vos dernières vérifications...
        </div>
      ) : !latest ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-[#1D4ED8]">
            <Bot className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-lg font-bold text-slate-900">
            Êtes-vous recommandé quand un client demande à une IA ?
          </h3>
          <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600">
            Cliquez sur le bouton bleu ci-dessus pour poser 3 questions réalistes autour de {profile.ville} et découvrir comment ChatGPT, Gemini et Perplexity parlent de votre métier.
          </p>
        </section>
      ) : (
        <>
          {/* Score global + aperçu */}
          <section className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:p-6">
            <div>
              <p className="text-xs font-semibold text-slate-500">
                Score de présence dans les réponses IA
              </p>
              <p
                className={`font-mono-nums mt-1 text-3xl font-extrabold ${
                  latest.scorePercent >= 60
                    ? 'text-[#16A34A]'
                    : latest.scorePercent >= 35
                      ? 'text-[#EA580C]'
                      : 'text-red-600'
                }`}
              >
                {latest.scorePercent} %
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Test effectué le{' '}
                {new Date(latest.createdAt).toLocaleDateString('fr-FR', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </p>
            </div>

            {latest.isSimulated && (
              <div className="flex max-w-md items-start gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs text-slate-600">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                <span>
                  Résultat partiellement estimé (ajoutez vos clés OpenAI / Perplexity côté serveur pour interroger ces moteurs en direct ; Gemini est interrogé dès qu’une clé Gemini est active).
                </span>
              </div>
            )}
          </section>

          {/* 3 questions testées */}
          <section className="space-y-4">
            {latest.questionsResults.map((qr, qIdx) => (
              <article
                key={qr.question}
                className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
              >
                <p className="text-xs font-bold uppercase tracking-wide text-[#1D4ED8]">
                  Question client #{qIdx + 1}
                </p>
                <h3 className="mt-1 text-base font-bold text-slate-900">
                  « {qr.question} »
                </h3>

                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
                  {qr.engines.map((eng) => (
                    <div
                      key={eng.engine}
                      className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900">
                          {eng.engine}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-xs font-bold ${getBadgeClasses(
                            eng.status
                          )}`}
                        >
                          {eng.status === 'yes' && <CheckCircle2 className="h-3.5 w-3.5" />}
                          {eng.status === 'improve' && <AlertTriangle className="h-3.5 w-3.5" />}
                          {eng.status === 'no' && <XCircle className="h-3.5 w-3.5" />}
                          {eng.statusLabel}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        {eng.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </section>

          {/* 2 actions concrètes pour être davantage cité */}
          <section className="rounded-2xl border border-blue-200 bg-blue-50/60 p-5 sm:p-6">
            <h3 className="text-base font-bold text-slate-900">
              2 actions concrètes pour être davantage recommandé par les IA
            </h3>
            <ul className="mt-3 space-y-2.5">
              {latest.recommendations.map((rec, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2.5 text-sm font-medium text-slate-800"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>

            {onNavigateTab && (
              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigateTab('mini-site')}
                  className="inline-flex min-h-[42px] items-center rounded-xl bg-[#1D4ED8] px-4 text-xs font-bold text-white hover:bg-blue-800"
                >
                  Vérifier mon Mini-Site & llms.txt
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateTab('avis', 'send')}
                  className="inline-flex min-h-[42px] items-center rounded-xl border border-slate-300 bg-white px-4 text-xs font-bold text-slate-800 hover:bg-slate-50"
                >
                  Demander de nouveaux avis
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
