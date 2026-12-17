export interface CityDecree {
  id: string;
  title: string;
  category: 'economia' | 'social' | 'sustentabilidade' | 'urbanismo';
  description: string;
  pros: string;
  cons: string;
  dailyCost: number;
  happinessDelta: number;
  taxBonusPct: number;
}

export const MAX_ACTIVE_DECREES = 3;

export const CITY_DECREES: CityDecree[] = [
  {
    id: 'free_transit',
    title: 'Transporte Público Gratuito',
    category: 'social',
    description: 'Zera a tarifa de ônibus e trens municipais para todos os moradores.',
    pros: '+8% felicidade e menos trânsito nos bairros',
    cons: 'Custo operacional de +180 Cr/dia',
    dailyCost: 180,
    happinessDelta: 8,
    taxBonusPct: 0,
  },
  {
    id: 'solar_incentive',
    title: 'Incentivo à Energia Limpa',
    category: 'sustentabilidade',
    description: 'Subsídio municipal para painéis solares e telhados verdes.',
    pros: '+6% felicidade e +10% valorização imobiliária',
    cons: 'Custo de incentivo de +140 Cr/dia',
    dailyCost: 140,
    happinessDelta: 6,
    taxBonusPct: 4,
  },
  {
    id: 'waterfront_festival',
    title: 'Festa Cultural na Orla',
    category: 'social',
    description: 'Feiras gastronômicas e shows nos fins de semana à beira-mar.',
    pros: '+10% felicidade e +8% receita comercial',
    cons: 'Organização e limpeza de +220 Cr/dia',
    dailyCost: 220,
    happinessDelta: 10,
    taxBonusPct: 8,
  },
  {
    id: 'fast_works',
    title: 'Mutirão de Obras Aceleradas',
    category: 'urbanismo',
    description: 'Equipes em turno estendido para acelerar melhorias urbanas.',
    pros: '+12% produtividade e manutenção preventiva',
    cons: 'Hora extra das equipes de +250 Cr/dia',
    dailyCost: 250,
    happinessDelta: 3,
    taxBonusPct: 6,
  },
  {
    id: 'eco_tax',
    title: 'Taxa Ecológica Industrial',
    category: 'sustentabilidade',
    description: 'Cobra compensação ambiental de indústrias poluentes.',
    pros: '+10% arrecadação pública sem afetar moradias',
    cons: '-3% satisfação entre empresários industriais',
    dailyCost: 0,
    happinessDelta: -2,
    taxBonusPct: 10,
  },
  {
    id: 'small_business',
    title: 'Apoio ao Pequeno Comércio',
    category: 'economia',
    description: 'Desburocratiza padarias, mercados e lojas de bairro.',
    pros: '+5% felicidade e +7% arrecadação comercial',
    cons: 'Fundo de microcrédito de +120 Cr/dia',
    dailyCost: 120,
    happinessDelta: 5,
    taxBonusPct: 7,
  },
];

const storageKey = (cityName: string) =>
  `dd:city_decrees_v1:${cityName.trim().toLowerCase() || 'default'}`;

export function loadActiveDecrees(cityName: string): string[] {
  try {
    const raw = localStorage.getItem(storageKey(cityName));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string' && CITY_DECREES.some((d) => d.id === id)).slice(0, MAX_ACTIVE_DECREES);
  } catch {
    return [];
  }
}

export function saveActiveDecrees(cityName: string, ids: string[]): string[] {
  const clean = [...new Set(ids)].filter((id) => CITY_DECREES.some((d) => d.id === id)).slice(0, MAX_ACTIVE_DECREES);
  try {
    localStorage.setItem(storageKey(cityName), JSON.stringify(clean));
  } catch {
    // ignore storage quota errors
  }
  return clean;
}

export function computeDecreeSummary(activeIds: string[]) {
  const active = CITY_DECREES.filter((d) => activeIds.includes(d.id));
  return {
    count: active.length,
    totalDailyCost: active.reduce((s, d) => s + d.dailyCost, 0),
    totalHappinessDelta: active.reduce((s, d) => s + d.happinessDelta, 0),
    totalTaxBonusPct: active.reduce((s, d) => s + d.taxBonusPct, 0),
  };
}
