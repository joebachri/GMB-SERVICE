import type { Trade, TradeTemplates } from '../types.ts';

export const TRADE_CATEGORIES: string[] = [
  'Gros œuvre & Bâtiment',
  'Bois, Menuiserie & Agencement',
  'Métal, Usinage & Structures',
  'Automobile, Mécanique & Engins',
  'Énergie, Climat, Technique & Maintenance',
  'Extérieurs, Paysage & Entretien',
  'Rénovation, Fermetures & Dépannage',
  "Métiers d'art, Textile, Cuir & Sur-mesure",
  'Coiffure & Services de proximité',
];

export const TRADES: Trade[] = [
  // 1. Gros œuvre & Bâtiment
  { id: 'charpentier', name: 'Charpentier', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'electricien', name: 'Électricien', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'plombier', name: 'Plombier', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'macon', name: 'Maçon', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'briqueteur', name: 'Briqueteur', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'couvreur', name: 'Couvreur', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'peintre-en-batiment', name: 'Peintre en bâtiment', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'poseur-de-plaques-de-platre', name: 'Poseur de plaques de plâtre', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'carreleur', name: 'Carreleur', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'poseur-de-revetements-de-sol', name: 'Poseur de revêtements de sol', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'finisseur-de-beton', name: 'Finisseur de béton', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'soudeur', name: 'Soudeur', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'metallier', name: 'Métallier', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'vitrier', name: 'Vitrier', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'installateur-d-isolation', name: "Installateur d'isolation", category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'demolisseur', name: 'Démolisseur', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },
  { id: 'inspecteur-en-batiment', name: 'Inspecteur en bâtiment', category: 'Gros œuvre & Bâtiment', zoneType: 'service_area' },

  // 2. Bois, Menuiserie & Agencement
  { id: 'menuisier', name: 'Menuisier', category: 'Bois, Menuiserie & Agencement', zoneType: 'service_area' },
  { id: 'ebeniste', name: 'Ébéniste', category: 'Bois, Menuiserie & Agencement', zoneType: 'hybrid' },
  { id: 'fabricant-de-meubles', name: 'Fabricant de meubles', category: 'Bois, Menuiserie & Agencement', zoneType: 'hybrid' },
  { id: 'reparateur-de-meubles', name: 'Réparateur de meubles', category: 'Bois, Menuiserie & Agencement', zoneType: 'hybrid' },
  { id: 'menuisier-d-agencement', name: "Menuisier d'agencement", category: 'Bois, Menuiserie & Agencement', zoneType: 'service_area' },
  { id: 'sculpteur-sur-bois', name: 'Sculpteur sur bois', category: 'Bois, Menuiserie & Agencement', zoneType: 'hybrid' },
  { id: 'parqueteur', name: 'Parqueteur', category: 'Bois, Menuiserie & Agencement', zoneType: 'service_area' },
  { id: 'fabricant-d-escaliers', name: "Fabricant d'escaliers", category: 'Bois, Menuiserie & Agencement', zoneType: 'service_area' },
  { id: 'monteur-de-meubles', name: 'Monteur de meubles', category: 'Bois, Menuiserie & Agencement', zoneType: 'service_area' },

  // 3. Métal, Usinage & Structures
  { id: 'forgeron', name: 'Forgeron', category: 'Métal, Usinage & Structures', zoneType: 'hybrid' },
  { id: 'fabricant-de-structures-metalliques', name: 'Fabricant de structures métalliques', category: 'Métal, Usinage & Structures', zoneType: 'service_area' },
  { id: 'metallurgiste', name: 'Métallurgiste', category: 'Métal, Usinage & Structures', zoneType: 'hybrid' },
  { id: 'tourneur-fraiseur', name: 'Tourneur-fraiseur', category: 'Métal, Usinage & Structures', zoneType: 'storefront' },
  { id: 'operateur-cnc', name: 'Opérateur CNC', category: 'Métal, Usinage & Structures', zoneType: 'storefront' },
  { id: 'chaudronnier', name: 'Chaudronnier', category: 'Métal, Usinage & Structures', zoneType: 'hybrid' },
  { id: 'polisseur-de-metaux', name: 'Polisseur de métaux', category: 'Métal, Usinage & Structures', zoneType: 'storefront' },
  { id: 'finisseur-de-metaux', name: 'Finisseur de métaux', category: 'Métal, Usinage & Structures', zoneType: 'storefront' },
  { id: 'serrurier', name: 'Serrurier', category: 'Métal, Usinage & Structures', zoneType: 'service_area' },
  { id: 'coutelier', name: 'Coutelier', category: 'Métal, Usinage & Structures', zoneType: 'storefront' },

  // 4. Automobile, Mécanique & Engins
  { id: 'mecanicien-automobile', name: 'Mécanicien automobile', category: 'Automobile, Mécanique & Engins', zoneType: 'storefront' },
  { id: 'mecanicien-diesel', name: 'Mécanicien diesel', category: 'Automobile, Mécanique & Engins', zoneType: 'storefront' },
  { id: 'mecanicien-motocycle', name: 'Mécanicien motocycle', category: 'Automobile, Mécanique & Engins', zoneType: 'storefront' },
  { id: 'carrossier', name: 'Carrossier', category: 'Automobile, Mécanique & Engins', zoneType: 'storefront' },
  { id: 'peintre-automobile', name: 'Peintre automobile', category: 'Automobile, Mécanique & Engins', zoneType: 'storefront' },
  { id: 'technicien-pneumatique', name: 'Technicien pneumatique', category: 'Automobile, Mécanique & Engins', zoneType: 'hybrid' },
  { id: 'mecanicien-de-petits-moteurs', name: 'Mécanicien de petits moteurs', category: 'Automobile, Mécanique & Engins', zoneType: 'storefront' },
  { id: 'conducteur-de-machines-industrielles', name: 'Conducteur de machines industrielles', category: 'Automobile, Mécanique & Engins', zoneType: 'service_area' },
  { id: 'technicien-en-equipements-de-garage', name: 'Technicien en équipements de garage', category: 'Automobile, Mécanique & Engins', zoneType: 'service_area' },

  // 5. Énergie, Climat, Technique & Maintenance
  { id: 'technicien-en-chauffage-et-climatisation', name: 'Technicien en chauffage et climatisation', category: 'Énergie, Climat, Technique & Maintenance', zoneType: 'service_area' },
  { id: 'technicien-frigoriste', name: 'Technicien frigoriste', category: 'Énergie, Climat, Technique & Maintenance', zoneType: 'service_area' },
  { id: 'reparateur-d-appareils-electromenagers', name: "Réparateur d'appareils électroménagers", category: 'Énergie, Climat, Technique & Maintenance', zoneType: 'service_area' },
  { id: 'installateur-d-electromenager', name: "Installateur d'électroménager", category: 'Énergie, Climat, Technique & Maintenance', zoneType: 'service_area' },
  { id: 'installateur-de-panneaux-solaires', name: 'Installateur de panneaux solaires', category: 'Énergie, Climat, Technique & Maintenance', zoneType: 'service_area' },
  { id: 'installateur-de-systemes-de-securite', name: 'Installateur de systèmes de sécurité', category: 'Énergie, Climat, Technique & Maintenance', zoneType: 'service_area' },
  { id: 'installateur-de-videosurveillance', name: 'Installateur de vidéosurveillance', category: 'Énergie, Climat, Technique & Maintenance', zoneType: 'service_area' },
  { id: 'technicien-en-fibre-optique', name: 'Technicien en fibre optique', category: 'Énergie, Climat, Technique & Maintenance', zoneType: 'service_area' },
  { id: 'mecanicien-d-ascenseurs', name: "Mécanicien d'ascenseurs", category: 'Énergie, Climat, Technique & Maintenance', zoneType: 'service_area' },
  { id: 'technicien-de-groupes-electrogenes', name: 'Technicien de groupes électrogènes', category: 'Énergie, Climat, Technique & Maintenance', zoneType: 'service_area' },
  { id: 'technicien-de-maintenance-industrielle', name: 'Technicien de maintenance industrielle', category: 'Énergie, Climat, Technique & Maintenance', zoneType: 'service_area' },

  // 6. Extérieurs, Paysage & Entretien
  { id: 'paysagiste', name: 'Paysagiste', category: 'Extérieurs, Paysage & Entretien', zoneType: 'service_area' },
  { id: 'jardinier', name: 'Jardinier', category: 'Extérieurs, Paysage & Entretien', zoneType: 'service_area' },
  { id: 'arboriste-grimpeur', name: 'Arboriste-grimpeur', category: 'Extérieurs, Paysage & Entretien', zoneType: 'service_area' },
  { id: 'elagueur', name: 'Élagueur', category: 'Extérieurs, Paysage & Entretien', zoneType: 'service_area' },
  { id: 'installateur-de-clotures', name: 'Installateur de clôtures', category: 'Extérieurs, Paysage & Entretien', zoneType: 'service_area' },
  { id: 'technicien-en-irrigation', name: 'Technicien en irrigation', category: 'Extérieurs, Paysage & Entretien', zoneType: 'service_area' },
  { id: 'technicien-de-piscine', name: 'Technicien de piscine', category: 'Extérieurs, Paysage & Entretien', zoneType: 'service_area' },
  { id: 'poseur-de-paves', name: 'Poseur de pavés', category: 'Extérieurs, Paysage & Entretien', zoneType: 'service_area' },
  { id: 'agent-de-nettoyage-haute-pression', name: 'Agent de nettoyage haute pression', category: 'Extérieurs, Paysage & Entretien', zoneType: 'service_area' },
  { id: 'technicien-antiparasitaire', name: 'Technicien antiparasitaire', category: 'Extérieurs, Paysage & Entretien', zoneType: 'service_area' },
  { id: 'laveur-de-vitres', name: 'Laveur de vitres', category: 'Extérieurs, Paysage & Entretien', zoneType: 'service_area' },
  { id: 'ramoneur', name: 'Ramoneur', category: 'Extérieurs, Paysage & Entretien', zoneType: 'service_area' },

  // 7. Rénovation, Fermetures & Dépannage
  { id: 'homme-a-tout-faire', name: 'Homme à tout faire', category: 'Rénovation, Fermetures & Dépannage', zoneType: 'service_area' },
  { id: 'entrepreneur-en-renovation-residentielle', name: 'Entrepreneur en rénovation résidentielle', category: 'Rénovation, Fermetures & Dépannage', zoneType: 'service_area' },
  { id: 'installateur-de-portes', name: 'Installateur de portes', category: 'Rénovation, Fermetures & Dépannage', zoneType: 'service_area' },
  { id: 'installateur-de-fenetres', name: 'Installateur de fenêtres', category: 'Rénovation, Fermetures & Dépannage', zoneType: 'service_area' },
  { id: 'technicien-en-portes-de-garage', name: 'Technicien en portes de garage', category: 'Rénovation, Fermetures & Dépannage', zoneType: 'service_area' },

  // 8. Métiers d'art, Textile, Cuir & Sur-mesure
  { id: 'artisan-du-cuir', name: 'Artisan du cuir', category: "Métiers d'art, Textile, Cuir & Sur-mesure", zoneType: 'storefront' },
  { id: 'cordonnier', name: 'Cordonnier', category: "Métiers d'art, Textile, Cuir & Sur-mesure", zoneType: 'storefront' },
  { id: 'tapissier-decorateur', name: 'Tapissier-décorateur', category: "Métiers d'art, Textile, Cuir & Sur-mesure", zoneType: 'hybrid' },
  { id: 'tailleur', name: 'Tailleur', category: "Métiers d'art, Textile, Cuir & Sur-mesure", zoneType: 'storefront' },
  { id: 'couturier', name: 'Couturier', category: "Métiers d'art, Textile, Cuir & Sur-mesure", zoneType: 'storefront' },
  { id: 'bijoutier', name: 'Bijoutier', category: "Métiers d'art, Textile, Cuir & Sur-mesure", zoneType: 'storefront' },
  { id: 'horloger', name: 'Horloger', category: "Métiers d'art, Textile, Cuir & Sur-mesure", zoneType: 'storefront' },
  { id: 'potier', name: 'Potier', category: "Métiers d'art, Textile, Cuir & Sur-mesure", zoneType: 'storefront' },
  { id: 'ceramiste', name: 'Céramiste', category: "Métiers d'art, Textile, Cuir & Sur-mesure", zoneType: 'storefront' },
  { id: 'souffleur-de-verre', name: 'Souffleur de verre', category: "Métiers d'art, Textile, Cuir & Sur-mesure", zoneType: 'storefront' },
  { id: 'graveur', name: 'Graveur', category: "Métiers d'art, Textile, Cuir & Sur-mesure", zoneType: 'storefront' },
  { id: 'encadreur', name: 'Encadreur', category: "Métiers d'art, Textile, Cuir & Sur-mesure", zoneType: 'storefront' },
  { id: 'fabricant-d-enseignes', name: "Fabricant d'enseignes", category: "Métiers d'art, Textile, Cuir & Sur-mesure", zoneType: 'hybrid' },
  { id: 'reparateur-de-garnitures-et-de-tissus-d-ameublement', name: "Réparateur de garnitures et de tissus d'ameublement", category: "Métiers d'art, Textile, Cuir & Sur-mesure", zoneType: 'hybrid' },

  // 9. Coiffure & Services de proximité
  { id: 'coiffeur', name: 'Coiffeur', category: 'Coiffure & Services de proximité', zoneType: 'storefront' },
  { id: 'barbier', name: 'Barbier', category: 'Coiffure & Services de proximité', zoneType: 'storefront' },
  { id: 'estheticienne', name: 'Esthéticienne', category: 'Coiffure & Services de proximité', zoneType: 'storefront' },
];

export function getTradeById(id: string, customTrades: Trade[] = []): Trade {
  return (
    customTrades.find((t) => t.id === id) ??
    TRADES.find((t) => t.id === id) ??
    TRADES[0]
  );
}

export function getZoneLabel(zoneType: Trade['zoneType']): string {
  switch (zoneType) {
    case 'service_area':
      return 'Intervention sur site / chez le client';
    case 'storefront':
      return 'Accueil en atelier / salon / local';
    case 'hybrid':
      return 'Atelier fixe & interventions sur place';
  }
}

export function getTradeTemplates(trade: Trade, city?: string): TradeTemplates {
  const lowerName = trade.name.toLowerCase();
  const cleanCity = city ? city.split('&')[0].split('(')[0].trim() : '';
  const citySuffix = cleanCity ? ` ${cleanCity}` : ' autour de moi';

  const thirdKeyword =
    trade.zoneType === 'storefront'
      ? `tarif et rendez-vous ${lowerName}${citySuffix}`
      : `devis ${lowerName}${citySuffix}`;

  const keywords: [string, string, string] = [
    `${lowerName} près de moi`,
    `meilleur ${lowerName}${citySuffix}`,
    thirdKeyword,
  ];

  if (trade.zoneType === 'storefront') {
    return {
      keywords,
      missions: [
        {
          id: `${trade.id}-mission-1`,
          titre: `Publier 2 photos récentes de votre espace ${lowerName} et d'une réalisation`,
          detail: `Montrez votre accueil (comptoir, poste de travail ou atelier de ${lowerName}) avec une belle lumière du jour pour rassurer vos nouveaux clients.`,
          dureeEstimee: '3 min',
        },
        {
          id: `${trade.id}-mission-2`,
          titre: 'Proposer votre QR code ou lien NFC au comptoir après chaque prestation',
          detail: `Invitez votre client satisfait à laisser un avis Google en 20 secondes pendant l'encaissement ou la remise du travail.`,
          dureeEstimee: '1 min',
        },
        {
          id: `${trade.id}-mission-3`,
          titre: `Vérifier vos horaires d'ouverture et l'accès à votre adresse (${trade.category})`,
          detail: `Assurez-vous que vos horaires de la semaine, jours fériés et infos de stationnement ou prise de rendez-vous sont exacts.`,
          dureeEstimee: '2 min',
        },
      ],
    };
  }

  if (trade.zoneType === 'hybrid') {
    return {
      keywords,
      missions: [
        {
          id: `${trade.id}-mission-1`,
          titre: `Photographier une création ou réparation de ${lowerName} (atelier et pose)`,
          detail: `Partagez une photo en cours de fabrication à l'atelier et une photo du résultat livré ou installé chez le client.`,
          dureeEstimee: '4 min',
        },
        {
          id: `${trade.id}-mission-2`,
          titre: 'Envoyer une demande d’avis Google à votre dernier client livré',
          detail: `Utilisez le message SMS ou WhatsApp pré-rempli dès la remise de la pièce ou la fin de l'installation.`,
          dureeEstimee: '2 min',
        },
        {
          id: `${trade.id}-mission-3`,
          titre: `Préciser votre adresse d'atelier et votre rayon de déplacement`,
          detail: `Indiquez clairement quand les clients peuvent venir sur place et dans quelles communes vous intervenez (${trade.category}).`,
          dureeEstimee: '3 min',
        },
      ],
    };
  }

  // service_area
  return {
    keywords,
    missions: [
      {
        id: `${trade.id}-mission-1`,
        titre: `Prendre 2 photos avant / après d'une intervention de ${lowerName}`,
        detail: `Avant de ranger vos outils sur chantier, capturez le résultat fini et propre : c'est la preuve la plus convaincante pour vos futurs clients.`,
        dureeEstimee: '3 min',
      },
      {
        id: `${trade.id}-mission-2`,
        titre: 'Envoyer une demande d’avis par SMS au dernier client dépanné ou livré',
        detail: `Un message simple juste après votre départ permet d'obtenir un nouvel avis Google pendant que la satisfaction est au maximum.`,
        dureeEstimee: '2 min',
      },
      {
        id: `${trade.id}-mission-3`,
        titre: `Vérifier votre zone d'intervention et vos disponibilités (${trade.category})`,
        detail: `Confirmez les villes principales desservies autour de votre base et vérifiez que votre numéro d'appel direct est à jour.`,
        dureeEstimee: '3 min',
      },
    ],
  };
}
