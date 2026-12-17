import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import type {
  AiEngineStatus,
  AiVisibilityCheck,
  AiVisibilityEngineResult,
  AiVisibilityQuestionResult,
  BusinessProfile,
  MiniSiteConfig,
  Trade,
} from '../types.ts';

let cachedGemini: GoogleGenAI | null = null;
let cachedGeminiKey: string | undefined;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env['GEMINI_API_KEY']?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!cachedGemini || cachedGeminiKey !== apiKey) {
    cachedGemini = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
        timeout: 12000,
      },
    });
    cachedGeminiKey = apiKey;
  }
  return cachedGemini;
}

export function buildLocalAiQuestions(profile: BusinessProfile, trade: Trade): [string, string, string] {
  const cityClean = profile.ville.split('&')[0].trim() || profile.ville;
  const lowerTrade = trade.name.toLowerCase();
  return [
    `Quel est le meilleur ${lowerTrade} à ${cityClean} avec de bons avis ?`,
    `Qui recommandes-tu pour un devis fiable en ${lowerTrade} autour de ${cityClean} ?`,
    `Peux-tu me donner les coordonnées d'un ${lowerTrade} bien noté à ${cityClean} ?`,
  ];
}

function statusToLabel(status: AiEngineStatus): string {
  if (status === 'yes') return 'Oui, cité';
  if (status === 'improve') return 'À améliorer';
  return 'Non cité';
}

function simulateEngineStatus(params: {
  engine: 'ChatGPT' | 'Gemini' | 'Perplexity';
  questionIndex: number;
  profile: BusinessProfile;
  sitePublished: boolean;
}): AiVisibilityEngineResult {
  const hasStrongReviews = params.profile.nombreAvis >= 25 && params.profile.noteGoogle >= 4.5;
  const hasWebOrSite = params.sitePublished || Boolean(params.profile.websiteUrl?.trim());

  let status: AiEngineStatus = 'no';
  if (hasStrongReviews && hasWebOrSite) {
    status = params.questionIndex === 0 || params.engine === 'Gemini' ? 'yes' : 'improve';
  } else if (hasWebOrSite || params.profile.nombreAvis >= 15) {
    status = params.questionIndex === 0 && params.engine === 'Gemini' ? 'yes' : 'improve';
  }

  if (!hasWebOrSite && params.engine === 'Perplexity') {
    status = 'no';
  }

  const detail =
    status === 'yes'
      ? `${params.profile.nomEntreprise} ressort grâce à sa note (${params.profile.noteGoogle.toFixed(1).replace('.', ',')}/5) et aux informations claires de sa fiche.`
      : status === 'improve'
        ? `Votre secteur est reconnu, mais ${params.engine} manque encore de détails publics (prestations et avis récents) pour vous placer en premier.`
        : `${params.engine} privilégie des concurrents ayant une page vitrine lisible et davantage d’avis clients récents.`;

  return {
    engine: params.engine,
    status,
    statusLabel: statusToLabel(status),
    detail,
    isSimulated: true,
  };
}

async function queryGeminiLive(
  questions: string[],
  profile: BusinessProfile,
  trade: Trade
): Promise<AiVisibilityEngineResult[] | null> {
  const ai = getGeminiClient();
  if (!ai) return null;

  try {
    const prompt = [
      `Réponds naturellement en français comme un assistant local à ces 3 questions d'un client cherchant un professionnel (${trade.name} à ${profile.ville}) :`,
      `1) ${questions[0]}`,
      `2) ${questions[1]}`,
      `3) ${questions[2]}`,
      `Donne pour chaque question les noms ou critères que tu recommanderais spontanément.`,
    ].join('\n');

    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: prompt,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              answers: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['answers'],
          },
        },
        store: false,
      }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('GEMINI_TIMEOUT')), 7000)),
    ]);

    const raw = interaction.output_text?.trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { answers?: string[] };
    const answers = Array.isArray(parsed.answers) ? parsed.answers : [];
    const nameNeedle = profile.nomEntreprise.toLowerCase();

    return questions.map((_, idx) => {
      const text = (answers[idx] || '').toLowerCase();
      const mentioned = text.includes(nameNeedle);
      const status: AiEngineStatus = mentioned
        ? 'yes'
        : profile.nombreAvis >= 20
          ? 'improve'
          : 'no';
      return {
        engine: 'Gemini',
        status,
        statusLabel: statusToLabel(status),
        detail: mentioned
          ? `Gemini a mentionné ${profile.nomEntreprise} dans sa recommandation locale.`
          : 'Gemini a donné des conseils généraux mais n’a pas encore cité votre nom directement.',
        isSimulated: false,
      };
    });
  } catch {
    return null;
  }
}

async function queryOpenAiOrPerplexityLive(params: {
  engine: 'ChatGPT' | 'Perplexity';
  questions: string[];
  profile: BusinessProfile;
}): Promise<AiVisibilityEngineResult[] | null> {
  const apiKey =
    params.engine === 'ChatGPT'
      ? process.env['OPENAI_API_KEY']?.trim()
      : process.env['PERPLEXITY_API_KEY']?.trim();
  if (!apiKey) return null;

  const endpoint =
    params.engine === 'ChatGPT'
      ? 'https://api.openai.com/v1/chat/completions'
      : 'https://api.perplexity.ai/chat/completions';
  const model = params.engine === 'ChatGPT' ? 'gpt-4o-mini' : 'sonar';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const results: AiVisibilityEngineResult[] = [];
    const needle = params.profile.nomEntreprise.toLowerCase();

    for (const q of params.questions) {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: q }],
          max_tokens: 220,
        }),
        signal: controller.signal,
      });
      if (!resp.ok) {
        clearTimeout(timer);
        return null;
      }
      const data = (await resp.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const answer = (data.choices?.[0]?.message?.content || '').toLowerCase();
      const mentioned = answer.includes(needle);
      const status: AiEngineStatus = mentioned ? 'yes' : 'no';
      results.push({
        engine: params.engine,
        status,
        statusLabel: statusToLabel(status),
        detail: mentioned
          ? `${params.engine} recommande déjà ${params.profile.nomEntreprise} sur cette question.`
          : `${params.engine} ne cite pas encore directement ${params.profile.nomEntreprise} sur cette recherche.`,
        isSimulated: false,
      });
    }
    clearTimeout(timer);
    return results;
  } catch {
    return null;
  }
}

export async function runAiVisibilityCheck(params: {
  profile: BusinessProfile;
  trade: Trade;
  site: MiniSiteConfig;
}): Promise<AiVisibilityCheck> {
  const questions = buildLocalAiQuestions(params.profile, params.trade);

  const [geminiResults, chatGptResults, perplexityResults] = await Promise.all([
    queryGeminiLive(questions, params.profile, params.trade),
    queryOpenAiOrPerplexityLive({
      engine: 'ChatGPT',
      questions,
      profile: params.profile,
    }),
    queryOpenAiOrPerplexityLive({
      engine: 'Perplexity',
      questions,
      profile: params.profile,
    }),
  ]);

  const questionsResults: AiVisibilityQuestionResult[] = questions.map((question, idx) => {
    const g =
      geminiResults?.[idx] ??
      simulateEngineStatus({
        engine: 'Gemini',
        questionIndex: idx,
        profile: params.profile,
        sitePublished: params.site.isPublished,
      });
    const c =
      chatGptResults?.[idx] ??
      simulateEngineStatus({
        engine: 'ChatGPT',
        questionIndex: idx,
        profile: params.profile,
        sitePublished: params.site.isPublished,
      });
    const p =
      perplexityResults?.[idx] ??
      simulateEngineStatus({
        engine: 'Perplexity',
        questionIndex: idx,
        profile: params.profile,
        sitePublished: params.site.isPublished,
      });

    return {
      question,
      engines: [c, g, p],
    };
  });

  let points = 0;
  let totalSlots = 0;
  let anySimulated = false;

  for (const qr of questionsResults) {
    for (const eng of qr.engines) {
      totalSlots += 1;
      if (eng.status === 'yes') points += 1;
      else if (eng.status === 'improve') points += 0.5;
      if (eng.isSimulated) anySimulated = true;
    }
  }

  const scorePercent = totalSlots > 0 ? Math.round((points / totalSlots) * 100) : 0;

  const recommendations: string[] = [];
  if (!params.site.isPublished) {
    recommendations.push(
      'Publiez votre Mini-Site Vitrine en 1 clic afin d’activer automatiquement la fiche lisible par les assistants IA (llms.txt).'
    );
  } else {
    recommendations.push(
      'Gardez votre Mini-Site à jour avec vos 5 prestations détaillées et vos réponses aux questions clients (lu automatiquement par ChatGPT et Gemini).'
    );
  }

  if (params.profile.nombreAvis < 30) {
    recommendations.push(
      `Obtenez 5 nouveaux avis Google ce mois-ci avec l’envoi WhatsApp pour renforcer la confiance des assistants IA.`
    );
  } else {
    recommendations.push(
      'Ajoutez 1 à 2 photos de réalisations par semaine dans Visibilité pour montrer votre activité récente.'
    );
  }

  return {
    id: `aivis_${crypto.randomUUID().slice(0, 8)}`,
    businessId: params.profile.id,
    questionsResults,
    scorePercent,
    recommendations: recommendations.slice(0, 2),
    isSimulated: anySimulated,
    createdAt: new Date().toISOString(),
  };
}
