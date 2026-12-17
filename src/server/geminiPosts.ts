import { GoogleGenAI } from '@google/genai';
import type { GooglePostSource, Trade } from '../types.ts';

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

function extractBase64Parts(dataUrl?: string): { mimeType: string; base64: string } | null {
  if (!dataUrl) return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  return {
    mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
    base64: match[2],
  };
}

function buildFallbackPostAnalysis(params: {
  businessName: string;
  trade: Trade;
  city: string;
  source: GooglePostSource;
  hasPhoto: boolean;
}): {
  qualityScore: number;
  qualityFeedback: string;
  title: string;
  caption: string;
  usedGemini: boolean;
} {
  const cityClean = params.city.split('&')[0].trim() || 'votre secteur';
  const tradeLower = params.trade.name.toLowerCase();

  if (params.source === 'ai_weekly') {
    return {
      qualityScore: 9,
      qualityFeedback:
        'Actualité claire, rassurante et orientée client. Ajoutez une photo de réalisation récente pour augmenter les appels.',
      title: `${params.trade.name} disponible cette semaine à ${cityClean}`,
      caption: `Besoin d'un professionnel de confiance en ${tradeLower} sur ${cityClean} ? Toute l'équipe de ${params.businessName} vous accompagne avec devis clair, travail soigné et conseils personnalisés. Appelez-nous ou envoyez-nous un message sur WhatsApp !`,
      usedGemini: false,
    };
  }

  return {
    qualityScore: params.hasPhoto ? 8 : 7,
    qualityFeedback: params.hasPhoto
      ? 'Bonne photo métier ! Conseil : privilégiez la lumière naturelle du matin et montrez le résultat final bien cadré au centre.'
      : 'Photo reçue. Pensez à vérifier la netteté et à cadrer largement votre réalisation avant de publier.',
    title:
      params.source === 'whatsapp_photo'
        ? `Réalisation du jour par ${params.businessName}`
        : `Intervention ${tradeLower} à ${cityClean}`,
    caption: `Voici l'une de nos dernières réalisations en ${tradeLower} sur ${cityClean} ! Chez ${params.businessName}, nous mettons un point d'honneur à livrer un travail propre, durable et conforme à vos attentes. Un projet ou un besoin rapide ? Contactez-nous directement !`,
    usedGemini: false,
  };
}

export async function analyzePostOrGenerateWeeklyWithAi(params: {
  businessName: string;
  trade: Trade;
  city: string;
  source: GooglePostSource;
  imageDataUrl?: string;
  noteHint?: string;
}): Promise<{
  qualityScore: number;
  qualityFeedback: string;
  title: string;
  caption: string;
  usedGemini: boolean;
}> {
  const ai = getGeminiClient();
  const imageParts = extractBase64Parts(params.imageDataUrl);

  if (!ai) {
    return buildFallbackPostAnalysis({
      businessName: params.businessName,
      trade: params.trade,
      city: params.city,
      source: params.source,
      hasPhoto: Boolean(imageParts),
    });
  }

  const promptText = [
    `Entreprise : ${params.businessName}`,
    `Métier : ${params.trade.name}`,
    `Secteur / Ville : ${params.city}`,
    params.noteHint ? `Contexte fourni par l'artisan : ${params.noteHint}` : '',
    params.source === 'ai_weekly'
      ? 'Rédige une actualité Google hebdomadaire engageante et sans photo obligatoire pour attirer des clients locaux.'
      : 'Analyse la photo professionnelle fournie (luminosité, cadrage, mise en valeur du savoir-faire) puis rédige une courte publication Google chaleureuse.',
    'Contraintes strictes :',
    '- 100 % en français, zéro jargon technique.',
    '- Note qualityScore entière entre 1 et 10.',
    '- Conseil qualityFeedback concret en 1 à 2 phrases (ex. luminosité, cadrage, netteté).',
    '- Titre court (max 55 caractères) et légende caption claire (2 à 4 phrases) donnant envie d’appeler.',
  ]
    .filter(Boolean)
    .join('\n');

  const input = imageParts
    ? [
        {
          type: 'image' as const,
          mime_type: imageParts.mimeType,
          data: imageParts.base64,
        },
        {
          type: 'text' as const,
          text: promptText,
        },
      ]
    : promptText;

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input,
    system_instruction:
      'Tu es un assistant qui aide les artisans et commerçants locaux français à publier des photos nettes et des actualités claires sur leur fiche Google.',
    generation_config: {
      thinking_level: 'low',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          qualityScore: {
            type: 'integer',
            description: 'Note qualité de 1 à 10.',
          },
          qualityFeedback: {
            type: 'string',
            description: 'Conseil concret en français sur la photo ou le message.',
          },
          title: {
            type: 'string',
            description: 'Titre court de la publication.',
          },
          caption: {
            type: 'string',
            description: 'Légende professionnelle en français.',
          },
        },
        required: ['qualityScore', 'qualityFeedback', 'title', 'caption'],
      },
    },
    store: false,
  });

  const rawJson = interaction.output_text?.trim();
  if (!rawJson) {
    throw new Error('Réponse vide reçue du service d’analyse IA.');
  }

  const parsed = JSON.parse(rawJson) as {
    qualityScore?: number;
    qualityFeedback?: string;
    title?: string;
    caption?: string;
  };

  return {
    qualityScore: Math.min(10, Math.max(1, Math.round(Number(parsed.qualityScore ?? 8)))),
    qualityFeedback:
      parsed.qualityFeedback?.trim() ||
      'Bonne mise en valeur de votre travail. Veillez à garder un cadrage droit et lumineux.',
    title: parsed.title?.trim() || `Nouveauté ${params.businessName}`,
    caption:
      parsed.caption?.trim() ||
      buildFallbackPostAnalysis({
        businessName: params.businessName,
        trade: params.trade,
        city: params.city,
        source: params.source,
        hasPhoto: Boolean(imageParts),
      }).caption,
    usedGemini: true,
  };
}
