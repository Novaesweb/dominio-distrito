export type DepartmentId = 'health' | 'education' | 'security' | 'infrastructure' | 'environment';

export type DepartmentBudgets = Record<DepartmentId, number>; // 50..150 (%)

export interface DepartmentDefinition {
  id: DepartmentId;
  name: string;
  shortName: string;
  description: string;
  baseCostPerBuilding: number;
}

export const DEFAULT_DEPARTMENT_BUDGETS: DepartmentBudgets = {
  health: 100,
  education: 100,
  security: 100,
  infrastructure: 100,
  environment: 100,
};

export const MUNICIPAL_DEPARTMENTS: DepartmentDefinition[] = [
  {
    id: 'health',
    name: 'Secretaria de Saúde',
    shortName: 'Saúde',
    description: 'Mantém hospitais, clínicas e campanhas preventivas nos bairros.',
    baseCostPerBuilding: 18,
  },
  {
    id: 'education',
    name: 'Secretaria de Educação',
    shortName: 'Educação',
    description: 'Financia escolas, universidades e qualificação da força de trabalho.',
    baseCostPerBuilding: 16,
  },
  {
    id: 'security',
    name: 'Segurança e Defesa Civil',
    shortName: 'Segurança',
    description: 'Policiamento preventivo, bombeiros e resposta rápida a emergências.',
    baseCostPerBuilding: 15,
  },
  {
    id: 'infrastructure',
    name: 'Obras e Infraestrutura',
    shortName: 'Infraestrutura',
    description: 'Manutenção de ruas, redes elétricas, água e drenagem urbana.',
    baseCostPerBuilding: 20,
  },
  {
    id: 'environment',
    name: 'Meio Ambiente e Limpeza',
    shortName: 'Meio Ambiente',
    description: 'Coleta de resíduos, arborização e preservação de parques e praias.',
    baseCostPerBuilding: 12,
  },
];

export interface DepartmentSimulationImpact {
  averageFundingPct: number;
  /** Custo extra (+) ou economia (-) diária em créditos urbanos comparada ao padrão 100%. */
  dailyBudgetDelta: number;
  /** Impacto na felicidade da população (-12 a +10 pontos). */
  happinessDelta: number;
}

export function computeDepartmentImpact(
  budgets: DepartmentBudgets,
  nonRoadBuildingCount: number
): DepartmentSimulationImpact {
  const scale = Math.max(1, nonRoadBuildingCount);
  let totalPct = 0;
  let dailyBudgetDelta = 0;

  for (const dept of MUNICIPAL_DEPARTMENTS) {
    const pct = Math.max(50, Math.min(150, Math.round(budgets[dept.id] ?? 100)));
    totalPct += pct;
    const diffRatio = (pct - 100) / 100; // -0.5 .. +0.5
    dailyBudgetDelta += Math.round(diffRatio * dept.baseCostPerBuilding * scale * 0.45);
  }

  const averageFundingPct = Math.round(totalPct / MUNICIPAL_DEPARTMENTS.length);
  // 100% -> 0, 150% -> +10, 50% -> -12
  const happinessDelta =
    averageFundingPct >= 100
      ? Math.round(((averageFundingPct - 100) / 50) * 10)
      : Math.round(((averageFundingPct - 100) / 50) * 12);

  return {
    averageFundingPct,
    dailyBudgetDelta,
    happinessDelta,
  };
}

export function computePopularApproval(params: {
  happiness: number;
  unemploymentRate: number;
  avgTaxRate: number;
  activeDisastersCount: number;
  averageFundingPct: number;
}): number {
  const { happiness, unemploymentRate, avgTaxRate, activeDisastersCount, averageFundingPct } = params;
  const taxPenalty = Math.max(0, (avgTaxRate - 10) * 2.1);
  const taxBonus = Math.max(0, (8 - avgTaxRate) * 1.4);
  const unemploymentPenalty = Math.max(0, (unemploymentRate - 8) * 0.9);
  const disasterPenalty = activeDisastersCount * 6;
  const fundingAdjust = (averageFundingPct - 100) * 0.14;

  const raw =
    happiness * 0.72 +
    28 +
    taxBonus +
    fundingAdjust -
    taxPenalty -
    unemploymentPenalty -
    disasterPenalty;
  return Math.max(5, Math.min(100, Math.round(raw)));
}
