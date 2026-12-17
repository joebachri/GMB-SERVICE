import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { getTradeById } from '../data/trades.ts';
import { sanitizeExternalHttpUrl } from '../lib/urlSafety.ts';
import type { FounderProspect, FounderProspectSearchResult, Trade } from '../types.ts';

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

export function computeOpportunityScore(params: {
  hasWebsite: boolean;
  googleRating: number;
  reviewCount: number;
}): { score: number; reasons: string[] } {
  let score = 15;
  const reasons: string[] = [];

  if (!params.hasWebsite) {
    score += 35;
    reasons.push('Aucun site web sur la fiche');
  }
  if (params.reviewCount < 15) {
    score += 28;
    reasons.push(`Seulement ${params.reviewCount} avis Google (< 15)`);
  } else if (params.reviewCount < 30) {
    score += 14;
    reasons.push(`${params.reviewCount} avis : marge de progression`);
  }
  if (params.googleRating < 4.3) {
    score += 22;
    reasons.push(`Note perfectible (${params.googleRating.toFixed(1).replace('.', ',')} / 5)`);
  } else if (params.googleRating < 4.6) {
    score += 10;
    reasons.push(`Note améliorable (${params.googleRating.toFixed(1).replace('.', ',')} / 5)`);
  }

  if (reasons.length === 0) {
    reasons.push('Fiche déjà solide — potentiel Mini-Site & Visibilité IA');
  }

  return {
    score: Math.min(98, Math.max(18, score)),
    reasons,
  };
}

function buildSimulatedProspects(params: {
  trade: Trade;
  city: string;
}): FounderProspectSearchResult[] {
  const cleanCity = params.city.trim() || 'Lyon';
  const tradeWord = params.trade.name.split('/')[0].trim();

  const templates = [
    {
      suffix: 'Garnier & Fils',
      phone: '06 24 18 47 92',
      hasWebsite: false,
      websiteUrl: undefined,
      googleRating: 3.9,
      reviewCount: 6,
    },
    {
      suffix: 'Artisanat Moreau',
      phone: '06 51 73 20 84',
      hasWebsite: false,
      websiteUrl: undefined,
      googleRating: 4.2,
      reviewCount: 11,
    },
    {
      suffix: 'Services Bernard',
      phone: '07 68 41 95 10',
      hasWebsite: true,
      websiteUrl: `https://services-bernard-${cleanCity.toLowerCase().replace(/[^a-z0-9]/g, '')}.fr`,
      googleRating: 4.0,
      reviewCount: 9,
    },
    {
      suffix: 'Atelier Lefèvre',
      phone: '06 82 14 63 55',
      hasWebsite: false,
      websiteUrl: undefined,
      googleRating: 4.5,
      reviewCount: 13,
    },
    {
      suffix: 'Pro Rénov Dupont',
      phone: '06 37 90 12 48',
      hasWebsite: true,
      websiteUrl: `https://pro-renov-${cleanCity.toLowerCase().replace(/[^a-z0-9]/g, '')}.fr`,
      googleRating: 4.1,
      reviewCount: 21,
    },
    {
      suffix: 'Entreprise Benali',
      phone: '07 49 33 78 21',
      hasWebsite: false,
      websiteUrl: undefined,
      googleRating: 4.6,
      reviewCount: 7,
    },
    {
      suffix: 'Maison Petit',
      phone: '06 11 58 92 64',
      hasWebsite: true,
      websiteUrl: `https://maison-petit-local.fr`,
      googleRating: 4.7,
      reviewCount: 34,
    },
  ];

  return templates.map((tpl, idx) => {
    const scored = computeOpportunityScore({
      hasWebsite: tpl.hasWebsite,
      googleRating: tpl.googleRating,
      reviewCount: tpl.reviewCount,
    });
    return {
      id: `srch_${crypto.createHash('md5').update(`${params.trade.id}-${cleanCity}-${idx}`).digest('hex').slice(0, 10)}`,
      businessName: `${tradeWord} ${tpl.suffix}`,
      tradeId: params.trade.id,
      tradeName: params.trade.name,
      city: cleanCity,
      phone: tpl.phone,
      hasWebsite: tpl.hasWebsite,
      websiteUrl: tpl.websiteUrl,
      googleRating: tpl.googleRating,
      reviewCount: tpl.reviewCount,
      opportunityScore: scored.score,
      reasons: scored.reasons,
      isSimulated: true,
    };
  });
}

export async function searchFounderProspects(params: {
  tradeId: string;
  city: string;
  noWebsiteOnly?: boolean;
  under15Reviews?: boolean;
  ratingUnder43?: boolean;
}): Promise<{
  results: FounderProspectSearchResult[];
  providerLabel: string;
  isSimulated: boolean;
}> {
  const trade = getTradeById(params.tradeId);
  const cleanCity = params.city.trim() || 'Lyon';
  const placesKey = process.env['GOOGLE_PLACES_API_KEY']?.trim();
  const dfsLogin = process.env['DATAFORSEO_LOGIN']?.trim();
  const dfsPassword = process.env['DATAFORSEO_PASSWORD']?.trim();

  let rawResults: FounderProspectSearchResult[] = [];
  let providerLabel = 'Base de prospection simulée (aperçu)';
  let isSimulated = true;

  if (placesKey) {
    try {
      const response = await fetch('https://places.googleapis.com/v1/places:searchText', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': placesKey,
          'X-Goog-FieldMask':
            'places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.websiteUri,places.nationalPhoneNumber',
        },
        body: JSON.stringify({
          textQuery: `${trade.name} ${cleanCity}`,
          languageCode: 'fr',
          maxResultCount: 15,
        }),
      });
      if (response.ok) {
        const data = (await response.json()) as {
          places?: Array<{
            id?: string;
            displayName?: { text?: string };
            formattedAddress?: string;
            rating?: number;
            userRatingCount?: number;
            websiteUri?: string;
            nationalPhoneNumber?: string;
          }>;
        };
        if (Array.isArray(data.places) && data.places.length > 0) {
          rawResults = data.places.map((p, idx) => {
            const safeWebsite = sanitizeExternalHttpUrl(p.websiteUri);
            const hasWebsite = Boolean(safeWebsite);
            const googleRating = typeof p.rating === 'number' ? p.rating : 4.2;
            const reviewCount = typeof p.userRatingCount === 'number' ? p.userRatingCount : 0;
            const scored = computeOpportunityScore({
              hasWebsite,
              googleRating,
              reviewCount,
            });
            return {
              id: p.id ? `gp_${p.id}` : `gp_${idx}_${Date.now()}`,
              businessName: p.displayName?.text || `${trade.name} (${cleanCity})`,
              tradeId: trade.id,
              tradeName: trade.name,
              city: cleanCity,
              phone: p.nationalPhoneNumber || 'Non renseigné',
              hasWebsite,
              websiteUrl: safeWebsite,
              googleRating,
              reviewCount,
              opportunityScore: scored.score,
              reasons: scored.reasons,
              isSimulated: false,
            };
          });
          providerLabel = 'Google Places API (données réelles)';
          isSimulated = false;
        }
      }
    } catch {
      // Fallback ci-dessous
    }
  } else if (dfsLogin && dfsPassword) {
    try {
      const auth = Buffer.from(`${dfsLogin}:${dfsPassword}`).toString('base64');
      const dfsResp = await fetch(
        'https://api.dataforseo.com/v3/serp/google/maps/live/advanced',
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify([
            {
              keyword: `${trade.name} ${cleanCity}`,
              location_name: 'France',
              language_name: 'French',
              depth: 15,
            },
          ]),
        }
      );
      if (dfsResp.ok) {
        const json = (await dfsResp.json()) as {
          tasks?: Array<{
            result?: Array<{
              items?: Array<{
                title?: string;
                phone?: string;
                url?: string;
                domain?: string;
                rating?: { value?: number; votes_count?: number };
              }>;
            }>;
          }>;
        };
        const items = json.tasks?.[0]?.result?.[0]?.items ?? [];
        if (items.length > 0) {
          rawResults = items.slice(0, 15).map((item, idx) => {
            const safeWebsite = sanitizeExternalHttpUrl(item.url || (item.domain ? `https://${item.domain}` : undefined));
            const hasWebsite = Boolean(safeWebsite);
            const googleRating = typeof item.rating?.value === 'number' ? item.rating.value : 4.1;
            const reviewCount = typeof item.rating?.votes_count === 'number' ? item.rating.votes_count : 0;
            const scored = computeOpportunityScore({
              hasWebsite,
              googleRating,
              reviewCount,
            });
            return {
              id: `dfs_${idx}_${Date.now()}`,
              businessName: item.title || `${trade.name} ${cleanCity}`,
              tradeId: trade.id,
              tradeName: trade.name,
              city: cleanCity,
              phone: item.phone || 'Non renseigné',
              hasWebsite,
              websiteUrl: safeWebsite,
              googleRating,
              reviewCount,
              opportunityScore: scored.score,
              reasons: scored.reasons,
              isSimulated: false,
            };
          });
          providerLabel = 'DataForSEO Maps (données réelles)';
          isSimulated = false;
        }
      }
    } catch {
      // Fallback ci-dessous
    }
  }

  if (rawResults.length === 0) {
    rawResults = buildSimulatedProspects({ trade, city: cleanCity });
  }

  const filtered = rawResults
    .filter((item) => {
      if (params.noWebsiteOnly && item.hasWebsite) return false;
      if (params.under15Reviews && item.reviewCount >= 15) return false;
      if (params.ratingUnder43 && item.googleRating >= 4.3) return false;
      return true;
    })
    .sort((a, b) => b.opportunityScore - a.opportunityScore);

  return {
    results: filtered,
    providerLabel,
    isSimulated,
  };
}

function buildFallbackPitchScript(prospect: FounderProspect): string {
  const gaps: string[] = [];
  if (prospect.reviewCount < 15) {
    gaps.push(`vous avez seulement ${prospect.reviewCount} avis sur Google`);
  } else {
    gaps.push(`vous avez ${prospect.reviewCount} avis avec une note de ${prospect.googleRating.toFixed(1).replace('.', ',')}/5`);
  }
  if (!prospect.hasWebsite) {
    gaps.push('sans site internet rattaché à votre fiche');
  }
  if (prospect.googleRating < 4.3) {
    gaps.push(`avec une note actuelle de ${prospect.googleRating.toFixed(1).replace('.', ',')}/5 qui freine les appels`);
  }

  const gapText = gaps.join(' et ');

  return [
    `📱 MESSAGE WHATSAPP / SMS :`,
    `Bonjour ${prospect.businessName}, je travaille avec des professionnels en ${prospect.tradeName.toLowerCase()} sur ${prospect.city}. En regardant votre fiche Google aujourd’hui, j’ai vu que ${gapText}. Je vous ai préparé un mini-audit gratuit en 1 clic pour voir comment récolter vos prochains avis 5 étoiles automatiquement après chaque client (et créer votre page vitrine sans effort). Voulez-vous que je vous l’envoie ici ?`,
    '',
    `📞 ACCROCHE APPEL (20 SECONDES) :`,
    `"Bonjour, je vous appelle rapidement au sujet de la fiche Google de ${prospect.businessName} à ${prospect.city}. J’ai remarqué que ${gapText}, alors que vos concurrents du secteur récoltent des avis chaque semaine. On a un outil très simple fait pour les pros qui permet d’envoyer une demande d’avis par WhatsApp en 10 secondes — je vous envoie votre audit gratuit par SMS pour que vous jugiez par vous-même ?"`,
  ].join('\n');
}

export async function generateFounderPitchScript(
  prospect: FounderProspect
): Promise<{ script: string; usedGemini: boolean }> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      script: buildFallbackPitchScript(prospect),
      usedGemini: false,
    };
  }

  const prompt = [
    `Prospect : ${prospect.businessName}`,
    `Métier : ${prospect.tradeName}`,
    `Ville : ${prospect.city}`,
    `Note Google : ${prospect.googleRating}/5 (${prospect.reviewCount} avis)`,
    `Site web présent : ${prospect.hasWebsite ? `Oui (${prospect.websiteUrl || 'oui'})` : 'Non (aucun site web)'}`,
    '',
    'Rédige en français un script de prospection B2B ultra-concret pour le fondateur de Business Pro Local (outil simple pour artisans et commerçants locaux : demandes d’avis WhatsApp + QR/NFC + Mini-Site 1-clic + carte Google Maps).',
    'Format exact attendu :',
    '1) 📱 MESSAGE WHATSAPP / SMS (3-4 phrases courtes, directes, mentionnant ses vraies lacunes chiffrées).',
    '2) 📞 ACCROCHE APPEL (20 secondes, ton humain, zéro jargon SEO).',
  ].join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: prompt,
      system_instruction:
        'Tu aides un fondateur de SaaS français à contacter des artisans et pros locaux avec bienveillance, précision chiffrée et zéro jargon technique.',
      generation_config: {
        thinking_level: 'low',
      },
      store: false,
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      return {
        script: buildFallbackPitchScript(prospect),
        usedGemini: false,
      };
    }
    return {
      script: text,
      usedGemini: true,
    };
  } catch {
    return {
      script: buildFallbackPitchScript(prospect),
      usedGemini: false,
    };
  }
}
