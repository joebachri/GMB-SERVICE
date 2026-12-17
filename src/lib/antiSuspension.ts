import type { AntiSuspensionAlert, AuditSummary, Trade } from '../types.ts';

export interface AnalyzeBusinessInput {
  name: string;
  city: string;
  address?: string;
  phone: string;
  whatsappNumber?: string;
  websiteUrl?: string;
  hasNoWebsite?: boolean;
  googleRating?: number;
  reviewCount?: number;
  trade: Trade;
  proofChecklistIds?: string[];
}

export const PROOF_CHECKLIST_ITEMS = [
  {
    id: 'proof-kbis',
    title: 'Registre du commerce / Statut pro (Kbis ou avis INSEE)',
    detail: 'Document officiel prouvant l’existence légale de votre entreprise à votre nom.',
  },
  {
    id: 'proof-utility',
    title: 'Facture télécom, eau ou électricité au nom de l’entreprise',
    detail: 'Facture récente de moins de 3 mois affichant la même adresse ou le même numéro.',
  },
  {
    id: 'proof-photos',
    title: 'Photos du véhicule utilitaire, de l’outillage ou de l’atelier',
    detail: 'Montrez votre matériel, votre enseigne ou votre camion floqué devant vos locaux.',
  },
] as const;

const SUSPICIOUS_NAME_TERMS = [
  'pas cher',
  '24/24',
  '24h/24',
  '7j/7',
  'urgence',
  'urgent',
  'meilleur',
  'numéro 1',
  'numero 1',
  'n°1',
  'promo',
  'gratuit',
  'dépannage rapide',
  'depannage rapide',
];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function analyzeBusinessHealth(input: AnalyzeBusinessInput): AuditSummary {
  const alerts: AntiSuspensionAlert[] = [];
  const strengths: string[] = [];

  const normalizedName = normalize(input.name || '');
  const normalizedCity = normalize((input.city || '').split('&')[0].split('(')[0]);

  // 1. Détection de mots suspects dans le nom commercial
  const matchedTerms = SUSPICIOUS_NAME_TERMS.filter((term) =>
    normalizedName.includes(normalize(term))
  );
  const hasCityStuffed =
    normalizedCity.length >= 3 &&
    normalizedName.includes(normalizedCity) &&
    normalizedName.split(/\s+/).length >= 2;

  if (matchedTerms.length > 0 || hasCityStuffed) {
    const reasons: string[] = [];
    if (matchedTerms.length > 0) {
      reasons.push(`mots promotionnels détectés (${matchedTerms.join(', ')})`);
    }
    if (hasCityStuffed) {
      reasons.push(`nom de la ville (« ${input.city.split('&')[0].trim()} ») inclus dans le nom`);
    }
    alerts.push({
      id: 'alert-name-stuffing',
      severity: 'warning',
      title: 'Nom commercial à simplifier pour éviter un blocage',
      description: `Google sanctionne souvent les noms qui ajoutent des mots descriptifs ou la ville (${reasons.join(' et ')}).`,
      fixHint: 'Utilisez uniquement le vrai nom officiel de votre entreprise tel qu’il figure sur vos papiers.',
    });
  } else if (input.name.trim().length >= 3) {
    strengths.push('Nom officiel clair et conforme aux règles Google');
  }

  // 2. Détection adresse résidentielle pour un métier itinérant (service_area)
  if (input.trade.zoneType === 'service_area' && input.address && input.address.trim().length > 0) {
    alerts.push({
      id: 'alert-residential-address',
      severity: 'warning',
      title: 'Adresse affichée pour un métier de déplacement',
      description:
        'En tant que professionnel qui se déplace chez ses clients, afficher une adresse personnelle non ouverte au public peut entraîner une suspension.',
      fixHint:
        'Masquez votre adresse personnelle sur votre fiche et renseignez uniquement votre zone d’intervention (villes et rayon en km).',
    });
  } else if (input.trade.zoneType === 'storefront' && (!input.address || !input.address.trim())) {
    alerts.push({
      id: 'alert-missing-storefront-address',
      severity: 'warning',
      title: 'Adresse d’accueil manquante',
      description:
        'Vous recevez vos clients sur place : une adresse précise et visible est indispensable pour apparaître sur la carte.',
      fixHint: 'Ajoutez l’adresse complète de votre salon, garage ou atelier dans Mon Compte.',
    });
  } else {
    strengths.push(
      input.trade.zoneType === 'service_area'
        ? 'Zone de déplacement configurée sans exposer d’adresse privée'
        : 'Mode d’accueil cohérent avec votre métier'
    );
  }

  // 3. Téléphone et site web / mini-site
  const hasPhone = Boolean((input.phone || '').trim().length >= 8);
  const hasWebsite = Boolean(!input.hasNoWebsite && (input.websiteUrl || '').trim().length >= 4);

  if (!hasPhone) {
    alerts.push({
      id: 'alert-missing-phone',
      severity: 'warning',
      title: 'Numéro de téléphone manquant',
      description:
        'Sans numéro de téléphone direct, vos clients ne peuvent pas vous appeler ni vous joindre sur WhatsApp.',
      fixHint: 'Renseignez votre numéro professionnel mobile ou fixe.',
    });
  } else {
    strengths.push('Numéro d’appel direct renseigné');
  }

  if (!hasWebsite) {
    alerts.push({
      id: 'alert-no-website',
      severity: 'info',
      title: 'Aucun site web lié à votre fiche',
      description:
        'Les fiches sans site web inspirent moins confiance aux nouveaux clients. Votre Mini-Site Business Pro Local peut remplacer un site classique dès aujourd’hui.',
      fixHint: 'Activez le lien de votre Mini-Site sur votre fiche Google.',
    });
  } else {
    strengths.push('Site web renseigné pour rassurer vos clients');
  }

  // Calcul du Score de Santé /100 (pédagogique et transparent)
  let score = 45;
  if (input.name.trim().length >= 3) score += 10;
  if (input.city.trim().length >= 2) score += 10;
  if (hasPhone) score += 15;
  if (hasWebsite) score += 10;
  else score += 4; // Le Mini-Site compense partiellement

  const rating = Number(input.googleRating ?? 0);
  const reviews = Number(input.reviewCount ?? 0);
  if (rating >= 4.5) score += 6;
  else if (rating >= 4.0) score += 3;

  if (reviews >= 30) score += 6;
  else if (reviews >= 10) score += 4;
  else if (reviews >= 1) score += 2;

  // Pénalités liées aux alertes de conformité
  const warningCount = alerts.filter((a) => a.severity === 'warning').length;
  score -= warningCount * 12;

  const clampedScore = Math.max(25, Math.min(100, Math.round(score)));
  const hasBlockingAlerts = warningCount > 0;

  return {
    healthScore: clampedScore,
    status: hasBlockingAlerts ? 'attention' : 'safe',
    statusLabel: hasBlockingAlerts ? 'Points à corriger avant validation' : 'Fiche sûre',
    alerts,
    strengths,
    proofChecklistIds: input.proofChecklistIds ?? [],
  };
}
