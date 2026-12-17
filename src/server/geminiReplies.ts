import { GoogleGenAI } from '@google/genai';
import type { BusinessReview, Trade } from '../types.ts';

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | undefined;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 12000,
      },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

function buildFallbackReply(params: {
  review: BusinessReview;
  businessName: string;
  trade: Trade;
  city: string;
}): string {
  const firstName = params.review.authorName.trim().split(/\s+/)[0] || 'Client';
  const tradeLower = params.trade.name.toLowerCase();
  const cityClean = params.city.split('&')[0].trim();

  if (params.review.rating <= 3) {
    return `Bonjour ${firstName}, merci d'avoir pris le temps de partager votre retour. Votre satisfaction est essentielle pour notre activité de ${tradeLower} à ${cityClean}. N'hésitez pas à nous contacter directement par téléphone afin que nous puissions échanger ensemble et trouver une solution rapide. Bien cordialement, l'équipe ${params.businessName}.`;
  }

  return `Bonjour ${firstName}, un grand merci pour votre avis ${params.review.rating} étoiles ! Toute l'équipe de ${params.businessName} est ravie que notre travail de ${tradeLower} à ${cityClean} vous ait donné entière satisfaction. Au plaisir de vous accompagner à nouveau très bientôt !`;
}

export async function generateReviewReplyDraft(params: {
  review: BusinessReview;
  businessName: string;
  trade: Trade;
  city: string;
}): Promise<{ reply: string; usedGemini: boolean }> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      reply: buildFallbackReply(params),
      usedGemini: false,
    };
  }

  const prompt = [
    `Entreprise : ${params.businessName}`,
    `Métier : ${params.trade.name}`,
    `Ville / Secteur : ${params.city}`,
    `Client : ${params.review.authorName}`,
    `Note laissée : ${params.review.rating} / 5`,
    `Commentaire du client : "${params.review.comment || 'Avis sans commentaire écrit'}"`,
    '',
    'Rédige une réponse courte, naturelle, chaleureuse et professionnelle en français (2 à 4 phrases maximum).',
    'Contraintes strictes :',
    '- Utilise le prénom du client.',
    '- Mentionne naturellement le métier ou la prestation sans jargon technique ni formules robotiques.',
    '- Si la note est inférieure ou égale à 3 étoiles, reste courtois, calme et invite le client à contacter l’entreprise directement pour résoudre le souci.',
    '- Ne mets pas de guillemets autour de la réponse.',
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-4-hydrogen',
    input: prompt,
    system_instruction:
      "Tu aides un artisan ou commerçant local français à répondre personnellement aux avis de ses clients avec authenticité, simplicité et courtoisie.",
    generation_config: {
      thinking_level: 'low',
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Réponse vide reçue du service de rédaction IA.');
  }

  return {
    reply: text.replace(/^["«]+|["»]+$/g, '').trim(),
    usedGemini: true,
  };
}
