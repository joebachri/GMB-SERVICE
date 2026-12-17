import type { BusinessProfile, DemoProfileId } from '../types.ts';

export const DEMO_PROFILES: Record<DemoProfileId, BusinessProfile> = {
  'atlas-menuiserie': {
    id: 'atlas-menuiserie',
    slug: 'menuiserie-atlas',
    labelCourt: 'Menuiserie & Agencement Atlas',
    nomEntreprise: 'Menuiserie & Agencement Atlas',
    metierId: 'menuisier',
    telephone: '06 45 82 19 30',
    whatsappNumber: '06 45 82 19 30',
    ville: 'Lyon & agglomération (30 km)',
    cooldownDays: 45,
    noteGoogle: 4.8,
    nombreAvis: 47,
    clicsMois: 68,
    scoreSante: 82,
    missionsTermineesIds: ['menuisier-mission-1'],
    avisRecents: [
      {
        id: 'av-1',
        auteur: 'Laurent M.',
        note: 5,
        date: 'Il y a 3 jours',
        commentaire:
          'Pose d’un placard sur mesure et de 3 portes intérieures. Travail très propre, chantier laissé impeccable.',
        repondu: true,
      },
      {
        id: 'av-2',
        auteur: 'Sophie D.',
        note: 5,
        date: 'Il y a 9 jours',
        commentaire:
          'Ponctuel et de très bon conseil pour notre agencement en chêne. Je recommande sans hésiter.',
        repondu: false,
      },
      {
        id: 'av-3',
        auteur: 'Marc B.',
        note: 4,
        date: 'Il y a 2 semaines',
        commentaire:
          'Réparation rapide de notre porte d’entrée en bois massif. Devis respecté à l’euro près.',
        repondu: true,
      },
    ],
  },
  'atelier-coiffure': {
    id: 'atelier-coiffure',
    slug: 'atelier-coiffure',
    labelCourt: 'Atelier Coiffure & Style',
    nomEntreprise: 'Atelier Coiffure & Style',
    metierId: 'coiffeur',
    telephone: '05 56 34 78 12',
    whatsappNumber: '06 56 34 78 12',
    ville: 'Bordeaux',
    adresse: '18 rue des Remparts, 33000 Bordeaux',
    cooldownDays: 45,
    noteGoogle: 4.6,
    nombreAvis: 112,
    clicsMois: 143,
    scoreSante: 88,
    missionsTermineesIds: ['coiffeur-mission-1', 'coiffeur-mission-2'],
    avisRecents: [
      {
        id: 'av-4',
        auteur: 'Camille R.',
        note: 5,
        date: 'Hier',
        commentaire:
          'Accueil chaleureux, coupe exactement comme demandée et aucun temps d’attente. Mon salon préféré !',
        repondu: false,
      },
      {
        id: 'av-5',
        auteur: 'Nadia L.',
        note: 5,
        date: 'Il y a 5 jours',
        commentaire:
          'Balayage lumineux et naturel, équipe à l’écoute et très pro.',
        repondu: true,
      },
      {
        id: 'av-6',
        auteur: 'Thomas G.',
        note: 4,
        date: 'Il y a 11 jours',
        commentaire:
          'Coupe homme rapide et soignée entre midi et deux. Pratique pour se garer juste devant.',
        repondu: true,
      },
    ],
  },
};
