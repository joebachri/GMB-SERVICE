import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  MessageCircle,
  Play,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import {
  fetchAutomationWorkspaceApi,
  processCronQueueNowApi,
  updateAutomationSettingsApi,
  updateReviewCustomerStatusApi,
} from '../../lib/api';
import type {
  AutomationSettings,
  BusinessProfile,
  MessageQueueItem,
  MessageQueueJobType,
  ReviewCustomer,
} from '../../types';

interface AutomationTabProps {
  profile: BusinessProfile;
  onCustomersSynced: (customers: ReviewCustomer[]) => void;
}

const JOB_TYPE_LABELS: Record<MessageQueueJobType, string> = {
  initial: 'Envoi initial',
  followup_1: 'Relance J+3',
  followup_2: 'Relance J+7',
  csv_batch: 'Envoi progressif CSV',
};

function formatDateFr(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const AutomationTab: React.FC<AutomationTabProps> = ({
  profile,
  onCustomersSynced,
}) => {
  const [settings, setSettings] = useState<AutomationSettings | null>(null);
  const [queue, setQueue] = useState<MessageQueueItem[]>([]);
  const [customers, setCustomers] = useState<ReviewCustomer[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSavingSetting, setIsSavingSetting] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [markingCustomerId, setMarkingCustomerId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadAutomation = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchAutomationWorkspaceApi(profile.id);
      setSettings(data.settings);
      setQueue(data.queue);
      setCustomers(data.customers);
      onCustomersSynced(data.customers);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les automatisations.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [profile.id, onCustomersSynced]);

  useEffect(() => {
    void loadAutomation();
  }, [loadAutomation]);

  const handleToggleSetting = async (
    key:
      | 'autoFollowupEnabled'
      | 'mondayPhotoReminderEnabled'
      | 'whatsappEnabled'
      | 'emailEnabled',
    value: boolean
  ) => {
    if (!settings) return;
    setErrorMsg(null);
    setIsSavingSetting(true);
    const optimistic = { ...settings, [key]: value };
    setSettings(optimistic);
    try {
      const saved = await updateAutomationSettingsApi(profile.id, { [key]: value });
      setSettings(saved);
      setFeedbackBanner('Réglages enregistrés.');
      setTimeout(() => setFeedbackBanner(null), 2200);
    } catch (err) {
      setSettings(settings);
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.'
      );
    } finally {
      setIsSavingSetting(false);
    }
  };

  const handleQuotaChange = async (dailyCsvQuota: 5 | 10 | 20) => {
    if (!settings) return;
    setErrorMsg(null);
    setIsSavingSetting(true);
    const prev = settings;
    setSettings({ ...settings, dailyCsvQuota });
    try {
      const saved = await updateAutomationSettingsApi(profile.id, { dailyCsvQuota });
      setSettings(saved);
      setFeedbackBanner(`Rythme CSV réglé sur ${dailyCsvQuota} clients / jour.`);
      setTimeout(() => setFeedbackBanner(null), 2400);
    } catch (err) {
      setSettings(prev);
      setErrorMsg(
        err instanceof Error ? err.message : 'Impossible de modifier le rythme.'
      );
    } finally {
      setIsSavingSetting(false);
    }
  };

  const handleProcessNow = async () => {
    setErrorMsg(null);
    setIsProcessing(true);
    try {
      const res = await processCronQueueNowApi(profile.id, true);
      setQueue(res.queue);
      setCustomers(res.customers);
      onCustomersSynced(res.customers);
      setFeedbackBanner(
        res.processedCount > 0
          ? `${res.sentCount} envoi(s) traité(s) et ${res.cancelledCount} relance(s) annulée(s) automatiquement.`
          : 'Aucun message en attente à traiter pour le moment.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de traiter la file d’attente.'
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMarkReviewed = async (customerId: string, firstName: string) => {
    setErrorMsg(null);
    setMarkingCustomerId(customerId);
    try {
      await updateReviewCustomerStatusApi(profile.id, customerId, 'reviewed');
      const fresh = await fetchAutomationWorkspaceApi(profile.id);
      setQueue(fresh.queue);
      setCustomers(fresh.customers);
      onCustomersSynced(fresh.customers);
      setFeedbackBanner(
        `Avis confirmé pour ${firstName} : toutes ses relances J+3 / J+7 en attente ont été annulées automatiquement.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de mettre à jour ce client.'
      );
    } finally {
      setMarkingCustomerId(null);
    }
  };

  const counts = useMemo(() => {
    let pending = 0;
    let sent = 0;
    let cancelled = 0;
    for (const item of queue) {
      if (item.status === 'pending') pending += 1;
      else if (item.status === 'sent') sent += 1;
      else if (item.status === 'cancelled_reviewed') cancelled += 1;
    }
    return { pending, sent, cancelled };
  }, [queue]);

  const customerMap = useMemo(() => {
    const map = new Map<string, ReviewCustomer>();
    for (const c of customers) map.set(c.id, c);
    return map;
  }, [customers]);

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-semibold text-[#EA580C]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {feedbackBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-[#16A34A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedbackBanner}</span>
        </div>
      )}

      {/* Réglages simples des relances et rappels */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Automatisations des relances & rappels
            </h3>
            <p className="mt-0.5 text-sm text-slate-600">
              Activez les relances polies sans jamais importuner un client qui a déjà laissé son avis.
            </p>
          </div>
          {isSavingSetting && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Enregistrement...
            </span>
          )}
        </div>

        {isLoading || !settings ? (
          <div className="mt-5 flex items-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" />
            Chargement de vos réglages...
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="flex min-h-[76px] cursor-pointer items-start justify-between gap-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 transition-colors hover:border-slate-300">
                <div className="flex items-start gap-3">
                  <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-[#1D4ED8]" />
                  <div>
                    <span className="block text-sm font-bold text-slate-900">
                      Relances automatiques J+{settings.followup1Days} et J+{settings.followup2Days}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">
                      Coupées automatiquement dès que le client a laissé son avis.
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.autoFollowupEnabled}
                  onChange={(e) =>
                    handleToggleSetting('autoFollowupEnabled', e.target.checked)
                  }
                  className="mt-1 h-5 w-5 shrink-0 accent-[#1D4ED8]"
                />
              </label>

              <label className="flex min-h-[76px] cursor-pointer items-start justify-between gap-4 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 transition-colors hover:border-slate-300">
                <div className="flex items-start gap-3">
                  <Bell className="mt-0.5 h-5 w-5 shrink-0 text-[#EA580C]" />
                  <div>
                    <span className="block text-sm font-bold text-slate-900">
                      Rappel WhatsApp du lundi matin
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">
                      Un petit rappel hebdomadaire pour envoyer 1 photo de chantier ou salon.
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.mondayPhotoReminderEnabled}
                  onChange={(e) =>
                    handleToggleSetting(
                      'mondayPhotoReminderEnabled',
                      e.target.checked
                    )
                  }
                  className="mt-1 h-5 w-5 shrink-0 accent-[#1D4ED8]"
                />
              </label>

              <label className="flex min-h-[64px] cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-3">
                  <MessageCircle className="h-5 w-5 shrink-0 text-[#16A34A]" />
                  <div>
                    <span className="block text-sm font-bold text-slate-900">
                      Envois automatiques WhatsApp
                    </span>
                    <span className="block text-xs text-slate-500">
                      Canal prioritaire si numéro mobile renseigné
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.whatsappEnabled}
                  onChange={(e) =>
                    handleToggleSetting('whatsappEnabled', e.target.checked)
                  }
                  className="h-5 w-5 shrink-0 accent-[#1D4ED8]"
                />
              </label>

              <label className="flex min-h-[64px] cursor-pointer items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-3">
                  <Mail className="h-5 w-5 shrink-0 text-[#1D4ED8]" />
                  <div>
                    <span className="block text-sm font-bold text-slate-900">
                      Envois automatiques par E-mail
                    </span>
                    <span className="block text-xs text-slate-500">
                      Utilisé pour vos clients avec adresse e-mail
                    </span>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={settings.emailEnabled}
                  onChange={(e) =>
                    handleToggleSetting('emailEnabled', e.target.checked)
                  }
                  className="h-5 w-5 shrink-0 accent-[#1D4ED8]"
                />
              </label>
            </div>

            {/* Cadence d'envoi CSV */}
            <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-[#F8FAFC] p-4 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    Cadence maximale pour vos anciens clients (CSV)
                  </p>
                  <p className="text-xs text-slate-600">
                    Lissage quotidien naturel pour protéger votre fiche Google.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-200/70 p-1 sm:w-64">
                {([5, 10, 20] as const).map((quota) => (
                  <button
                    key={quota}
                    type="button"
                    onClick={() => handleQuotaChange(quota)}
                    className={`min-h-[38px] rounded-lg px-2 text-xs font-bold transition-colors ${
                      settings.dailyCsvQuota === quota
                        ? 'bg-white text-[#1D4ED8] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {quota} / jour
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Journal des envois et relances */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Journal des envois et relances
            </h3>
            <p className="mt-0.5 text-sm text-slate-600">
              <span className="font-mono-nums font-bold text-[#EA580C]">
                {counts.pending}
              </span>{' '}
              en attente ·{' '}
              <span className="font-mono-nums font-bold text-[#16A34A]">
                {counts.sent}
              </span>{' '}
              envoyé{counts.sent > 1 ? 's' : ''} ·{' '}
              <span className="font-mono-nums font-bold text-slate-700">
                {counts.cancelled}
              </span>{' '}
              annulé{counts.cancelled > 1 ? 's' : ''} (avis reçu)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleProcessNow}
              disabled={isProcessing}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-xs font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 sm:text-sm"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Traitement en cours...
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  Simuler / Traiter les envois en attente maintenant
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => void loadAutomation()}
              aria-label="Actualiser le journal"
              className="inline-flex min-h-[46px] min-w-[46px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {queue.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">
            Aucun message programmé pour l’instant. Envoyez une première demande dans l’onglet « 1. Envoyer une demande ».
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {queue.map((job) => {
              const customer = customerMap.get(job.customerId);
              const isAlreadyReviewed = customer?.status === 'reviewed';
              const isPending = job.status === 'pending';
              const isSent = job.status === 'sent';
              const isCancelled = job.status === 'cancelled_reviewed';

              return (
                <div
                  key={job.id}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {job.customerFirstName}
                      </span>
                      <span className="text-xs font-semibold text-slate-400">·</span>
                      <span className="text-xs font-bold text-[#1D4ED8]">
                        {JOB_TYPE_LABELS[job.jobType]}
                      </span>
                      <span className="text-xs font-medium uppercase text-slate-500">
                        ({job.channel})
                      </span>
                    </div>

                    <p className="truncate text-xs text-slate-500">
                      Destinataire : {job.recipientInfo} · Prévu le{' '}
                      <span className="font-mono-nums font-medium text-slate-700">
                        {formatDateFr(job.scheduledFor)}
                      </span>
                    </p>

                    <p className="text-xs font-medium text-slate-600">
                      {job.deliveryModeLabel}
                      {job.executedAt ? ` · Traité le ${formatDateFr(job.executedAt)}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
                    {isPending && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-orange-50 px-2.5 py-1.5 text-xs font-bold text-[#EA580C]">
                        <Clock className="h-3.5 w-3.5" />
                        En attente
                      </span>
                    )}

                    {isSent && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-green-50 px-2.5 py-1.5 text-xs font-bold text-[#16A34A]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Envoyé
                      </span>
                    )}

                    {isCancelled && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-bold text-slate-700">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#16A34A]" />
                        Relance annulée : avis déjà reçu
                      </span>
                    )}

                    {job.status === 'failed' && (
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-50 px-2.5 py-1.5 text-xs font-bold text-red-700">
                        <XCircle className="h-3.5 w-3.5" />
                        Échec
                      </span>
                    )}

                    {isPending && !isAlreadyReviewed && (
                      <button
                        type="button"
                        onClick={() =>
                          handleMarkReviewed(job.customerId, job.customerFirstName)
                        }
                        disabled={markingCustomerId === job.customerId}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:border-[#16A34A] hover:text-[#16A34A] disabled:opacity-50"
                      >
                        {markingCustomerId === job.customerId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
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
