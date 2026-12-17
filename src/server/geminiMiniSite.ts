import { GoogleGenAI } from '@google/genai';
import { getTradeTemplates } from '../data/trades.ts';
import type {
  BusinessProfile,
  BusinessReview,
  MiniSiteFaqItem,
  MiniSiteServiceItem,
  Trade,
} from '../types.ts';

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 12000,
      },
    });
    cachedKey = apiKey;
  }
  return cachedClient;
}

function buildFallbackMiniSiteContent(params: {
  profile: BusinessProfile;
  trade: Trade;
  reviews: BusinessReview[];
}): {
  headline: string;
  aboutText: string;
  services: MiniSiteServiceItem[];
  serviceAreasText: string;
  faq: MiniSiteFaqItem[];
  usedGemini: boolean;
} {
  const cityClean = params.profile.ville.split('&')[0].trim() || params.profile.ville;
  const lowerTrade = params.trade.name.toLowerCase();
  const { keywords } = getTradeTemplates(params.trade, params.profile.ville);
  const topReview = params.reviews.find((r) => r.rating >= 4);

  const headline = `${params.trade.name} de confiance à ${cityClean} · Devis & intervention rapide`;
  const aboutText = [
    `Depuis notre base de ${params.profile.ville}, ${params.profile.nomEntreprise} réalise vos travaux et prestations de ${lowerTrade} avec exigence, écoute et transparence.`,
    topReview
      ? `Nos clients soulignent notre sérieux (« ${topReview.comment.slice(0, 95)}${topReview.comment.length > 95 ? '…' : ''} ») avec une note moyenne de ${params.profile.noteGoogle.toFixed(1).replace('.', ',')}/5 sur Google.`
      : `Note moyenne de ${params.profile.noteGoogle.toFixed(1).replace('.', ',')}/5 sur ${params.profile.nombreAvis} avis Google vérifiés.`,
  ].join(' ');

  const services: MiniSiteServiceItem[] = [
    {
      id: 'srv-1',
      title: keywords[0].charAt(0).toUpperCase() + keywords[0].slice(1),
      description: `Prestation complète et soignée adaptée à votre budget à ${cityClean}.`,
      priceHint: 'Devis offert',
    },
    {
      id: 'srv-2',
      title: keywords[1].charAt(0).toUpperCase() + keywords[1].slice(1),
      description: `Matériaux durables et conseils d’un artisan de proximité.`,
      priceHint: 'Sur mesure',
    },
    {
      id: 'srv-3',
      title: keywords[2].charAt(0).toUpperCase() + keywords[2].slice(1),
      description: `Accompagnement personnalisé de la prise de contact jusqu’aux finitions.`,
    },
    {
      id: 'srv-4',
      title: 'Dépannage & remise en état',
      description: `Réponse rapide par téléphone ou WhatsApp pour vos demandes urgentes.`,
    },
    {
      id: 'srv-5',
      title: 'Suivi & entretien régulier',
      description: `Conseils pratiques pour prolonger la durée de vie de vos installations.`,
    },
  ];

  const faq: MiniSiteFaqItem[] = [
    {
      id: 'faq-1',
      question: `Quelle est la zone d’intervention de ${params.profile.nomEntreprise} ?`,
      answer: `Nous intervenons à ${params.profile.ville} et dans les communes environnantes.`,
    },
    {
      id: 'faq-2',
      question: 'Comment obtenir un devis gratuit ?',
      answer: `Appelez-nous au ${params.profile.telephone}, écrivez sur WhatsApp ou remplissez le formulaire ci-dessous en 30 secondes.`,
    },
    {
      id: 'faq-3',
      question: 'Quels sont vos délais pour un rendez-vous ou un chantier ?',
      answer: 'Nous vous recontactons dans la journée pour convenir ensemble d’un créneau rapide.',
    },
    {
      id: 'faq-4',
      question: 'Travaillez-vous avec les particuliers et les professionnels ?',
      answer: `Oui, nous accompagnons aussi bien les particuliers que les commerces et entreprises locales en ${lowerTrade}.`,
    },
  ];

  const serviceAreasText =
    params.trade.zoneType === 'storefront'
      ? `${params.profile.adresse ? `${params.profile.adresse} · ` : ''}${params.profile.ville} et alentours`
      : `${params.profile.ville} et communes voisines (rayon 25 km)`;

  return {
    headline,
    aboutText,
    services,
    serviceAreasText,
    faq,
    usedGemini: false,
  };
}

export async function generateMiniSiteWithAi(params: {
  profile: BusinessProfile;
  trade: Trade;
  reviews: BusinessReview[];
}): Promise<{
  headline: string;
  aboutText: string;
  services: MiniSiteServiceItem[];
  serviceAreasText: string;
  faq: MiniSiteFaqItem[];
  usedGemini: boolean;
}> {
  const ai = getGeminiClient();
  if (!ai) {
    return buildFallbackMiniSiteContent(params);
  }

  const positiveExcerpts = params.reviews
    .filter((r) => r.rating >= 4)
    .slice(0, 3)
    .map((r) => `- ${r.authorName} (${r.rating}/5) : "${r.comment}"`)
    .join('\n');

  const prompt = [
    `Entreprise : ${params.profile.nomEntreprise}`,
    `Métier : ${params.trade.name} (${params.trade.category})`,
    `Ville / Secteur : ${params.profile.ville}`,
    params.profile.adresse ? `Adresse : ${params.profile.adresse}` : '',
    `Note Google : ${params.profile.noteGoogle}/5 (${params.profile.nombreAvis} avis)`,
    positiveExcerpts ? `Extraits de vrais avis :\n${positiveExcerpts}` : '',
    'Rédige en français clair, rassurant et orienté client (zéro jargon technique SEO) le contenu complet d’un Mini-Site vitrine local en 1 page :',
    '- headline : titre d’accroche court (max 80 caractères).',
    '- aboutText : présentation chaleureuse et concrète (3 à 4 phrases).',
    '- serviceAreasText : texte clair des villes/secteurs couverts.',
    '- services : exactement 5 prestations concrètes du métier (title, description courte, priceHint optionnel).',
    '- faq : exactement 4 questions fréquentes réalistes de clients locaux avec réponses claires.',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interactionPromise = ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: prompt,
      system_instruction:
        'Tu es un expert en communication simple et chaleureuse pour les artisans et commerçants français. Réponds uniquement au format JSON demandé.',
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string' },
            aboutText: { type: 'string' },
            serviceAreasText: { type: 'string' },
            services: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  description: { type: 'string' },
                  priceHint: { type: 'string' },
                },
                required: ['title', 'description'],
              },
            },
            faq: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  question: { type: 'string' },
                  answer: { type: 'string' },
                },
                required: ['question', 'answer'],
              },
            },
          },
          required: ['headline', 'aboutText', 'serviceAreasText', 'services', 'faq'],
        },
      },
      store: false,
    });

    const interaction = await Promise.race([
      interactionPromise,
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('GEMINI_TIMEOUT')), 7000)),
    ]);

    const raw = interaction.output_text?.trim();
    if (!raw) {
      return buildFallbackMiniSiteContent(params);
    }

    const parsed = JSON.parse(raw) as {
      headline?: string;
      aboutText?: string;
      serviceAreasText?: string;
      services?: Array<{ title?: string; description?: string; priceHint?: string }>;
      faq?: Array<{ question?: string; answer?: string }>;
    };

    const fallback = buildFallbackMiniSiteContent(params);

    const services: MiniSiteServiceItem[] =
      Array.isArray(parsed.services) && parsed.services.length > 0
        ? parsed.services
            .filter((s) => s.title?.trim())
            .slice(0, 6)
            .map((s, idx) => ({
              id: `srv-${idx + 1}`,
              title: s.title!.trim(),
              description: s.description?.trim(),
              priceHint: s.priceHint?.trim(),
            }))
        : fallback.services;

    const faq: MiniSiteFaqItem[] =
      Array.isArray(parsed.faq) && parsed.faq.length > 0
        ? parsed.faq
            .filter((f) => f.question?.trim() && f.answer?.trim())
            .slice(0, 5)
            .map((f, idx) => ({
              id: `faq-${idx + 1}`,
              question: f.question!.trim(),
              answer: f.answer!.trim(),
            }))
        : fallback.faq;

    return {
      headline: parsed.headline?.trim() || fallback.headline,
      aboutText: parsed.aboutText?.trim() || fallback.aboutText,
      serviceAreasText: parsed.serviceAreasText?.trim() || fallback.serviceAreasText,
      services,
      faq,
      usedGemini: true,
    };
  } catch {
    return buildFallbackMiniSiteContent(params);
  }
}
