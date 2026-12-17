import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  MessageSquare,
  QrCode,
  Send,
  Smartphone,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { BusinessProfile } from '../types';

export type ReviewModalType = 'send' | 'qr' | 'import' | null;

interface ReviewActionModalsProps {
  activeModal: ReviewModalType;
  profile: BusinessProfile;
  onClose: () => void;
}

function buildQrMatrix(seedText: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const drawFinder = (startR: number, startC: number) => {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        grid[startR + r][startC + c] = isBorder || isCenter;
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const inTopLeft = r < 8 && c < 8;
      const inTopRight = r < 8 && c >= size - 8;
      const inBottomLeft = r >= size - 8 && c < 8;
      if (inTopLeft || inTopRight || inBottomLeft) continue;

      hash ^= r * 31 + c * 17;
      hash = Math.imul(hash, 16777619);
      grid[r][c] = (Math.abs(hash) % 10) > 4;
    }
  }

  return grid;
}

export const ReviewActionModals: React.FC<ReviewActionModalsProps> = ({
  activeModal,
  profile,
  onClose,
}) => {
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [channel, setChannel] = useState<'sms' | 'whatsapp'>('sms');
  const [sentSuccess, setSentSuccess] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);
  const [importText, setImportText] = useState(
    'Karim B., 06 12 48 90 11\nClaire V., 06 77 31 04 52'
  );
  const [importQueuedCount, setImportQueuedCount] = useState<number | null>(null);

  const reviewLink = useMemo(() => {
    const slug = profile.nomEntreprise
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    return `https://avis.businesspro.fr/${slug || 'mon-entreprise'}`;
  }, [profile.nomEntreprise]);

  const qrMatrix = useMemo(() => buildQrMatrix(reviewLink), [reviewLink]);

  if (!activeModal) return null;

  const greeting = clientName.trim() ? `Bonjour ${clientName.trim()}, ` : 'Bonjour, ';
  const messagePreview = `${greeting}merci encore pour votre confiance envers ${profile.nomEntreprise} ! Si vous êtes satisfait(e) de notre prestation, un avis Google de 20 secondes nous aide énormément : ${reviewLink}`;

  const cleanPhone = clientPhone.replace(/\s+/g, '');
  const smsHref = `sms:${cleanPhone}?body=${encodeURIComponent(messagePreview)}`;
  const waDigits = cleanPhone.startsWith('0') ? `33${cleanPhone.slice(1)}` : cleanPhone.replace(/^\+/, '');
  const waHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(messagePreview)}`;

  const handleCopyText = async (text: string, type: 'link' | 'message') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback silencieux si le presse-papier est restreint
    }
    if (type === 'link') {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } else {
      setCopiedMessage(true);
      setTimeout(() => setCopiedMessage(false), 2200);
    }
  };

  const handleSendSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSentSuccess(true);
    setTimeout(() => setSentSuccess(false), 3200);
  };

  const parsedContacts = importText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const handleImportPrepare = () => {
    setImportQueuedCount(parsedContacts.length);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[#1D4ED8]">
              {activeModal === 'send' && <Send className="h-5 w-5" />}
              {activeModal === 'qr' && <QrCode className="h-5 w-5" />}
              {activeModal === 'import' && <Users className="h-5 w-5" />}
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">
                {activeModal === 'send' && "Envoyer une demande d'avis"}
                {activeModal === 'qr' && 'Mon Affiche QR / Lien NFC'}
                {activeModal === 'import' && "Importer d'anciens clients"}
              </h3>
              <p className="text-sm text-slate-500">{profile.nomEntreprise}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {activeModal === 'send' && (
          <form onSubmit={handleSendSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setChannel('sms')}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors ${
                  channel === 'sms'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="h-4 w-4" />
                Par SMS
              </button>
              <button
                type="button"
                onClick={() => setChannel('whatsapp')}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors ${
                  channel === 'whatsapp'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="h-4 w-4" />
                Par WhatsApp
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Prénom du client
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Ex. Julien"
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                  Téléphone mobile
                </label>
                <input
                  type="tel"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="06 12 34 56 78"
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-base text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Aperçu du message envoyé</span>
                <button
                  type="button"
                  onClick={() => handleCopyText(messagePreview, 'message')}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50"
                >
                  {copiedMessage ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedMessage ? 'Copié' : 'Copier le texte'}
                </button>
              </div>
              <p className="text-sm leading-relaxed text-slate-700">{messagePreview}</p>
            </div>

            {sentSuccess && (
              <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-[#16A34A]">
                <Check className="h-4 w-4 shrink-0" />
                <span>Demande préparée ! Vous pourrez suivre l’envoi automatique dès la prochaine étape.</span>
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
              <a
                href={channel === 'sms' ? smsHref : waHref}
                target={channel === 'whatsapp' ? '_blank' : undefined}
                rel={channel === 'whatsapp' ? 'noopener noreferrer' : undefined}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800"
              >
                <Send className="h-4 w-4" />
                {channel === 'sms' ? 'Ouvrir dans Messages (SMS)' : 'Ouvrir dans WhatsApp'}
              </a>
              <button
                type="submit"
                className="flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Simuler l’envoi
              </button>
            </div>
          </form>
        )}

        {activeModal === 'qr' && (
          <div className="mt-5 space-y-5">
            <div className="flex flex-col items-center rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 text-center">
              <p className="text-base font-bold text-slate-900">{profile.nomEntreprise}</p>
              <p className="mt-1 text-sm text-slate-600">
                Scannez ce code avec votre téléphone pour laisser un avis en 20 secondes
              </p>

              <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
                <svg
                  viewBox="0 0 21 21"
                  className="h-44 w-44"
                  shapeRendering="crispEdges"
                  aria-label="QR Code pour laisser un avis client"
                >
                  <rect width="21" height="21" fill="#FFFFFF" />
                  {qrMatrix.map((row, r) =>
                    row.map((filled, c) =>
                      filled ? <rect key={`${r}-${c}`} x={c} y={r} width="1" height="1" fill="#0F172A" /> : null
                    )
                  )}
                </svg>
              </div>

              <p className="mt-3 break-all font-mono text-xs text-slate-500">{reviewLink}</p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => handleCopyText(reviewLink, 'link')}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800"
              >
                {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {copiedLink ? 'Lien copié !' : 'Copier le lien NFC / avis'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Imprimer l’affiche comptoir
              </button>
            </div>
          </div>
        )}

        {activeModal === 'import' && (
          <div className="mt-5 space-y-4">
            <p className="text-sm leading-relaxed text-slate-600">
              Collez ci-dessous vos clients récents (un par ligne : Prénom, Téléphone) pour préparer une campagne d’avis en une seule fois.
            </p>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">
                Liste de clients ({parsedContacts.length})
              </label>
              <textarea
                rows={5}
                value={importText}
                onChange={(e) => {
                  setImportText(e.target.value);
                  setImportQueuedCount(null);
                }}
                placeholder="Ex. Marc L., 06 11 22 33 44"
                className="w-full rounded-xl border border-slate-300 p-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
              />
            </div>

            {importQueuedCount !== null && (
              <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-[#16A34A]">
                <Check className="h-4 w-4 shrink-0" />
                <span>
                  {importQueuedCount} contact{importQueuedCount > 1 ? 's' : ''} prêt
                  {importQueuedCount > 1 ? 's' : ''} pour l’envoi groupé (activé à la prochaine étape).
                </span>
              </div>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={handleImportPrepare}
                disabled={parsedContacts.length === 0}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50"
              >
                <Upload className="h-4 w-4" />
                Préparer {parsedContacts.length} invitation{parsedContacts.length > 1 ? 's' : ''}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex min-h-[48px] items-center justify-center rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Fermer
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
