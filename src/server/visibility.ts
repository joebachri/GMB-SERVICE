import crypto from 'crypto';
import type {
  BusinessProfile,
  GridSize,
  RadiusKm,
  Trade,
  VisibilityCompetitor,
  VisibilityGridPoint,
  VisibilityScan,
} from '../types.ts';

const CITY_COORDS: Record<string, { lat: number; lng: number }> = {
  paris: { lat: 48.8566, lng: 2.3522 },
  lyon: { lat: 45.764, lng: 4.8357 },
  bordeaux: { lat: 44.8378, lng: -0.5792 },
  marseille: { lat: 43.2965, lng: 5.3698 },
  toulouse: { lat: 43.6047, lng: 1.4442 },
  nice: { lat: 43.7102, lng: 7.262 },
  nantes: { lat: 47.2184, lng: -1.5536 },
  strasbourg: { lat: 48.5734, lng: 7.7521 },
  montpellier: { lat: 43.6108, lng: 3.8767 },
  lille: { lat: 50.6292, lng: 3.0573 },
  rennes: { lat: 48.1173, lng: -1.6778 },
  grenoble: { lat: 45.1885, lng: 5.7245 },
  reims: { lat: 49.2583, lng: 4.0317 },
  toulon: { lat: 43.1242, lng: 5.928 },
  angers: { lat: 47.4784, lng: -0.5632 },
  dijon: { lat: 47.322, lng: 5.0415 },
  nimes: { lat: 43.8367, lng: 4.3601 },
  'clermont-ferrand': { lat: 45.7772, lng: 3.087 },
  'aix-en-provence': { lat: 43.5297, lng: 5.4474 },
  tours: { lat: 47.3941, lng: 0.6848 },
  annecy: { lat: 45.8992, lng: 6.1294 },
  villeurbanne: { lat: 45.7719, lng: 4.8902 },
  rouen: { lat: 49.4432, lng: 1.0999 },
  metz: { lat: 49.1193, lng: 6.1757 },
  nancy: { lat: 48.6921, lng: 6.1844 },
  orleans: { lat: 47.9029, lng: 1.9093 },
  caen: { lat: 49.1829, lng: -0.3707 },
  avignon: { lat: 43.9493, lng: 4.8055 },
  perpignan: { lat: 42.6887, lng: 2.8948 },
  brest: { lat: 48.3904, lng: -4.4861 },
};

function normalizeCityKey(rawCity: string): string {
  return rawCity
    .split('&')[0]
    .split('(')[0]
    .split(',')[0]
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function resolveCityCoordinates(city: string): { lat: number; lng: number } {
  const key = normalizeCityKey(city);
  for (const [known, coords] of Object.entries(CITY_COORDS)) {
    if (key.includes(known)) {
      return coords;
    }
  }
  // Fallback déterministe centré en France métropolitaine
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  const latOffset = ((hash % 400) - 200) / 100; // -2.0 à +2.0
  const lngOffset = (((hash >> 4) % 400) - 200) / 100;
  return {
    lat: Number((46.6 + latOffset).toFixed(4)),
    lng: Number((2.4 + lngOffset).toFixed(4)),
  };
}

function getDirectionalLabel(row: number, col: number, gridSize: GridSize): string {
  const center = Math.floor(gridSize / 2);
  if (row === center && col === center) return 'Centre-ville';
  const ns = row < center ? 'Nord' : row > center ? 'Sud' : '';
  const ew = col < center ? 'Ouest' : col > center ? 'Est' : '';
  return [ns, ew].filter(Boolean).join('-') || 'Secteur';
}

export function computeGridCoordinates(
  centerLat: number,
  centerLng: number,
  gridSize: GridSize,
  radiusKm: RadiusKm
): Array<{ id: string; row: number; col: number; lat: number; lng: number; areaLabel: string; distanceRatio: number }> {
  const points: Array<{
    id: string;
    row: number;
    col: number;
    lat: number;
    lng: number;
    areaLabel: string;
    distanceRatio: number;
  }> = [];

  const half = (gridSize - 1) / 2;
  const kmPerDegLat = 111.32;
  const kmPerDegLng = 111.32 * Math.cos((centerLat * Math.PI) / 180);

  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      // r=0 est au Nord (+dy), r=gridSize-1 au Sud (-dy)
      const normY = (half - r) / half; // +1 (Nord) à -1 (Sud)
      const normX = (c - half) / half; // -1 (Ouest) à +1 (Est)
      const dyKm = normY * radiusKm;
      const dxKm = normX * radiusKm;

      const lat = Number((centerLat + dyKm / kmPerDegLat).toFixed(5));
      const lng = Number((centerLng + dxKm / kmPerDegLng).toFixed(5));
      const distanceRatio = Math.min(1.42, Math.hypot(normX, normY));

      points.push({
        id: `pt-${r}-${c}`,
        row: r,
        col: c,
        lat,
        lng,
        areaLabel: getDirectionalLabel(r, c, gridSize),
        distanceRatio,
      });
    }
  }
  return points;
}

function buildLocalCompetitors(
  business: BusinessProfile,
  trade: Trade
): VisibilityCompetitor[] {
  const cleanCity = business.ville.split('&')[0].split('(')[0].trim() || 'Centre';
  const tradeShort = trade.name.split(' ')[0];
  const baseReviews = Math.max(18, business.nombreAvis || 24);

  if (trade.id === 'menuisier' || trade.category.includes('Menuiserie')) {
    return [
      {
        name: `Atelier Bois ${cleanCity}`,
        rating: 4.9,
        reviewCount: baseReviews + 29,
      },
      {
        name: `Menuiserie des Confluences`,
        rating: 4.7,
        reviewCount: baseReviews + 12,
      },
      {
        name: `Artisans & Agencement ${cleanCity}`,
        rating: 4.6,
        reviewCount: Math.max(12, baseReviews - 6),
      },
    ];
  }

  if (trade.id === 'coiffeur' || trade.id === 'barbier') {
    return [
      {
        name: `Maison Éclat ${cleanCity}`,
        rating: 4.8,
        reviewCount: baseReviews + 38,
      },
      {
        name: `Studio Prestige Coiffure`,
        rating: 4.7,
        reviewCount: baseReviews + 14,
      },
      {
        name: `Le Salon du Quartier`,
        rating: 4.5,
        reviewCount: Math.max(15, baseReviews - 11),
      },
    ];
  }

  return [
    {
      name: `${tradeShort} Services ${cleanCity}`,
      rating: 4.8,
      reviewCount: baseReviews + 24,
    },
    {
      name: `Établissements ${cleanCity} Pro`,
      rating: 4.7,
      reviewCount: baseReviews + 11,
    },
    {
      name: `Atelier ${tradeShort} & Fils`,
      rating: 4.5,
      reviewCount: Math.max(10, baseReviews - 7),
    },
  ];
}

function deterministicScore(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (Math.abs(hash) % 1000) / 1000;
}

async function queryDataForSeoPoint(
  login: string,
  password: string,
  keyword: string,
  lat: number,
  lng: number,
  businessName: string
): Promise<{ rank: number; top3: VisibilityCompetitor[] }> {
  const credentials = Buffer.from(`${login}:${password}`).toString('base64');
  const response = await fetch(
    'https://api.dataforseo.com/v3/serp/google/maps/live/advanced',
    {
      method: 'POST',
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify([
        {
          keyword,
          location_coordinate: `${lat.toFixed(6)},${lng.toFixed(6)},14z`,
          language_code: 'fr',
          device: 'desktop',
          depth: 20,
        },
      ]),
    }
  );

  if (!response.ok) {
    throw new Error(`DataForSEO HTTP ${response.status}`);
  }

  const data = (await response.json()) as {
    tasks?: Array<{
      result?: Array<{
        items?: Array<{
          type?: string;
          rank_group?: number;
          title?: string;
          rating?: { value?: number; votes_count?: number };
        }>;
      }>;
    }>;
  };

  const items = data.tasks?.[0]?.result?.[0]?.items ?? [];
  const mapsItems = items.filter((item) => item.title && typeof item.rank_group === 'number');

  const normalizedBiz = businessName.toLowerCase().trim();
  const matched = mapsItems.find((item) =>
    (item.title ?? '').toLowerCase().includes(normalizedBiz)
  );

  const top3: VisibilityCompetitor[] = mapsItems.slice(0, 3).map((item, index) => ({
    name: item.title ?? 'Professionnel local',
    rating: Number(item.rating?.value ?? 4.5),
    reviewCount: Number(item.rating?.votes_count ?? 15),
    rank: Number(item.rank_group ?? index + 1),
  }));

  return {
    rank: matched?.rank_group ? Number(matched.rank_group) : 15,
    top3,
  };
}

export async function executeVisibilityScan(params: {
  business: BusinessProfile;
  trade: Trade;
  keyword: string;
  gridSize: GridSize;
  radiusKm: RadiusKm;
  previousScanCount: number;
}): Promise<VisibilityScan> {
  const { business, trade, keyword, gridSize, radiusKm, previousScanCount } = params;
  const center = resolveCityCoordinates(business.ville);
  const rawGrid = computeGridCoordinates(center.lat, center.lng, gridSize, radiusKm);

  const dfLogin = process.env['DATAFORSEO_LOGIN']?.trim();
  const dfPassword = process.env['DATAFORSEO_PASSWORD']?.trim();

  let isSimulated = true;
  const points: VisibilityGridPoint[] = [];
  const competitorAggregate = new Map<
    string,
    { name: string; rating: number; reviewCount: number; rankSum: number; count: number }
  >();

  if (dfLogin && dfPassword) {
    try {
      isSimulated = false;
      const chunkSize = 5;
      for (let i = 0; i < rawGrid.length; i += chunkSize) {
        const slice = rawGrid.slice(i, i + chunkSize);
        const results = await Promise.all(
          slice.map((pt) =>
            queryDataForSeoPoint(
              dfLogin,
              dfPassword,
              keyword,
              pt.lat,
              pt.lng,
              business.nomEntreprise
            )
          )
        );

        slice.forEach((pt, idx) => {
          const res = results[idx];
          points.push({
            id: pt.id,
            row: pt.row,
            col: pt.col,
            lat: pt.lat,
            lng: pt.lng,
            areaLabel: pt.areaLabel,
            rank: res.rank,
            top3: res.top3,
          });
          res.top3.forEach((comp) => {
            if (comp.name.toLowerCase().includes(business.nomEntreprise.toLowerCase())) {
              return;
            }
            const existing = competitorAggregate.get(comp.name);
            if (existing) {
              existing.rankSum += comp.rank ?? 2;
              existing.count += 1;
            } else {
              competitorAggregate.set(comp.name, {
                name: comp.name,
                rating: comp.rating,
                reviewCount: comp.reviewCount,
                rankSum: comp.rank ?? 2,
                count: 1,
              });
            }
          });
        });
      }
    } catch (err) {
      console.warn('DataForSEO indisponible, bascule en simulation :', err);
      isSimulated = true;
      points.length = 0;
      competitorAggregate.clear();
    }
  }

  if (isSimulated) {
    const simulatedCompetitors = buildLocalCompetitors(business, trade);
    // Facteur de performance lié au profil réel (note + santé + historique)
    const healthBonus = (business.scoreSante - 70) / 30; // -1.5 .. +1
    const scanProgressBonus = Math.min(1.4, previousScanCount * 0.45);
    const radiusPenalty = radiusKm === 2 ? -0.8 : radiusKm === 5 ? 0.4 : 1.8;

    for (const pt of rawGrid) {
      const jitter =
        (deterministicScore(`${business.id}|${keyword}|${pt.id}|${previousScanCount}`) - 0.5) *
        3.2;
      const rawRank =
        2.6 +
        pt.distanceRatio * (radiusKm === 10 ? 7.5 : radiusKm === 5 ? 5.2 : 3.2) +
        radiusPenalty -
        healthBonus * 1.4 -
        scanProgressBonus +
        jitter;

      const rank = Math.max(1, Math.min(15, Math.round(rawRank)));

      // Top 3 à ce point GPS (inclut l'utilisateur s'il est dans le top 3 !)
      const selfEntry: VisibilityCompetitor = {
        name: business.nomEntreprise,
        rating: business.noteGoogle,
        reviewCount: business.nombreAvis,
        rank,
      };

      const pointTop3: VisibilityCompetitor[] = [];
      const others = simulatedCompetitors.map((c, idx) => ({
        ...c,
        rank: idx + 1,
      }));

      if (rank <= 3) {
        const merged = [
          ...others.slice(0, rank - 1),
          selfEntry,
          ...others.slice(rank - 1),
        ].slice(0, 3);
        merged.forEach((entry, idx) => {
          pointTop3.push({ ...entry, rank: idx + 1 });
        });
      } else {
        others.forEach((entry, idx) => {
          pointTop3.push({ ...entry, rank: idx + 1 });
        });
      }

      points.push({
        id: pt.id,
        row: pt.row,
        col: pt.col,
        lat: pt.lat,
        lng: pt.lng,
        areaLabel: pt.areaLabel,
        rank,
        top3: pointTop3,
      });

      others.forEach((comp) => {
        const existing = competitorAggregate.get(comp.name);
        if (existing) {
          existing.rankSum += comp.rank ?? 2;
          existing.count += 1;
        } else {
          competitorAggregate.set(comp.name, {
            name: comp.name,
            rating: comp.rating,
            reviewCount: comp.reviewCount,
            rankSum: comp.rank ?? 2,
            count: 1,
          });
        }
      });
    }
  }

  const totalRank = points.reduce((sum, p) => sum + p.rank, 0);
  const averageRank = Number((totalRank / points.length).toFixed(1));
  const top3Count = points.filter((p) => p.rank <= 3).length;
  const top3Percentage = Math.round((top3Count / points.length) * 100);

  const competitors: VisibilityCompetitor[] = Array.from(competitorAggregate.values())
    .sort((a, b) => b.reviewCount - a.reviewCount)
    .slice(0, 3)
    .map((c) => ({
      name: c.name,
      rating: c.rating,
      reviewCount: c.reviewCount,
      averageRank: Number((c.rankSum / Math.max(1, c.count)).toFixed(1)),
    }));

  return {
    id: `scan_${crypto.randomUUID()}`,
    businessId: business.id,
    keyword: keyword.trim(),
    gridSize,
    radiusKm,
    centerLat: center.lat,
    centerLng: center.lng,
    averageRank,
    top3Percentage,
    points,
    competitors,
    isSimulated,
    createdAt: new Date().toISOString(),
  };
}
