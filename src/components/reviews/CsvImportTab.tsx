import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  MessageCircle,
  Play,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import {
  importCsvCustomersApi,
  processDailyCsvBatchApi,
  QuotaExceededError,
  updateReviewCustomerStatusApi,
} from '../../lib/api';
import { buildPublicReviewUrl, formatWhatsAppDigits } from '../../lib/urlSafety';
import type {
  BusinessProfile,
  ReviewCustomer,
  ReviewCustomerStatus,
  ReviewRequestRecord,
} from '../../types';

interface CsvImportTabProps {
  profile: BusinessProfile;
  slug: string;
  cooldownDays: number;
  customers: ReviewCustomer[];
  onDataUpdated: (customers: ReviewCustomer[], requests?: ReviewRequestRecord[]) => void;
  onUpgradePlan?: () => void;
}

const PACE_OPTIONS: Array<{ value: 5 | 10 | 20; label: string; hint: string }> = [
  { value: 5, label: '5 clients / jour', hint: 'Rythme très doux' },
  { value: 10, label: '10 clients / jour', hint: 'Recommandé' },
  { value: 20, label: '20 clients / jour', hint: 'Pour gros fichiers' },
];

function parseContactsText(raw: string): Array<{
  firstName: string;
  phone?: string;
  email?: string;
}> {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const results: Array<{ firstName: string; phone?: string; email?: string }> = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const parts = line
      .split(/[;,\t]+/)
      .map((p) => p.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean);

    if (parts.length === 0) continue;

    // Ignorer la ligne d'en-tête CSV classique
    const firstLower = parts[0].toLowerCase();
    if (
      i === 0 &&
      (firstLower === 'prenom' ||
        firstLower === 'prénom' ||
        firstLower === 'nom' ||
        firstLower === 'client')
    ) {
      continue;
    }

    const firstName = parts[0];
    let phone: string | undefined;
    let email: string | undefined;

    for (const part of parts.slice(1)) {
      if (part.includes('@')) {
        email = part;
      } else if (/\d{6,}/.test(part.replace(/\s+/g, ''))) {
        phone = part;
      }
    }

    results.push({ firstName, phone, email });
  }

  return results;
}

function getStatusDisplay(
  status: ReviewCustomerStatus,
  cooldownDays: number
): { label: string; className: string } {
  switch (status) {
    case 'queued':
      return { label: 'En file', className: 'text-slate-600' };
    case 'sent':
      return { label: 'Envoyé', className: 'text-[#1D4ED8]' };
    case 'reminded':
      return { label: 'Relancé', className: 'text-[#1D4ED8]' };
    case 'reviewed':
      return { label: 'Avis reçu', className: 'text-[#16A34A]' };
    case 'blocked_cooldown':
      return { label: `Protégé ${cooldownDays}j`, className: 'text-[#EA580C]' };
  }
}

export const CsvImportTab: React.FC<CsvImportTabProps> = ({
  profile,
  slug,
  cooldownDays,
  customers,
  onDataUpdated,
  onUpgradePlan,
}) => {
  const [rawList, setRawList] = useState(
    'Karim B., 06 12 48 90 11, karim@exemple.fr\nClaire V., 06 77 31 04 52\nLucas P., 07 65 44 21 09'
  );
  const [dailyPace, setDailyPace] = useState<5 | 10 | 20>(10);
  const [isImporting, setIsImporting] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quotaReached, setQuotaReached] = useState(false);
  const [lastBatchContacts, setLastBatchContacts] = useState<ReviewCustomer[]>([]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsedPreview = useMemo(() => parseContactsText(rawList), [rawList]);
  const queuedCount = useMemo(
    () => customers.filter((c) => c.status === 'queued').length,
    [customers]
  );

  const publicUrl = useMemo(() => buildPublicReviewUrl(slug, 'direct'), [slug]);

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setRawList(content);
      setErrorMsg(null);
      setFeedback(`Fichier « ${file.name} » chargé. Vérifiez l’aperçu puis importez en file.`);
    } catch {
      setErrorMsg('Impossible de lire ce fichier CSV.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleImport = async () => {
    setErrorMsg(null);
    setFeedback(null);
    if (parsedPreview.length === 0) {
      setErrorMsg('Ajoutez au moins un client (Prénom, Téléphone ou E-mail).');
      return;
    }

    setIsImporting(true);
    try {
      const res = await importCsvCustomersApi(profile.id, parsedPreview);
      onDataUpdated(res.customers);
      const protectedNote =
        res.protectedCount > 0
          ? ` (${res.protectedCount} protégé${res.protectedCount > 1 ? 's' : ''} par la règle ${cooldownDays}j)`
          : '';
      setFeedback(
        `${res.addedCount} contact${res.addedCount > 1 ? 's' : ''} mis en file d’attente${protectedNote}.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de l’import.');
    } finally {
      setIsImporting(false);
    }
  };

  const handleProcessDailyBatch = async () => {
    setErrorMsg(null);
    setQuotaReached(false);
    setFeedback(null);
    setIsProcessing(true);
    try {
      const res = await processDailyCsvBatchApi(profile.id, dailyPace);
      onDataUpdated(res.customers, res.requests);
      setLastBatchContacts(res.processedCustomers);
      if (res.processedCustomers.length === 0) {
        setFeedback('Aucun contact en attente dans la file du jour.');
      } else {
        setFeedback(
          `Lot du jour traité : ${res.processedCustomers.length} client${
            res.processedCustomers.length > 1 ? 's' : ''
          } prêt${res.processedCustomers.length > 1 ? 's' : ''} (cadence ${dailyPace} / jour).`
        );
      }
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        setQuotaReached(true);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors du traitement.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMarkReviewed = async (customerId: string) => {
    try {
      const updated = await updateReviewCustomerStatusApi(profile.id, customerId, 'reviewed');
      onDataUpdated(updated);
    } catch {
      // Ignorer
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Import CSV ou collage rapide */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Importer d’anciens clients
                </h3>
                <p className="text-sm text-slate-600">
                  Fichier `.csv` ou liste simple : `Prénom, Téléphone, E-mail`
                </p>
              </div>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv,text/plain"
            onChange={handleCsvFileUpload}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-[#F8FAFC] px-4 text-sm font-semibold text-slate-800 hover:bg-slate-100"
          >
            <Upload className="h-4 w-4 text-[#1D4ED8]" />
            Choisir un fichier .CSV
          </button>

          <div>
            <label
              htmlFor="csv-raw-list"
              className="mb-1.5 block text-xs font-semibold text-slate-600"
            >
              Ou collez vos clients ici ({parsedPreview.length} détecté
              {parsedPreview.length > 1 ? 's' : ''})
            </label>
            <textarea
              id="csv-raw-list"
              rows={5}
              value={rawList}
              onChange={(e) => setRawList(e.target.value)}
              placeholder="Ex. Karim B., 06 12 34 56 78, karim@exemple.fr"
              className="w-full rounded-xl border border-slate-300 p-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleImport}
            disabled={isImporting || parsedPreview.length === 0}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {isImporting
              ? 'Mise en file...'
              : `Mettre ${parsedPreview.length} contact${parsedPreview.length > 1 ? 's' : ''} en file`}
          </button>
        </section>

        {/* Cadence progressive + Traitement du lot */}
        <section className="flex flex-col justify-between space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-6">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-green-50 text-[#16A34A]">
                <Clock className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Cadence d’envoi progressive
                </h3>
                <p className="text-sm text-slate-600">
                  Pour recevoir des avis régulièrement sans pic brutal suspect pour Google
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {PACE_OPTIONS.map((opt) => {
                const selected = dailyPace === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDailyPace(opt.value)}
                    className={`min-h-[60px] rounded-xl border p-3 text-left transition-colors ${
                      selected
                        ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                        : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <p className="text-sm font-bold">{opt.label}</p>
                    <p className="mt-0.5 text-xs opacity-80">{opt.hint}</p>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3.5 text-sm">
              <span className="font-medium text-slate-700">
                Clients prêts en file d’attente :
              </span>
              <span className="font-mono-nums text-lg font-extrabold text-[#1D4ED8]">
                {queuedCount}
              </span>
            </div>

            {feedback && (
              <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-[#16A34A]">
                <Check className="h-4 w-4 shrink-0" />
                <span>{feedback}</span>
              </div>
            )}

            {errorMsg && (
              <div className="flex flex-col gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-medium text-[#EA580C]">
                <div className="flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
                {quotaReached && onUpgradePlan && (
                  <button
                    type="button"
                    onClick={onUpgradePlan}
                    className="inline-flex min-h-[38px] w-fit items-center justify-center rounded-lg bg-[#1D4ED8] px-3.5 text-xs font-bold text-white hover:bg-blue-800"
                  >
                    Passer au forfait supérieur
                  </button>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleProcessDailyBatch}
            disabled={isProcessing || queuedCount === 0}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-5 text-base font-bold text-white transition-colors hover:bg-green-700 disabled:opacity-50"
          >
            <Play className="h-4 w-4" />
            {isProcessing
              ? 'Traitement du lot...'
              : `Traiter le lot du jour (${Math.min(dailyPace, queuedCount)} client${
                  Math.min(dailyPace, queuedCount) > 1 ? 's' : ''
                })`}
          </button>
        </section>
      </div>

      {/* Lot du jour prêt à envoyer sur WhatsApp */}
      {lastBatchContacts.length > 0 && (
        <section className="rounded-2xl border border-green-200 bg-green-50/70 p-5">
          <p className="text-sm font-bold text-[#16A34A]">
            Contacts traités aujourd’hui — cliquez pour envoyer sur WhatsApp en 1 geste :
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {lastBatchContacts.map((c) => {
              const waDigits = formatWhatsAppDigits(c.phone);
              const text = `Bonjour ${c.firstName}, merci d'avoir fait appel à ${profile.nomEntreprise} ! Votre avis de 20 secondes nous aide beaucoup : ${publicUrl}`;
              const href = waDigits
                ? `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`
                : `https://wa.me/?text=${encodeURIComponent(text)}`;
              return (
                <a
                  key={c.id}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-bold text-slate-900 shadow-sm hover:bg-slate-50"
                >
                  <MessageCircle className="h-3.5 w-3.5 text-[#16A34A]" />
                  Envoyer à {c.firstName}
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* Liste complète des contacts */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-4">
          <h3 className="text-lg font-bold text-slate-900">
            Suivi de vos clients ({customers.length})
          </h3>
          <span className="text-xs text-slate-500">
            Protection anti-répétition automatique : {cooldownDays} jours
          </span>
        </div>

        {customers.length === 0 ? (
          <p className="py-6 text-sm text-slate-500">
            Aucun contact importé pour le moment.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {customers.map((c) => {
              const badge = getStatusDisplay(c.status, cooldownDays);
              return (
                <div
                  key={c.id}
                  className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {c.firstName}
                      </span>
                      <span className={`text-xs font-bold ${badge.className}`}>
                        · {badge.label}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {[c.phone, c.email].filter(Boolean).join(' · ') || 'Sans coordonnée'}
                      {c.lastSentAt
                        ? ` · Dernier envoi le ${new Date(c.lastSentAt).toLocaleDateString('fr-FR')}`
                        : ''}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    {c.status !== 'reviewed' && (
                      <button
                        type="button"
                        onClick={() => handleMarkReviewed(c.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-slate-700 hover:border-[#16A34A] hover:text-[#16A34A]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Marquer avis reçu
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
