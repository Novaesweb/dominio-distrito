import type { BuildingDefinition } from '../types/game';

export interface ServiceCoverageSpec {
  radius: number;
  color: number;
  strokeColor: number;
  label: string;
  group:
    | 'health'
    | 'security'
    | 'fire'
    | 'education'
    | 'leisure'
    | 'military'
    | 'transit'
    | 'power'
    | 'water'
    | 'sewage'
    | 'waste';
  /** Raio de poluição tática (ex.: termoelétrica ou aterro próximo de moradias) */
  pollutionRadius?: number;
}

/**
 * Retorna o raio de cobertura visual e a cor semântica para infraestrutura
 * (energia, água, esgoto, lixo), serviços públicos, parques/lazer, defesa e transporte.
 * O raio cresce conforme o nível (1→5) da usina ou serviço!
 */
export function getServiceCoverageSpec(
  def?: BuildingDefinition | null,
  level = 1
): ServiceCoverageSpec | null {
  if (!def || def.isRoad) return null;

  const safeLvl = Math.max(1, level);
  const lvlBonus = (safeLvl - 1) * 2.2;

  // ===== INFRAESTRUTURA TÁTICA (Energia, Água, Esgoto, Lixo) =====
  if (
    def.id === 'infra_power' ||
    def.id === 'infra_solar' ||
    def.id === 'infra_wind' ||
    def.id === 'infra_substation'
  ) {
    const base =
      def.id === 'infra_substation'
        ? 18
        : def.id === 'infra_solar'
        ? 15
        : def.id === 'infra_wind'
        ? 12
        : 14;
    return {
      radius: Math.round(base + lvlBonus),
      color: 0xfacc15,
      strokeColor: 0xfef08a,
      label: def.id === 'infra_power' ? 'Energia (Poluente)' : 'Energia Limpa',
      group: 'power',
      pollutionRadius: def.id === 'infra_power' ? 6 : undefined,
    };
  }

  if (def.id === 'infra_water') {
    return {
      radius: Math.round(15 + lvlBonus),
      color: 0x06b6d4,
      strokeColor: 0x67e8f9,
      label: 'Abastecimento de Água',
      group: 'water',
    };
  }

  if (def.id === 'infra_sanitation') {
    return {
      radius: Math.round(15 + lvlBonus),
      color: 0x10b981,
      strokeColor: 0x6ee7b7,
      label: 'Tratamento de Esgoto (ETE)',
      group: 'sewage',
      pollutionRadius: 4,
    };
  }

  if (
    def.id === 'infra_waste_company' ||
    def.id === 'infra_recycling' ||
    def.id === 'infra_ecoponto' ||
    def.id === 'infra_landfill'
  ) {
    const base = def.id === 'infra_ecoponto' ? 10 : 14;
    return {
      radius: Math.round(base + lvlBonus),
      color: 0x84cc16,
      strokeColor: 0xbef264,
      label: def.id === 'infra_landfill' ? 'Aterro (Poluente)' : 'Coleta & Reciclagem',
      group: 'waste',
      pollutionRadius: def.id === 'infra_landfill' ? 7 : undefined,
    };
  }

  // ===== SERVIÇOS PÚBLICOS & LAZER =====
  if (def.id === 'service_hospital' || def.id === 'service_samu') {
    return {
      radius: Math.round((def.serviceRadius ?? (def.id === 'service_hospital' ? 11 : 9)) + lvlBonus * 0.6),
      color: 0x10b981,
      strokeColor: 0x6ee7b7,
      label: 'Saúde',
      group: 'health',
    };
  }

  if (def.id === 'service_police' || def.id === 'service_security_center') {
    return {
      radius: Math.round((def.serviceRadius ?? (def.id === 'service_security_center' ? 12 : 9)) + lvlBonus * 0.6),
      color: 0x3b82f6,
      strokeColor: 0x93c5fd,
      label: 'Segurança',
      group: 'security',
    };
  }

  if (def.id === 'service_fire' || def.id === 'service_civil_defense') {
    return {
      radius: Math.round((def.serviceRadius ?? 10) + lvlBonus * 0.6),
      color: 0xf97316,
      strokeColor: 0xfdba74,
      label: 'Bombeiros & Defesa',
      group: 'fire',
    };
  }

  if (
    def.id === 'service_school' ||
    def.id === 'service_city_hall' ||
    def.id === 'service_public_works'
  ) {
    return {
      radius: Math.round((def.serviceRadius ?? (def.id === 'service_city_hall' ? 12 : 9)) + lvlBonus * 0.6),
      color: 0xa855f7,
      strokeColor: 0xd8b4fe,
      label: 'Educação & Gestão',
      group: 'education',
    };
  }

  if (def.category === 'leisure') {
    return {
      radius: def.serviceRadius ?? ((def.footprintW ?? 1) >= 2 ? 8 : 6),
      color: 0x22c55e,
      strokeColor: 0x86efac,
      label: 'Parques & Lazer',
      group: 'leisure',
    };
  }

  if (def.id === 'military_base' || def.id === 'military_barracks') {
    return {
      radius: def.serviceRadius ?? (def.id === 'military_base' ? 12 : 8),
      color: 0xef4444,
      strokeColor: 0xfca5a5,
      label: 'Defesa Militar',
      group: 'military',
    };
  }

  if (def.id === 'infra_bus_stop') {
    return {
      radius: def.serviceRadius ?? 6,
      color: 0x06b6d4,
      strokeColor: 0x67e8f9,
      label: 'Transporte',
      group: 'transit',
    };
  }

  if (def.serviceRadius && def.serviceRadius > 0) {
    return {
      radius: def.serviceRadius,
      color: 0x38bdf8,
      strokeColor: 0x7dd3fc,
      label: 'Cobertura',
      group: 'education',
    };
  }

  return null;
}
