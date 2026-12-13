import type { BuildingDefinition } from '../types/game';

export interface ServiceCoverageSpec {
  radius: number;
  color: number;
  strokeColor: number;
  label: string;
  group: 'health' | 'security' | 'fire' | 'education' | 'leisure' | 'military' | 'transit';
}

/**
 * Retorna o raio de cobertura visual e a cor semântica para serviços públicos,
 * parques/lazer, guarnições militares e paradas de ônibus.
 */
export function getServiceCoverageSpec(def?: BuildingDefinition | null): ServiceCoverageSpec | null {
  if (!def || def.isRoad) return null;

  if (def.id === 'service_hospital' || def.id === 'service_samu') {
    return {
      radius: def.serviceRadius ?? (def.id === 'service_hospital' ? 11 : 9),
      color: 0x10b981,
      strokeColor: 0x6ee7b7,
      label: 'Saúde',
      group: 'health',
    };
  }

  if (def.id === 'service_police' || def.id === 'service_security_center') {
    return {
      radius: def.serviceRadius ?? (def.id === 'service_security_center' ? 12 : 9),
      color: 0x3b82f6,
      strokeColor: 0x93c5fd,
      label: 'Segurança',
      group: 'security',
    };
  }

  if (def.id === 'service_fire' || def.id === 'service_civil_defense') {
    return {
      radius: def.serviceRadius ?? 10,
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
      radius: def.serviceRadius ?? (def.id === 'service_city_hall' ? 12 : 9),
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
