import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Download,
  ExternalLink,
  Mail,
  MessageCircle,
  RotateCcw,
  Send,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { QuotaExceededError, sendManualReviewRequestApi } from '../../lib/api';
import {
  renderPersonalizedReviewCanvas,
  resizePhotoFileToDataUrl,
} from '../../lib/reviewImageCanvas';
import { buildPublicReviewUrl, formatWhatsAppDigits } from '../../lib/urlSafety';
import type {
  BusinessProfile,
  ReviewChannel,
  ReviewCustomer,
  ReviewRequestRecord,
  Trade,
} from '../../types';

interface SendReviewRequestTabProps {
  profile: BusinessProfile;
  trade: Trade;
  slug: string;
  cooldownDays: number;
  requests: ReviewRequestRecord[];
  onDataUpdated: (customers: ReviewCustomer[], requests: ReviewRequestRecord[]) => void;
  onSaveDefaultTeamPhoto: (photoDataUrl: string) => Promise<void> | void;
  onUpgradePlan?: () => void;
}

export const SendReviewRequestTab: React.FC<SendReviewRequestTabProps> = ({
  profile,
  trade,
  slug,
  cooldownDays,
  requests,
  onDataUpdated,
  onSaveDefaultTeamPhoto,
  onUpgradePlan,
}) => {
  const [firstName, setFirstName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [channel, setChannel] = useState<ReviewChannel>('whatsapp');

  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(
    profile.teamPhotoData
  );
  const [canvasPngUrl, setCanvasPngUrl] = useState<string>('');
  const [isSending, setIsSending] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [photoSavedNotice, setPhotoSavedNotice] = useState(false);

  const [cooldownBlockedMsg, setCooldownBlockedMsg] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [quotaReached, setQuotaReached] = useState(false);
  const [lastSentResult, setLastSentResult] = useState<{
    firstName: string;
    channel: ReviewChannel;
    messageText: string;
    phone?: string;
    email?: string;
    pngUrl: string;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setPhotoDataUrl(profile.teamPhotoData);
  }, [profile.id, profile.teamPhotoData]);

  const publicUrl = useMemo(() => buildPublicReviewUrl(slug, 'direct'), [slug]);

  const messageText = useMemo(() => {
    const cleanName = firstName.trim();
    const greeting = cleanName ? `Bonjour ${cleanName}, ` : 'Bonjour, ';
    return `${greeting}merci encore pour votre confiance envers ${profile.nomEntreprise} ! Si notre travail vous a plu, un avis Google de 20 secondes nous aide énormément : ${publicUrl}`;
  }, [firstName, profile.nomEntreprise, publicUrl]);

  useEffect(() => {
    let active = true;
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderPersonalizedReviewCanvas(canvas, {
      clientFirstName: firstName,
      businessName: profile.nomEntreprise,
      tradeName: trade.name,
      photoDataUrl,
    }).then((url) => {
      if (active && url) setCanvasPngUrl(url);
    });
    return () => {
      active = false;
    };
  }, [firstName, profile.nomEntreprise, trade.name, photoDataUrl]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const resized = await resizePhotoFileToDataUrl(file, 960);
      setPhotoDataUrl(resized);
      await onSaveDefaultTeamPhoto(resized);
      setPhotoSavedNotice(true);
      setTimeout(() => setPhotoSavedNotice(false), 2600);
    } catch {
      setFormError('Impossible de charger cette image. Essayez une photo JPG ou PNG.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleResetDefaultVisual = async () => {
    setPhotoDataUrl(undefined);
    await onSaveDefaultTeamPhoto('');
  };

  const handleDownloadPng = (pngData?: string, clientName?: string) => {
    const url = pngData || canvasPngUrl;
    if (!url) return;
    const link = document.createElement('a');
    const safeClient = (clientName || firstName || 'client')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    link.href = url;
    link.download = `merci-${safeClient || 'client'}.png`;
    link.click();
  };

  const buildChannelLink = (params: {
    targetChannel: ReviewChannel;
    targetPhone?: string;
    targetEmail?: string;
    text: string;
  }): string => {
    if (params.targetChannel === 'whatsapp') {
      const waDigits = formatWhatsAppDigits(params.targetPhone);
      return waDigits
        ? `https://wa.me/${waDigits}?text=${encodeURIComponent(params.text)}`
        : `https://wa.me/?text=${encodeURIComponent(params.text)}`;
    }
    if (params.targetChannel === 'sms') {
      const cleanPhone = (params.targetPhone || '').replace(/\s+/g, '');
      return `sms:${cleanPhone}?body=${encodeURIComponent(params.text)}`;
    }
    const cleanEmail = (params.targetEmail || '').trim();
    return `mailto:${cleanEmail}?subject=${encodeURIComponent(
      `Votre avis compte pour ${profile.nomEntreprise}`
    )}&body=${encodeURIComponent(params.text)}`;
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(messageText);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 2000);
    } catch {
      // Ignorer si presse-papier bloqué
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setQuotaReached(false);
    setCooldownBlockedMsg(null);

    if (!firstName.trim()) {
      setFormError('Indiquez le prénom du client pour personnaliser l’envoi.');
      return;
    }
    if (channel !== 'email' && !phone.trim() && !email.trim()) {
      setFormError('Indiquez un numéro de téléphone (ou une adresse e-mail).');
      return;
    }
    if (channel === 'email' && !email.trim()) {
      setFormError('Indiquez l’adresse e-mail du client.');
      return;
    }

    setIsSending(true);
    try {
      const res = await sendManualReviewRequestApi(profile.id, {
        firstName: firstName.trim(),
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        channel,
        messageText,
        hasCustomImage: true,
      });

      onDataUpdated(res.customers, res.requests);

      if (res.blocked) {
        setCooldownBlockedMsg(
          res.error ||
            `Ce client a déjà reçu une invitation récemment (délai de protection ${cooldownDays} jours).`
        );
        return;
      }

      setLastSentResult({
        firstName: firstName.trim(),
        channel,
        messageText,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        pngUrl: canvasPngUrl,
      });
    } catch (err) {
      if (err instanceof QuotaExceededError) {
        setQuotaReached(true);
      }
      setFormError(
        err instanceof Error ? err.message : 'Impossible d’enregistrer la demande.'
      );
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Formulaire rapide 10 secondes */}
        <form
          onSubmit={handleSubmit}
          className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-6"
        >
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Envoyer une invitation en 10 secondes
            </h3>
            <p className="mt-1 text-sm text-slate-600">
              Le message et le visuel sont prêts automatiquement avec le prénom du client.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <label
                htmlFor="rev-first-name"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Prénom du client *
              </label>
              <input
                id="rev-first-name"
                type="text"
                value={firstName}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  setCooldownBlockedMsg(null);
                }}
                placeholder="Ex. Karim"
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="rev-phone"
                className="mb-1.5 block text-sm font-semibold text-slate-700"
              >
                Téléphone / WhatsApp
              </label>
              <input
                id="rev-phone"
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  setCooldownBlockedMsg(null);
                }}
                placeholder="06 12 34 56 78"
                className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="rev-email"
              className="mb-1.5 block text-sm font-semibold text-slate-700"
            >
              E-mail du client (optionnel ou si envoi par e-mail)
            </label>
            <input
              id="rev-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setCooldownBlockedMsg(null);
              }}
              placeholder="client@exemple.fr"
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          {/* Canal préféré (WhatsApp mis en avant) */}
          <div>
            <span className="mb-2 block text-sm font-semibold text-slate-700">
              Canal d’envoi préféré
            </span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setChannel('whatsapp')}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-2 text-xs font-bold transition-colors sm:flex-row sm:gap-2 sm:text-sm ${
                  channel === 'whatsapp'
                    ? 'border-[#16A34A] bg-green-50 text-[#16A34A]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span>WhatsApp</span>
              </button>

              <button
                type="button"
                onClick={() => setChannel('sms')}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-2 text-xs font-bold transition-colors sm:flex-row sm:gap-2 sm:text-sm ${
                  channel === 'sms'
                    ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Smartphone className="h-4 w-4 shrink-0" />
                <span>SMS</span>
              </button>

              <button
                type="button"
                onClick={() => setChannel('email')}
                className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl border px-2 py-2 text-xs font-bold transition-colors sm:flex-row sm:gap-2 sm:text-sm ${
                  channel === 'email'
                    ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Mail className="h-4 w-4 shrink-0" />
                <span>E-mail</span>
              </button>
            </div>
          </div>

          {/* Aperçu du message */}
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-500">
                Message prêt à envoyer
              </span>
              <button
                type="button"
                onClick={handleCopyMessage}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50"
              >
                {copiedMsg ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedMsg ? 'Copié' : 'Copier'}
              </button>
            </div>
            <p className="text-sm leading-relaxed text-slate-700">{messageText}</p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#16A34A]" />
            <span>
              Protection anti-répétition active : un même client n’est jamais relancé avant{' '}
              <strong className="font-mono-nums text-slate-700">{cooldownDays} jours</strong>.
            </span>
          </div>

          {formError && (
            <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-medium text-[#EA580C]">
              <span>{formError}</span>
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

          {cooldownBlockedMsg && (
            <div className="flex items-start gap-2.5 rounded-xl border border-orange-300 bg-orange-50 px-4 py-3.5 text-sm font-medium text-[#EA580C]">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{cooldownBlockedMsg}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isSending}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-base font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
          >
            <Send className="h-5 w-5" />
            {isSending ? 'Vérification et enregistrement...' : 'Envoyer la demande'}
          </button>

          {/* Actions immédiates après enregistrement */}
          {lastSentResult && (
            <div className="space-y-3 rounded-xl border border-green-200 bg-green-50 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-[#16A34A]">
                <Check className="h-4 w-4 shrink-0" />
                <span>
                  Demande enregistrée pour {lastSentResult.firstName} !
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <a
                  href={buildChannelLink({
                    targetChannel: lastSentResult.channel,
                    targetPhone: lastSentResult.phone,
                    targetEmail: lastSentResult.email,
                    text: lastSentResult.messageText,
                  })}
                  target={lastSentResult.channel === 'whatsapp' ? '_blank' : undefined}
                  rel={lastSentResult.channel === 'whatsapp' ? 'noopener noreferrer' : undefined}
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-4 text-sm font-bold text-white transition-colors hover:bg-green-700"
                >
                  <ExternalLink className="h-4 w-4 shrink-0" />
                  {lastSentResult.channel === 'whatsapp'
                    ? 'Ouvrir dans WhatsApp avec le message prêt'
                    : lastSentResult.channel === 'sms'
                      ? 'Ouvrir dans Messages (SMS)'
                      : 'Ouvrir dans ma messagerie'}
                </a>

                <button
                  type="button"
                  onClick={() =>
                    handleDownloadPng(lastSentResult.pngUrl, lastSentResult.firstName)
                  }
                  className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
                  Télécharger l’image PNG
                </button>
              </div>
            </div>
          )}
        </form>

        {/* Bloc Photo personnalisée HTML5 Canvas */}
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                Photo personnalisée de remerciement
              </h3>
              <p className="mt-0.5 text-sm text-slate-600">
                Joignez ce visuel sur WhatsApp pour doubler le taux de réponse client.
              </p>
            </div>
            {photoSavedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[#16A34A]">
                <Check className="h-3.5 w-3.5" />
                Photo enregistrée par défaut
              </span>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
            <canvas
              ref={canvasRef}
              className="block h-auto w-full"
              aria-label="Aperçu de la photo personnalisée avec le prénom du client"
            />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handlePhotoUpload}
            className="hidden"
          />

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Camera className="h-4 w-4 text-[#1D4ED8]" />
              {photoDataUrl ? 'Changer ma photo équipe / atelier' : 'Importer ma photo équipe / atelier'}
            </button>

            <button
              type="button"
              onClick={() => handleDownloadPng()}
              disabled={!canvasPngUrl}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Télécharger l’image PNG
            </button>
          </div>

          {photoDataUrl && (
            <button
              type="button"
              onClick={handleResetDefaultVisual}
              className="inline-flex min-h-[38px] items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Revenir au visuel pro par défaut
            </button>
          )}
        </div>
      </div>

      {/* Historique récent des demandes */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 className="text-base font-bold text-slate-900">
            Dernières invitations enregistrées ({requests.length})
          </h3>
          <span className="text-xs text-slate-500">
            Historique sécurisé pour éviter les relances en double
          </span>
        </div>

        {requests.length === 0 ? (
          <p className="py-5 text-sm text-slate-500">
            Aucune invitation envoyée pour l’instant. Saisissez le prénom d’un client ci-dessus pour démarrer.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {requests.slice(0, 6).map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
              >
                <div>
                  <span className="font-bold text-slate-900">{req.firstName}</span>
                  <span className="mx-2 text-slate-300">·</span>
                  <span className="text-slate-600">
                    {req.phone || req.email || 'Contact direct'}
                  </span>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-semibold uppercase text-[#1D4ED8]">
                    {req.channel}
                  </span>
                  <span className="text-slate-400">
                    {new Date(req.createdAt).toLocaleDateString('fr-FR')}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
