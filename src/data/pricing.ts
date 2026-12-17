import type { BillingCurrency, BillingCycle } from '../types';

export const DEFAULT_CURRENCY: BillingCurrency = 'EUR';

export const CURRENCY_SETTINGS: Record<
  BillingCurrency,
  {
    code: BillingCurrency;
    symbol: string;
    label: string;
    essentielMonthly: number;
    essentielYearly: number;
    autopiloteMonthly: number;
    autopiloteYearly: number;
  }
> = {
  EUR: {
    code: 'EUR',
    symbol: '€',
    label: 'EUR (€)',
    essentielMonthly: 29,
    essentielYearly: 24,
    autopiloteMonthly: 59,
    autopiloteYearly: 49,
  },
  MAD: {
    code: 'MAD',
    symbol: 'DH',
    label: 'MAD (DH)',
    essentielMonthly: 290,
    essentielYearly: 240,
    autopiloteMonthly: 590,
    autopiloteYearly: 490,
  },
  USD: {
    code: 'USD',
    symbol: '$',
    label: 'USD ($)',
    essentielMonthly: 29,
    essentielYearly: 24,
    autopiloteMonthly: 59,
    autopiloteYearly: 49,
  },
};

export function formatPlanPrice(
  plan: 'essentiel' | 'autopilote',
  cycle: BillingCycle,
  currency: BillingCurrency = DEFAULT_CURRENCY
): { amount: number; symbol: string; formatted: string } {
  const cfg = CURRENCY_SETTINGS[currency];
  const amount =
    plan === 'essentiel'
      ? cycle === 'yearly'
        ? cfg.essentielYearly
        : cfg.essentielMonthly
      : cycle === 'yearly'
        ? cfg.autopiloteYearly
        : cfg.autopiloteMonthly;

  const formatted =
    currency === 'USD' ? `${cfg.symbol}${amount}` : `${amount} ${cfg.symbol}`;

  return { amount, symbol: cfg.symbol, formatted };
}

export interface PlanDefinition {
  id: 'essentiel' | 'autopilote';
  name: string;
  tagline: string;
  recommended?: boolean;
  features: string[];
}

export const PRICING_PLANS: PlanDefinition[] = [
  {
    id: 'essentiel',
    name: 'Essentiel',
    tagline: 'Pour démarrer vite et obtenir vos premiers avis 5 étoiles chaque semaine.',
    features: [
      '1 établissement géré',
      '2 cartes de visibilité locale / mois',
      'Jusqu’à 50 demandes d’avis / mois (WhatsApp, Email & photo perso)',
      'Affiche QR Code A4 prête à imprimer & Lien NFC sans contact',
      'Import CSV de vos clients passés',
      'Mini-Site Vitrine 1-clic & Compteur clics / devis (ROI)',
      'Réponses rédigées par l’IA aux avis clients',
    ],
  },
  {
    id: 'autopilote',
    name: 'Autopilote',
    tagline: 'Tout tourne automatiquement pendant que vous êtes sur vos chantiers.',
    recommended: true,
    features: [
      'Tout ce qui est inclus dans Essentiel',
      '8 cartes de visibilité locale / mois',
      'Jusqu’à 200 demandes d’avis / mois',
      'Relances automatiques J+3 / J+7 (stoppées dès avis reçu)',
      'Assistant Photos WhatsApp (note /10) & Publications Google IA',
      'Protection Anti-Sabotage & Anti-Suspension en continu',
      'Suivi Visibilité dans ChatGPT, Gemini & Perplexity',
    ],
  },
];
