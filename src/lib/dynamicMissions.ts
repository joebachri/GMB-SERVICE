import { getTradeTemplates } from '../data/trades';
import type {
  AppTab,
  BusinessProfile,
  ReviewsSubTab,
  Trade,
  VisibilitySubTab,
} from '../types';

export interface DynamicWeeklyMission {
  id: string;
  titre: string;
  detail: string;
  dureeEstimee: string;
  actionTab?: AppTab;
  reviewsSubTab?: ReviewsSubTab;
  visibilitySubTab?: VisibilitySubTab;
  actionLabel?: string;
}

export function buildDynamicWeeklyMissions(params: {
  profile: BusinessProfile;
  trade: Trade;
  pendingReviewsCount: number;
  hasWeeklyPost: boolean;
  hasRecentScan: boolean;
}): DynamicWeeklyMission[] {
  const { missions: fallbackMissions } = getTradeTemplates(params.trade, params.profile.ville);
  const result: DynamicWeeklyMission[] = [];

  // 1. Priorité aux avis clients en attente de réponse
  if (params.pendingReviewsCount > 0) {
    result.push({
      id: 'dyn-reply-reviews',
      titre: `Répondre ${
        params.pendingReviewsCount === 1
          ? 'au nouvel avis en attente'
          : `aux ${params.pendingReviewsCount} avis en attente`
      }`,
      detail: `Des clients viennent de vous noter : utilisez la réponse IA personnalisée en 1 clic pour montrer votre réactivité.`,
      dureeEstimee: '2 min',
      actionTab: 'avis',
      reviewsSubTab: 'replies',
      actionLabel: 'Répondre maintenant',
    });
  } else {
    result.push({
      id: fallbackMissions[1].id,
      titre: fallbackMissions[1].titre,
      detail: fallbackMissions[1].detail,
      dureeEstimee: fallbackMissions[1].dureeEstimee,
      actionTab: 'avis',
      reviewsSubTab: 'send',
      actionLabel: 'Envoyer une demande',
    });
  }

  // 2. Photo chantier / salon ou actualité Google de la semaine
  if (!params.hasWeeklyPost) {
    const isStorefront = params.trade.zoneType === 'storefront';
    result.push({
      id: 'dyn-weekly-photo',
      titre: isStorefront
        ? 'Envoyer 1 photo de votre salon ou boutique'
        : 'Envoyer 1 photo de chantier ou réalisation',
      detail:
        'Ajoutez une photo récente ou générez votre actualité de la semaine : l’IA vérifie la netteté et prépare la légende Google.',
      dureeEstimee: '2 min',
      actionTab: 'visibilite',
      visibilitySubTab: 'posts',
      actionLabel: 'Ajouter une photo',
    });
  } else {
    result.push({
      id: fallbackMissions[0].id,
      titre: fallbackMissions[0].titre,
      detail: fallbackMissions[0].detail,
      dureeEstimee: fallbackMissions[0].dureeEstimee,
      actionTab: 'visibilite',
      visibilitySubTab: 'posts',
      actionLabel: 'Voir mes publications',
    });
  }

  // 3. Santé de fiche / Carte de visibilité / Lien Google
  if (!params.profile.googleReviewUrl?.trim()) {
    result.push({
      id: 'dyn-set-google-link',
      titre: 'Enregistrer votre lien direct d’avis Google',
      detail:
        'Ajoutez votre lien Google dans Mon Compte pour que vos demandes WhatsApp et votre affiche QR ouvrent directement le formulaire d’avis.',
      dureeEstimee: '1 min',
      actionTab: 'compte',
      actionLabel: 'Configurer',
    });
  } else if (!params.hasRecentScan) {
    result.push({
      id: 'dyn-launch-visibility-scan',
      titre: `Vérifier votre position dans ${params.profile.ville.split('&')[0].trim()}`,
      detail:
        'Lancez une carte de visibilité pour voir dans quels quartiers vous êtes déjà dans les 3 premiers.',
      dureeEstimee: '1 min',
      actionTab: 'visibilite',
      visibilitySubTab: 'map',
      actionLabel: 'Voir la carte',
    });
  } else {
    result.push({
      id: fallbackMissions[2].id,
      titre: fallbackMissions[2].titre,
      detail: fallbackMissions[2].detail,
      dureeEstimee: fallbackMissions[2].dureeEstimee,
      actionTab: 'visibilite',
      visibilitySubTab: 'protection',
      actionLabel: 'Vérifier la fiche',
    });
  }

  return result;
}
