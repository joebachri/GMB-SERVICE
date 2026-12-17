import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  MessageCircle,
  Phone,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { getTradeById } from '../data/trades';
import {
  fetchMiniSiteWorkspaceApi,
  generateMiniSiteAiApi,
  updateMiniSiteApi,
  updateQuoteLeadStatusApi,
} from '../lib/api';
import { resizePhotoFileToDataUrl } from '../lib/reviewImageCanvas';
import {
  buildPublicMiniSiteUrl,
  formatWhatsAppDigits,
  slugifyBusinessName,
} from '../lib/urlSafety';
import type {
  BusinessProfile,
  MiniSiteConfig,
  MiniSiteThemeStyle,
  QuoteLead,
  RoiSummary,
  Trade,
} from '../types';

interface MiniSiteViewProps {
  profile: BusinessProfile;
  customTrades: Trade[];
  onOpenPublicMiniSite: (slug: string) => void;
  onRoiSynced?: (summary: RoiSummary) => void;
}

const THEME_OPTIONS: Array<{
  id: MiniSiteThemeStyle;
  label: string;
  desc: string;
}> = [
  { id: 'artisan_pro', label: 'Artisan Pro', desc: 'En-tête coloré fort contraste' },
  { id: 'atelier_moderne', label: 'Atelier Moderne', desc: 'Bandeau sombre élégant' },
  { id: 'epure', label: 'Épuré', desc: 'Fond blanc clair et net' },
];

const COLOR_PRESETS = ['#1D4ED8', '#16A34A', '#0F172A', '#EA580C'];

export const MiniSiteView: React.FC<MiniSiteViewProps> = ({
  profile,
  customTrades,
  onOpenPublicMiniSite,
  onRoiSynced,
}) => {
  const trade = getTradeById(profile.metierId, customTrades);
  const fallbackSlug = profile.slug || slugifyBusinessName(profile.nomEntreprise);

  const [slug, setSlug] = useState(fallbackSlug);
  const [site, setSite] = useState<MiniSiteConfig | null>(null);
  const [jsonLd, setJsonLd] = useState<Record<string, unknown>>({});
  const [llmsTxt, setLlmsTxt] = useState('');
  const [roi, setRoi] = useState<RoiSummary>({
    monthViews: 0,
    callClicks: 0,
    whatsappClicks: 0,
    quoteCount: 0,
    totalContacts: 0,
    newLeadsCount: 0,
    leads: [],
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showTechCode, setShowTechCode] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const loadWorkspace = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchMiniSiteWorkspaceApi(profile.id);
      setSite(data.site);
      setSlug(data.slug || fallbackSlug);
      setJsonLd(data.jsonLd);
      setLlmsTxt(data.llmsTxt);
      setRoi(data.roiSummary);
      onRoiSynced?.(data.roiSummary);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de charger votre Mini-Site.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [profile.id, fallbackSlug, onRoiSynced]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const copyWithFeedback = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignorer si presse-papier indisponible
    }
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2200);
  };

  const handleGenerateAi = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setIsGenerating(true);
    try {
      const res = await generateMiniSiteAiApi(profile.id);
      setSite(res.site);
      setJsonLd(res.jsonLd);
      setLlmsTxt(res.llmsTxt);
      setStatusMsg(
        res.usedGemini
          ? 'Mini-Site généré avec l’IA ! Relisez les prestations et cliquez sur Enregistrer.'
          : 'Textes, 5 prestations et 4 questions/réponses générés sur mesure pour votre métier.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de générer le Mini-Site pour le moment.'
      );
    } finally {
      setIsGenerating(false);
    }
  };

  const handleTogglePublished = async () => {
    if (!site) return;
    const nextPublished = !site.isPublished;
    setSite({ ...site, isPublished: nextPublished });
    try {
      const res = await updateMiniSiteApi(profile.id, { isPublished: nextPublished });
      setSite(res.site);
      setJsonLd(res.jsonLd);
      setLlmsTxt(res.llmsTxt);
      setStatusMsg(
        nextPublished ? 'Votre Mini-Site est maintenant en ligne !' : 'Mini-Site mis hors ligne.'
      );
    } catch (err) {
      setSite(site);
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors du changement de statut.');
    }
  };

  const handleSaveSite = async () => {
    if (!site) return;
    setIsSaving(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await updateMiniSiteApi(profile.id, {
        isPublished: site.isPublished,
        themeStyle: site.themeStyle,
        primaryColor: site.primaryColor,
        headline: site.headline,
        aboutText: site.aboutText,
        services: site.services,
        serviceAreasText: site.serviceAreasText,
        gallery: site.gallery,
        faq: site.faq,
      });
      setSite(res.site);
      setJsonLd(res.jsonLd);
      setLlmsTxt(res.llmsTxt);
      setStatusMsg('Modifications enregistrées et publiées sur votre Mini-Site !');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddGalleryPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !site) return;
    try {
      const resized = await resizePhotoFileToDataUrl(file, 960);
      setSite({
        ...site,
        gallery: [
          ...site.gallery,
          {
            id: `gal-${Date.now()}`,
            imageData: resized,
            caption: `${trade.name} · ${profile.ville}`,
          },
        ],
      });
    } catch {
      setErrorMsg('Impossible de charger cette photo.');
    } finally {
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleMarkLeadContacted = async (lead: QuoteLead) => {
    const nextStatus = lead.status === 'new' ? 'contacted' : 'new';
    try {
      const res = await updateQuoteLeadStatusApi(lead.id, nextStatus);
      setRoi(res.roiSummary);
      onRoiSynced?.(res.roiSummary);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Impossible de mettre à jour cette demande.'
      );
    }
  };

  const publicUrl = buildPublicMiniSiteUrl(slug, false);
  const googleUtmUrl = buildPublicMiniSiteUrl(slug, true);

  if (isLoading || !site) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
        <Loader2 className="h-5 w-5 animate-spin text-[#1D4ED8]" />
        <span>Chargement de votre Mini-Site et de vos statistiques...</span>
      </div>
    );
  }

  const jsonLdScriptString = `<script type="application/ld+json">\n${JSON.stringify(
    jsonLd,
    null,
    2
  )}\n</script>`;

  return (
    <div className="space-y-6">
      {/* Bandeau supérieur : Actions 1-clic, En ligne/Hors ligne & Liens */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold text-slate-900">
                Mon Mini-Site Vitrine (1 page)
              </h2>
              <span
                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                  site.isPublished
                    ? 'bg-green-50 text-[#16A34A]'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {site.isPublished ? 'Site en ligne' : 'Hors ligne'}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-600">
              Optimisé pour convertir vos visites Google et vos recherches sur ChatGPT / Gemini en appels et demandes de devis.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleTogglePublished}
              className={`min-h-[46px] rounded-xl border px-4 text-xs font-bold transition-colors sm:text-sm ${
                site.isPublished
                  ? 'border-[#16A34A] bg-green-50 text-[#16A34A] hover:bg-green-100'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {site.isPublished ? 'Site en ligne (Passer hors ligne)' : 'Mettre le site en ligne'}
            </button>

            <button
              type="button"
              onClick={handleGenerateAi}
              disabled={isGenerating}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#1D4ED8] px-5 text-sm font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Rédaction IA en cours...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Générer / Améliorer mon Mini-Site avec l’IA
                </>
              )}
            </button>
          </div>
        </div>

        {/* Lien public + Lien spécial fiche Google */}
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
            <p className="text-xs font-semibold text-slate-500">
              Adresse publique de votre Mini-Site
            </p>
            <p className="mt-1 truncate font-mono text-sm font-bold text-[#1D4ED8]">
              /site/{slug}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpenPublicMiniSite(slug)}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#1D4ED8] px-4 text-xs font-bold text-white hover:bg-blue-800"
              >
                <ExternalLink className="h-4 w-4" />
                Ouvrir mon site
              </button>
              <button
                type="button"
                onClick={() => copyWithFeedback('public-url', publicUrl)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {copiedKey === 'public-url' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                    Lien copié !
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copier le lien
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
            <p className="text-xs font-semibold text-[#1D4ED8]">
              Lien spécial à coller sur votre fiche Google (avec suivi des clics)
            </p>
            <p className="mt-1 truncate font-mono text-xs text-slate-600">
              {googleUtmUrl}
            </p>
            <button
              type="button"
              onClick={() => copyWithFeedback('google-utm', googleUtmUrl)}
              className="mt-3 inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-[#1D4ED8] bg-white px-4 text-xs font-bold text-[#1D4ED8] hover:bg-blue-50"
            >
              {copiedKey === 'google-utm' ? (
                <>
                  <Check className="h-4 w-4 text-[#16A34A]" />
                  Lien spécial fiche Google copié !
                </>
              ) : (
                <>
                  <Globe className="h-4 w-4" />
                  Copier le lien spécial fiche Google (avec suivi des clics)
                </>
              )}
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-semibold text-[#EA580C]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {statusMsg && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-[#16A34A]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}
      </section>

      {/* Bloc ROI & Demandes de devis reçues */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              Vos demandes de devis & clics reçus (30 derniers jours)
            </h3>
            <p className="text-sm text-slate-500">
              Chaque visite, appel et message WhatsApp depuis votre Mini-Site est mesuré ici.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
            <p className="text-xs font-semibold text-slate-500">Visites du site</p>
            <p className="font-mono-nums mt-1 text-2xl font-extrabold text-slate-900">
              {roi.monthViews}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
            <p className="text-xs font-semibold text-slate-500">Clics Appeler</p>
            <p className="font-mono-nums mt-1 text-2xl font-extrabold text-[#16A34A]">
              {roi.callClicks}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
            <p className="text-xs font-semibold text-slate-500">Clics WhatsApp</p>
            <p className="font-mono-nums mt-1 text-2xl font-extrabold text-[#1D4ED8]">
              {roi.whatsappClicks}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-4">
            <p className="text-xs font-semibold text-slate-500">Demandes de devis</p>
            <p className="font-mono-nums mt-1 text-2xl font-extrabold text-[#EA580C]">
              {roi.quoteCount}
            </p>
          </div>
        </div>

        {/* Liste des leads / demandes de devis */}
        <div className="mt-5 divide-y divide-slate-100 border-t border-slate-100">
          {roi.leads.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Aucune demande de devis reçue pour l’instant. Ouvrez votre Mini-Site pour tester le formulaire !
            </p>
          ) : (
            roi.leads.map((lead) => {
              const digits = formatWhatsAppDigits(lead.clientPhone);
              const waLeadHref = digits
                ? `https://wa.me/${digits}?text=${encodeURIComponent(
                    `Bonjour ${lead.clientName}, suite à votre demande sur le site de ${profile.nomEntreprise}, comment pouvons-nous vous aider ?`
                  )}`
                : undefined;

              return (
                <div
                  key={lead.id}
                  className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {lead.clientName}
                      </span>
                      <span className="font-mono-nums text-xs font-semibold text-slate-600">
                        {lead.clientPhone}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                          lead.status === 'new'
                            ? 'bg-orange-50 text-[#EA580C]'
                            : 'bg-green-50 text-[#16A34A]'
                        }`}
                      >
                        {lead.status === 'new' ? 'Nouvelle demande' : 'Contacté'}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700">
                      {lead.description || 'Souhaite être rappelé pour un devis.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <a
                      href={`tel:${lead.clientPhone.replace(/\s+/g, '')}`}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#16A34A] px-3 text-xs font-bold text-white hover:bg-green-700"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      Rappeler
                    </a>
                    {waLeadHref && (
                      <a
                        href={waLeadHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50"
                      >
                        <MessageCircle className="h-3.5 w-3.5 text-[#16A34A]" />
                        WhatsApp
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleMarkLeadContacted(lead)}
                      className="inline-flex min-h-[38px] items-center rounded-lg border border-slate-200 bg-[#F8FAFC] px-3 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      {lead.status === 'new' ? 'Marquer contacté' : 'Remettre à traiter'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Éditeur en cartes simples */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Identité, présentation, zone, style */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-6">
          <h3 className="text-lg font-bold text-slate-900">
            Textes, zone d’intervention & style
          </h3>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600">
              Titre d’accroche en haut du site
            </label>
            <input
              type="text"
              value={site.headline}
              onChange={(e) => setSite({ ...site, headline: e.target.value })}
              className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm font-semibold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600">
              Texte de présentation (« À propos »)
            </label>
            <textarea
              rows={4}
              value={site.aboutText}
              onChange={(e) => setSite({ ...site, aboutText: e.target.value })}
              className="w-full rounded-xl border border-slate-300 p-3.5 text-sm leading-relaxed text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-600">
              Villes & zone d’intervention affichées
            </label>
            <input
              type="text"
              value={site.serviceAreasText}
              onChange={(e) => setSite({ ...site, serviceAreasText: e.target.value })}
              className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          {/* Style visuel */}
          <div>
            <p className="mb-2 text-xs font-semibold text-slate-600">Style du Mini-Site</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {THEME_OPTIONS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSite({ ...site, themeStyle: t.id })}
                  className={`rounded-xl border p-3 text-left transition-colors ${
                    site.themeStyle === t.id
                      ? 'border-[#1D4ED8] bg-blue-50/70'
                      : 'border-slate-200 bg-[#F8FAFC] hover:border-slate-300'
                  }`}
                >
                  <span className="block text-xs font-bold text-slate-900">{t.label}</span>
                  <span className="mt-0.5 block text-[11px] text-slate-500">{t.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Couleur principale */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs font-semibold text-slate-600">Couleur principale :</span>
            <div className="flex items-center gap-2">
              {COLOR_PRESETS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  aria-label={`Choisir la couleur ${hex}`}
                  onClick={() => setSite({ ...site, primaryColor: hex })}
                  className={`h-8 w-8 rounded-full border-2 transition-transform ${
                    site.primaryColor === hex
                      ? 'scale-110 border-slate-900'
                      : 'border-white shadow-sm'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
              <input
                type="color"
                aria-label="Couleur personnalisée"
                value={site.primaryColor}
                onChange={(e) => setSite({ ...site, primaryColor: e.target.value })}
                className="h-8 w-10 cursor-pointer rounded-lg border border-slate-200 bg-white p-0.5"
              />
            </div>
          </div>
        </section>

        {/* Galerie photos + Prestations */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900">
              Prestations ({site.services.length})
            </h3>
            <button
              type="button"
              onClick={() =>
                setSite({
                  ...site,
                  services: [
                    ...site.services,
                    {
                      id: `srv-${Date.now()}`,
                      title: 'Nouvelle prestation',
                      description: '',
                      priceHint: 'Sur devis',
                    },
                  ],
                })
              }
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#1D4ED8] px-3 text-xs font-bold text-[#1D4ED8] hover:bg-blue-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter
            </button>
          </div>

          <div className="space-y-2.5">
            {site.services.map((srv, idx) => (
              <div
                key={srv.id}
                className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={srv.title}
                    onChange={(e) => {
                      const next = [...site.services];
                      next[idx] = { ...srv, title: e.target.value };
                      setSite({ ...site, services: next });
                    }}
                    placeholder="Nom de la prestation"
                    className="min-h-[38px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={srv.priceHint || ''}
                    onChange={(e) => {
                      const next = [...site.services];
                      next[idx] = { ...srv, priceHint: e.target.value };
                      setSite({ ...site, services: next });
                    }}
                    placeholder="Tarif / Devis"
                    className="min-h-[38px] w-28 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-700 focus:border-[#1D4ED8] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Supprimer cette prestation"
                    onClick={() =>
                      setSite({
                        ...site,
                        services: site.services.filter((s) => s.id !== srv.id),
                      })
                    }
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <input
                  type="text"
                  value={srv.description || ''}
                  onChange={(e) => {
                    const next = [...site.services];
                    next[idx] = { ...srv, description: e.target.value };
                    setSite({ ...site, services: next });
                  }}
                  placeholder="Courte description rassurante..."
                  className="mt-2 min-h-[36px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-600 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            ))}
          </div>
        </section>

        {/* Galerie photos */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900">
              Galerie photos ({site.gallery.length})
            </h3>
            <input
              ref={photoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleAddGalleryPhoto}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => photoInputRef.current?.click()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Camera className="h-3.5 w-3.5 text-[#1D4ED8]" />
              Ajouter une photo
            </button>
          </div>

          {site.gallery.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] p-5 text-center text-xs text-slate-500">
              Aucune photo ajoutée. Ajoutez 2 ou 3 photos de chantier ou du salon pour rassurer vos clients.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {site.gallery.map((g) => (
                <div
                  key={g.id}
                  className="relative overflow-hidden rounded-xl border border-slate-200 bg-[#F8FAFC]"
                >
                  <img
                    src={g.imageData}
                    alt={g.caption || 'Réalisation'}
                    className="h-28 w-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label="Retirer la photo"
                    onClick={() =>
                      setSite({
                        ...site,
                        gallery: site.gallery.filter((item) => item.id !== g.id),
                      })
                    }
                    className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900/70 text-white hover:bg-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Questions / Réponses (FAQ) */}
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-slate-900">
              Questions fréquentes ({site.faq.length})
            </h3>
            <button
              type="button"
              onClick={() =>
                setSite({
                  ...site,
                  faq: [
                    ...site.faq,
                    {
                      id: `faq-${Date.now()}`,
                      question: 'Nouvelle question client ?',
                      answer: 'Votre réponse claire ici.',
                    },
                  ],
                })
              }
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#1D4ED8] px-3 text-xs font-bold text-[#1D4ED8] hover:bg-blue-50"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter
            </button>
          </div>

          <div className="space-y-3">
            {site.faq.map((item, idx) => (
              <div
                key={item.id}
                className="space-y-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={item.question}
                    onChange={(e) => {
                      const next = [...site.faq];
                      next[idx] = { ...item, question: e.target.value };
                      setSite({ ...site, faq: next });
                    }}
                    className="min-h-[38px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Supprimer cette question"
                    onClick={() =>
                      setSite({
                        ...site,
                        faq: site.faq.filter((f) => f.id !== item.id),
                      })
                    }
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={item.answer}
                  onChange={(e) => {
                    const next = [...site.faq];
                    next[idx] = { ...item, answer: e.target.value };
                    setSite({ ...site, faq: next });
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white p-2.5 text-xs text-slate-700 focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Bouton d'enregistrement global */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:px-6">
        <p className="text-xs text-slate-600 sm:text-sm">
          Pensez à enregistrer après vos modifications pour mettre à jour votre page publique et les informations lues par Google & les IA.
        </p>
        <button
          type="button"
          onClick={handleSaveSite}
          disabled={isSaving}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#16A34A] px-6 text-sm font-bold text-white transition-colors hover:bg-green-700 disabled:opacity-60"
        >
          {isSaving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Enregistrement...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              Enregistrer mon Mini-Site
            </>
          )}
        </button>
      </div>

      {/* Bloc repliable pour ceux qui ont déjà un autre site web */}
      <section className="rounded-2xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => setShowTechCode((prev) => !prev)}
          className="flex min-h-[60px] w-full items-center justify-between gap-4 px-5 py-4 text-left sm:px-6"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Code2 className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 sm:text-base">
                Vous avez déjà un autre site web ?
              </h3>
              <p className="text-xs text-slate-500">
                Pour ceux qui ont déjà un site web : code prêt à copier pour Google & ChatGPT
              </p>
            </div>
          </div>
          {showTechCode ? (
            <ChevronUp className="h-5 w-5 shrink-0 text-slate-500" />
          ) : (
            <ChevronDown className="h-5 w-5 shrink-0 text-slate-500" />
          )}
        </button>

        {showTechCode && (
          <div className="space-y-5 border-t border-slate-100 p-5 sm:p-6">
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-800">
                  1. Fiche structurée pour Google (JSON-LD à coller dans l’en-tête de votre site)
                </p>
                <button
                  type="button"
                  onClick={() => copyWithFeedback('jsonld', jsonLdScriptString)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-[#1D4ED8] hover:bg-blue-50"
                >
                  {copiedKey === 'jsonld' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                      Code copié !
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copier le code JSON-LD
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-56 overflow-auto rounded-xl border border-slate-200 bg-slate-900 p-3.5 text-[11px] leading-relaxed text-slate-100">
                <code>{jsonLdScriptString}</code>
              </pre>
            </div>

            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-800">
                  2. Fichier de présentation pour ChatGPT / Gemini / Perplexity (llms.txt · actif automatiquement sur{' '}
                  <a
                    href={`/site/${encodeURIComponent(slug)}/llms.txt`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#1D4ED8] underline"
                  >
                    /site/{slug}/llms.txt
                  </a>
                  )
                </p>
                <button
                  type="button"
                  onClick={() => copyWithFeedback('llmstxt', llmsTxt)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-[#1D4ED8] hover:bg-blue-50"
                >
                  {copiedKey === 'llmstxt' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                      Texte copié !
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copier le contenu llms.txt
                    </>
                  )}
                </button>
              </div>
              <pre className="max-h-56 overflow-auto rounded-xl border border-slate-200 bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-slate-800">
                <code>{llmsTxt}</code>
              </pre>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
