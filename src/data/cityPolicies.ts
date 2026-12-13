export interface CityPolicyDefinition {
  id: string;
  name: string;
  category: 'economia' | 'social' | 'ambiente' | 'mobilidade';
  summary: string;
  dailyCost: number;
  happinessDelta: number;
  taxMultiplierDelta: number; // ex.: +0.12 = +12% arrecadação, -0.08 = -8%
  maintenanceMultiplierDelta: number; // ex.: -0.10 = -10% manutenção
  effectsLabel: string[];
}

export const CITY_POLICIES: CityPolicyDefinition[] = [
  {
    id: 'clean_energy',
    name: 'Incentivo à Energia Limpa',
    category: 'ambiente',
    summary: 'Subvenciona painéis solares e redes eficientes, reduzindo custos de manutenção e elevando o bem-estar.',
    dailyCost: 45,
    happinessDelta: 3,
    taxMultiplierDelta: 0,
    maintenanceMultiplierDelta: -0.1,
    effectsLabel: ['+3% Felicidade', '-10% Manutenção urbana', 'Custo: ₡ 45/dia'],
  },
  {
    id: 'free_transit',
    name: 'Transporte Público Gratuito',
    category: 'mobilidade',
    summary: 'Zera a tarifa de ônibus e trens municipais, aumentando muito a satisfação dos moradores.',
    dailyCost: 90,
    happinessDelta: 6,
    taxMultiplierDelta: 0,
    maintenanceMultiplierDelta: 0,
    effectsLabel: ['+6% Felicidade', 'Mais qualidade de vida', 'Custo: ₡ 90/dia'],
  },
  {
    id: 'commerce_boost',
    name: 'Fomento Comercial e Serviços',
    category: 'economia',
    summary: 'Simplifica alvarás e amplia horários do comércio local, elevando a arrecadação municipal.',
    dailyCost: 35,
    happinessDelta: -1,
    taxMultiplierDelta: 0.12,
    maintenanceMultiplierDelta: 0,
    effectsLabel: ['+12% Arrecadação fiscal', '-1% Felicidade', 'Custo: ₡ 35/dia'],
  },
  {
    id: 'green_city',
    name: 'Programa Cidade Verde',
    category: 'ambiente',
    summary: 'Financia arborização, parques e coleta seletiva em todos os distritos da ilha.',
    dailyCost: 55,
    happinessDelta: 4,
    taxMultiplierDelta: 0,
    maintenanceMultiplierDelta: -0.04,
    effectsLabel: ['+4% Felicidade', '-4% Manutenção', 'Custo: ₡ 55/dia'],
  },
  {
    id: 'night_economy',
    name: 'Economia Criativa e Noturna',
    category: 'economia',
    summary: 'Ativa feiras culturais, gastronomia e turismo noturno com iluminação cênica nos bairros.',
    dailyCost: 65,
    happinessDelta: 2,
    taxMultiplierDelta: 0.08,
    maintenanceMultiplierDelta: 0,
    effectsLabel: ['+8% Arrecadação fiscal', '+2% Felicidade', 'Custo: ₡ 65/dia'],
  },
  {
    id: 'tax_relief',
    name: 'Alívio Fiscal Popular',
    category: 'social',
    summary: 'Reduz a carga tributária sobre famílias e pequenos negócios para acelerar a satisfação urbana.',
    dailyCost: 0,
    happinessDelta: 7,
    taxMultiplierDelta: -0.09,
    maintenanceMultiplierDelta: 0,
    effectsLabel: ['+7% Felicidade', '-9% Arrecadação fiscal', 'Sem custo fixo'],
  },
];

export const CITY_POLICY_MAP: Record<string, CityPolicyDefinition> = Object.fromEntries(
  CITY_POLICIES.map((p) => [p.id, p])
);

export interface CityPolicyModifiers {
  activeCount: number;
  dailyCost: number;
  happinessDelta: number;
  taxMultiplier: number;
  maintenanceMultiplier: number;
}

export function computeCityPolicyModifiers(activeIds: string[]): CityPolicyModifiers {
  let dailyCost = 0;
  let happinessDelta = 0;
  let taxDelta = 0;
  let maintDelta = 0;
  let activeCount = 0;

  for (const id of activeIds) {
    const policy = CITY_POLICY_MAP[id];
    if (!policy) continue;
    activeCount++;
    dailyCost += policy.dailyCost;
    happinessDelta += policy.happinessDelta;
    taxDelta += policy.taxMultiplierDelta;
    maintDelta += policy.maintenanceMultiplierDelta;
  }

  return {
    activeCount,
    dailyCost,
    happinessDelta,
    taxMultiplier: Math.max(0.5, 1 + taxDelta),
    maintenanceMultiplier: Math.max(0.65, 1 + maintDelta),
  };
}
