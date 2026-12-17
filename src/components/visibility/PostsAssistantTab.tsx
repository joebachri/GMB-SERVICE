import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Info,
  Loader2,
  MessageCircle,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  analyzePhotoOrWeeklyPostApi,
  fetchGooglePostsApi,
  updateGooglePostApi,
} from '../../lib/api';
import { resizePhotoFileToDataUrl } from '../../lib/reviewImageCanvas';
import type {
  BusinessProfile,
  GooglePostDraft,
  GooglePostSource,
  Trade,
} from '../../types';

interface PostsAssistantTabProps {
  profile: BusinessProfile;
  trade: Trade;
  onPostsSynced?: (posts: GooglePostDraft[]) => void;
}

const SOURCE_LABELS: Record<GooglePostSource, string> = {
  whatsapp_photo: 'Photo reçue par WhatsApp',
  manual_upload: 'Photo téléversée',
  ai_weekly: 'Actualité de la semaine (IA)',
};

function createDemoCraftPhotoDataUrl(businessName: string, tradeName: string, city: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 480;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const grad = ctx.createLinearGradient(0, 0, 720, 480);
  grad.addColorStop(0, '#1E3A8A');
  grad.addColorStop(1, '#1D4ED8');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 720, 480);

  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(48, 48, 624, 384);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('Photo chantier / réalisation reçue', 80, 140);

  ctx.fillStyle = '#DBEAFE';
  ctx.font = '600 22px "DM Sans", system-ui, sans-serif';
  ctx.fillText(businessName.slice(0, 34), 80, 210);
  ctx.fillText(`${tradeName} · ${city}`, 80, 250);

  ctx.fillStyle = '#16A34A';
  ctx.fillRect(80, 310, 250, 44);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 16px "DM Sans", system-ui, sans-serif';
  ctx.fillText('Lumière naturelle · Prête', 102, 338);

  return canvas.toDataURL('image/jpeg', 0.85);
}

export const PostsAssistantTab: React.FC<PostsAssistantTabProps> = ({
  profile,
  trade,
  onPostsSynced,
}) => {
  const [posts, setPosts] = useState<GooglePostDraft[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationLabel, setGenerationLabel] = useState('');
  const [noteHint, setNoteHint] = useState('');
  const [editsById, setEditsById] = useState<
    Record<string, { title: string; caption: string }>
  >({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadPosts = useCallback(async () => {
    setIsLoading(true);
    try {
      const list = await fetchGooglePostsApi(profile.id);
      setPosts(list);
      onPostsSynced?.(list);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de charger vos photos et actualités.'
      );
    } finally {
      setIsLoading(false);
    }
  }, [profile.id, onPostsSynced]);

  useEffect(() => {
    void loadPosts();
  }, [loadPosts]);

  const handleAnalyzePhotoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusNotice(null);
    setIsGenerating(true);
    setGenerationLabel('Analyse de votre photo et rédaction en cours...');

    try {
      const resized = await resizePhotoFileToDataUrl(file, 960);
      const res = await analyzePhotoOrWeeklyPostApi({
        businessId: profile.id,
        source: 'manual_upload',
        imageData: resized,
        noteHint: noteHint.trim() || undefined,
      });
      setPosts(res.posts);
      onPostsSynced?.(res.posts);
      setNoteHint('');
      setStatusNotice(
        `Photo notée ${res.post.qualityScore}/10 ! Vous pouvez ajuster le titre et la légende ci-dessous.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de l’analyse de la photo.'
      );
    } finally {
      setIsGenerating(false);
      setGenerationLabel('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSimulateWhatsAppPhoto = async () => {
    setErrorMsg(null);
    setStatusNotice(null);
    setIsGenerating(true);
    setGenerationLabel('Simulation de réception WhatsApp & notation IA...');

    try {
      const samplePhoto = createDemoCraftPhotoDataUrl(
        profile.nomEntreprise,
        trade.name,
        profile.ville
      );
      const res = await analyzePhotoOrWeeklyPostApi({
        businessId: profile.id,
        source: 'whatsapp_photo',
        imageData: samplePhoto || undefined,
        noteHint:
          noteHint.trim() ||
          `Réalisation récente de ${trade.name.toLowerCase()} envoyée par WhatsApp`,
      });
      setPosts(res.posts);
      onPostsSynced?.(res.posts);
      setNoteHint('');
      setStatusNotice(
        `Photo WhatsApp reçue et notée ${res.post.qualityScore}/10 ! Prête à être validée.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de simuler la réception WhatsApp.'
      );
    } finally {
      setIsGenerating(false);
      setGenerationLabel('');
    }
  };

  const handleGenerateWeeklyAi = async () => {
    setErrorMsg(null);
    setStatusNotice(null);
    setIsGenerating(true);
    setGenerationLabel('Rédaction de votre actualité de la semaine...');

    try {
      const res = await analyzePhotoOrWeeklyPostApi({
        businessId: profile.id,
        source: 'ai_weekly',
        noteHint: noteHint.trim() || undefined,
      });
      setPosts(res.posts);
      onPostsSynced?.(res.posts);
      setNoteHint('');
      setStatusNotice('Actualité de la semaine prête ! Relisez-la puis validez-la en 1 clic.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de générer l’actualité de la semaine.'
      );
    } finally {
      setIsGenerating(false);
      setGenerationLabel('');
    }
  };

  const getDraftValues = (post: GooglePostDraft) => {
    return editsById[post.id] ?? { title: post.title, caption: post.caption };
  };

  const handleUpdateField = (
    post: GooglePostDraft,
    field: 'title' | 'caption',
    value: string
  ) => {
    const current = getDraftValues(post);
    setEditsById((prev) => ({
      ...prev,
      [post.id]: {
        ...current,
        [field]: value,
      },
    }));
  };

  const handleSchedule = async (post: GooglePostDraft) => {
    const values = getDraftValues(post);
    setSavingId(post.id);
    setErrorMsg(null);
    try {
      const nextDay = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const res = await updateGooglePostApi(profile.id, post.id, {
        title: values.title,
        caption: values.caption,
        status: 'scheduled',
        scheduledFor: nextDay,
      });
      setPosts(res.posts);
      onPostsSynced?.(res.posts);
      setStatusNotice(`« ${res.post.title} » validée et planifiée pour cette semaine.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la planification.'
      );
    } finally {
      setSavingId(null);
    }
  };

  const handlePublishAndCopy = async (post: GooglePostDraft) => {
    const values = getDraftValues(post);
    setSavingId(post.id);
    setErrorMsg(null);
    try {
      const fullText = `${values.title}\n\n${values.caption}`;
      try {
        await navigator.clipboard.writeText(fullText);
        setCopiedId(post.id);
        setTimeout(() => setCopiedId(null), 2500);
      } catch {
        // Presse-papier indisponible
      }

      const res = await updateGooglePostApi(profile.id, post.id, {
        title: values.title,
        caption: values.caption,
        status: 'published',
      });
      setPosts(res.posts);
      onPostsSynced?.(res.posts);
      setStatusNotice(
        'Texte copié dans votre presse-papier ! Collez-le sur votre fiche Google pour publier immédiatement.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la publication.'
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleDownloadImage = (post: GooglePostDraft) => {
    if (!post.imageData) return;
    const a = document.createElement('a');
    a.href = post.imageData;
    a.download = `photo-google-${post.id}.jpg`;
    a.click();
  };

  return (
    <div className="space-y-6">
      {/* Mention claire sur la publication Google */}
      <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-xs leading-relaxed text-slate-700 sm:text-sm">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-[#1D4ED8]" />
        <p>
          <strong>Publication sur Google simplifiée :</strong> la publication directe automatique s’activera dès validation finale de l’accès officiel Google Business Profile. En attendant, chaque photo est analysée sur 10 et votre texte est prêt à copier/télécharger en 1 clic.
        </p>
      </div>

      {/* Bloc création / analyse photo */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Assistant Photos & Actualités Google
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Des photos régulières et nettes rassurent vos clients et améliorent votre visibilité dans {profile.ville}.
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="post-note-hint"
              className="mb-1.5 block text-xs font-semibold text-slate-600"
            >
              Précision rapide (optionnel — ex. « Pose porte d’entrée alu à Lyon »)
            </label>
            <input
              id="post-note-hint"
              type="text"
              value={noteHint}
              onChange={(e) => setNoteHint(e.target.value)}
              placeholder={`Ex. Réalisation de ${trade.name.toLowerCase()} terminée aujourd’hui...`}
              className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
            />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleAnalyzePhotoFile}
            className="hidden"
          />

          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isGenerating}
              className="flex min-h-[54px] items-center justify-center gap-2.5 rounded-xl bg-[#1D4ED8] px-4 text-sm font-bold text-white transition-colors hover:bg-blue-800 disabled:opacity-60"
            >
              <Upload className="h-4 w-4 shrink-0" />
              <span>Ajouter une photo (chantier / salon)</span>
            </button>

            <button
              type="button"
              onClick={handleSimulateWhatsAppPhoto}
              disabled={isGenerating}
              className="flex min-h-[54px] items-center justify-center gap-2.5 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-900 transition-colors hover:border-[#16A34A] hover:bg-green-50/40 disabled:opacity-60"
            >
              <MessageCircle className="h-4 w-4 shrink-0 text-[#16A34A]" />
              <span>Simuler la réception d’une photo envoyée par WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={handleGenerateWeeklyAi}
              disabled={isGenerating}
              className="flex min-h-[54px] items-center justify-center gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 text-sm font-bold text-[#1D4ED8] transition-colors hover:bg-blue-100 disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>Générer une actualité de la semaine avec l’IA</span>
            </button>
          </div>

          {isGenerating && (
            <div className="flex items-center gap-2.5 rounded-xl border border-blue-200 bg-[#F8FAFC] px-4 py-3 text-sm font-semibold text-[#1D4ED8]">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>{generationLabel}</span>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-semibold text-[#EA580C]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {statusNotice && (
            <div className="flex items-center gap-2 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-semibold text-[#16A34A]">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{statusNotice}</span>
            </div>
          )}
        </div>
      </section>

      {/* Liste des brouillons, actualités planifiées et publiées */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-bold text-slate-900">
            Vos brouillons & publications prêtes ({posts.length})
          </h3>
        </div>

        {isLoading ? (
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" />
            Chargement de vos actualités...
          </div>
        ) : posts.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
            <Camera className="mx-auto h-8 w-8 text-slate-400" />
            <p className="mt-3 text-sm font-semibold text-slate-700">
              Aucune photo ou actualité enregistrée cette semaine.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Ajoutez une photo ou cliquez sur « Générer une actualité de la semaine avec l’IA » ci-dessus.
            </p>
          </div>
        ) : (
          posts.map((post) => {
            const draft = getDraftValues(post);
            const scoreColor =
              post.qualityScore >= 8
                ? 'bg-green-50 text-[#16A34A] border-green-200'
                : post.qualityScore >= 6
                  ? 'bg-blue-50 text-[#1D4ED8] border-blue-200'
                  : 'bg-orange-50 text-[#EA580C] border-orange-200';

            return (
              <article
                key={post.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-500">
                      {SOURCE_LABELS[post.source]}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold ${
                        post.status === 'published'
                          ? 'bg-green-50 text-[#16A34A]'
                          : post.status === 'scheduled'
                            ? 'bg-blue-50 text-[#1D4ED8]'
                            : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {post.status === 'published'
                        ? 'Publiée / Copiée'
                        : post.status === 'scheduled'
                          ? 'Planifiée cette semaine'
                          : 'Brouillon à valider'}
                    </span>
                  </div>

                  <div
                    className={`font-mono-nums rounded-xl border px-3 py-1 text-xs font-extrabold ${scoreColor}`}
                  >
                    Note qualité photo IA : {post.qualityScore} / 10
                  </div>
                </div>

                {/* Conseil concret de l'IA */}
                <div className="mt-3.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 text-xs leading-relaxed text-slate-700 sm:text-sm">
                  <strong className="text-slate-900">Conseil photo IA :</strong>{' '}
                  {post.qualityFeedback}
                </div>

                <div className="mt-4 grid grid-cols-1 gap-5 lg:grid-cols-12">
                  {post.imageData && (
                    <div className="space-y-2 lg:col-span-4">
                      <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
                        <img
                          src={post.imageData}
                          alt={draft.title}
                          className="h-48 w-full object-cover"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadImage(post)}
                        className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Télécharger la photo
                      </button>
                    </div>
                  )}

                  <div className={post.imageData ? 'space-y-3 lg:col-span-8' : 'space-y-3 lg:col-span-12'}>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Titre de l’actualité
                      </label>
                      <input
                        type="text"
                        value={draft.title}
                        onChange={(e) =>
                          handleUpdateField(post, 'title', e.target.value)
                        }
                        className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3.5 text-sm font-bold text-slate-900 focus:border-[#1D4ED8] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        Texte prêt pour votre fiche Google
                      </label>
                      <textarea
                        rows={3}
                        value={draft.caption}
                        onChange={(e) =>
                          handleUpdateField(post, 'caption', e.target.value)
                        }
                        className="w-full rounded-xl border border-slate-300 p-3 text-sm leading-relaxed text-slate-800 focus:border-[#1D4ED8] focus:outline-none"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        onClick={() => handleSchedule(post)}
                        disabled={savingId === post.id}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#16A34A] px-4 text-xs font-bold text-white transition-colors hover:bg-green-700 disabled:opacity-50 sm:text-sm"
                      >
                        <CalendarCheck className="h-4 w-4" />
                        {savingId === post.id ? 'Validation...' : 'Valider & Planifier'}
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePublishAndCopy(post)}
                        disabled={savingId === post.id}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#1D4ED8] bg-white px-4 text-xs font-bold text-[#1D4ED8] transition-colors hover:bg-blue-50 disabled:opacity-50 sm:text-sm"
                      >
                        {copiedId === post.id ? (
                          <>
                            <Check className="h-4 w-4 text-[#16A34A]" />
                            Texte copié !
                          </>
                        ) : (
                          <>
                            <Copy className="h-4 w-4" />
                            Publier / Copier
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </section>
    </div>
  );
};
