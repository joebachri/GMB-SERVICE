import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  FileCheck2,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { PROOF_CHECKLIST_ITEMS } from '../lib/antiSuspension';
import { AuditSummary } from '../types';

interface AntiSuspensionCardProps {
  audit: AuditSummary;
  onToggleProofItem?: (itemId: string) => void;
  showProofChecklist?: boolean;
}

export const AntiSuspensionCard: React.FC<AntiSuspensionCardProps> = ({
  audit,
  onToggleProofItem,
  showProofChecklist = true,
}) => {
  const isSafe = audit.status === 'safe';

  return (
    <div className="space-y-5">
      {/* Statut Anti-Suspension Google */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${
                isSafe ? 'bg-green-50 text-[#16A34A]' : 'bg-orange-50 text-[#EA580C]'
              }`}
            >
              {isSafe ? (
                <ShieldCheck className="h-6 w-6" />
              ) : (
                <AlertTriangle className="h-6 w-6" />
              )}
            </div>
            <div>
              <p className="text-xs font-semibold text-slate-500">
                Vérification Anti-Suspension Google
              </p>
              <h3
                className={`text-lg font-bold ${
                  isSafe ? 'text-[#16A34A]' : 'text-[#EA580C]'
                }`}
              >
                {audit.statusLabel}
              </h3>
              <p className="mt-0.5 text-sm text-slate-600">
                {isSafe
                  ? 'Vos informations respectent les critères essentiels de conformité pour éviter un blocage de fiche.'
                  : 'Corrigez ces points simples pour protéger votre fiche contre une suspension automatique.'}
              </p>
            </div>
          </div>
        </div>

        {/* Liste des alertes */}
        {audit.alerts.length > 0 && (
          <div className="mt-5 divide-y divide-slate-100 border-t border-slate-100">
            {audit.alerts.map((alert) => {
              const isWarning = alert.severity === 'warning';
              return (
                <div key={alert.id} className="flex items-start gap-3 py-4">
                  <span
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      isWarning
                        ? 'bg-orange-50 text-[#EA580C]'
                        : 'bg-blue-50 text-[#1D4ED8]'
                    }`}
                  >
                    {isWarning ? (
                      <AlertTriangle className="h-4 w-4" />
                    ) : (
                      <Info className="h-4 w-4" />
                    )}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-slate-900">{alert.title}</p>
                    <p className="mt-1 text-sm leading-relaxed text-slate-600">
                      {alert.description}
                    </p>
                    <p className="mt-1.5 text-xs font-semibold text-slate-800">
                      Conseil : {alert.fixHint}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Points forts validés */}
        {audit.strengths.length > 0 && (
          <div className="mt-4 border-t border-slate-100 pt-4">
            <p className="text-xs font-semibold text-slate-500">Points déjà validés</p>
            <ul className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {audit.strengths.map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2 text-sm font-medium text-slate-700"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Dossier de Preuve : Mes justificatifs en cas de contrôle Google */}
      {showProofChecklist && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                <FileCheck2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Mes justificatifs en cas de contrôle Google
                </h3>
                <p className="mt-0.5 text-sm text-slate-600">
                  Préparez ces 3 preuves simples à l’avance pour débloquer votre fiche rapidement si besoin.
                </p>
              </div>
            </div>
            <span className="font-mono-nums shrink-0 text-sm font-semibold text-[#1D4ED8]">
              {audit.proofChecklistIds.length} / {PROOF_CHECKLIST_ITEMS.length}
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {PROOF_CHECKLIST_ITEMS.map((item) => {
              const checked = audit.proofChecklistIds.includes(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggleProofItem?.(item.id)}
                  className="flex min-h-[64px] w-full items-start gap-3.5 py-4 text-left transition-colors hover:bg-slate-50/70"
                >
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center">
                    {checked ? (
                      <CheckCircle2 className="h-6 w-6 text-[#16A34A]" />
                    ) : (
                      <Circle className="h-6 w-6 text-slate-300" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-bold sm:text-base ${
                        checked ? 'text-slate-500 line-through' : 'text-slate-900'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="mt-1 text-sm text-slate-600">{item.detail}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
