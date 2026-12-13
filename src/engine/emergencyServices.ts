import { BUILDING_MAP } from '../data/buildings';
import type { EmergencyVehicleType, PlacedBuilding } from '../types/game';

export interface EmergencyVehicleSpec {
  type: EmergencyVehicleType;
  label: string;
  primaryColor: number;
  sirenColors: [number, number];
  responseSpeed: number;
}

export interface EmergencyDispatchBase {
  buildingUid: string;
  defId: string;
  x: number;
  y: number;
  footprintW: number;
  footprintH: number;
  vehicleType: EmergencyVehicleType;
  radius: number;
}

/**
 * Arquitetura preparada para a etapa de frota de emergência ativa
 * (viaturas policiais, caminhões de bombeiros, ambulâncias SAMU/Hospital, Defesa Civil e táticas).
 */
export const EMERGENCY_FLEET_CONFIG: Record<EmergencyVehicleType, EmergencyVehicleSpec> = {
  police_car: {
    type: 'police_car',
    label: 'Viatura Policial',
    primaryColor: 0x1d4ed8,
    sirenColors: [0xef4444, 0x3b82f6],
    responseSpeed: 2.35,
  },
  fire_truck: {
    type: 'fire_truck',
    label: 'Caminhão de Bombeiros',
    primaryColor: 0xdc2626,
    sirenColors: [0xef4444, 0xfef08a],
    responseSpeed: 1.95,
  },
  ambulance: {
    type: 'ambulance',
    label: 'Ambulância Hospitalar',
    primaryColor: 0xf8fafc,
    sirenColors: [0xef4444, 0xf8fafc],
    responseSpeed: 2.25,
  },
  samu_ambulance: {
    type: 'samu_ambulance',
    label: 'Ambulância SAMU 192',
    primaryColor: 0xf97316,
    sirenColors: [0xef4444, 0xfbbf24],
    responseSpeed: 2.45,
  },
  rescue_pickup: {
    type: 'rescue_pickup',
    label: 'Viatura Defesa Civil',
    primaryColor: 0xea580c,
    sirenColors: [0xf59e0b, 0x38bdf8],
    responseSpeed: 2.1,
  },
  tactical_suv: {
    type: 'tactical_suv',
    label: 'Unidade Tática de Monitoramento',
    primaryColor: 0x1e293b,
    sirenColors: [0x3b82f6, 0xef4444],
    responseSpeed: 2.4,
  },
};

export function collectEmergencyDispatchBases(
  buildings: Record<string, PlacedBuilding>
): EmergencyDispatchBase[] {
  const bases: EmergencyDispatchBase[] = [];
  for (const b of Object.values(buildings)) {
    const def = BUILDING_MAP[b.defId];
    if (!def?.emergencyVehicleType) continue;
    bases.push({
      buildingUid: b.uid,
      defId: b.defId,
      x: b.x,
      y: b.y,
      footprintW: def.footprintW ?? 1,
      footprintH: def.footprintH ?? 1,
      vehicleType: def.emergencyVehicleType,
      radius: def.serviceRadius ?? 12,
    });
  }
  return bases;
}
