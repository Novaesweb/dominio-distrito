import type {
  BuildingDefinition,
  ConstructionStageNumber,
  PlacedBuilding,
} from '../types/game';
import { getBuildingFootprint } from './footprint';
import { RAIL_TRACK_ID } from './railway';

export interface ActiveWorkStatus {
  isUnderWork: boolean;
  mode: 'new' | 'upgrade';
  progress: number; // 0..1
  percent: number; // 0..100
  stage: ConstructionStageNumber;
  stageLabel: string;
  stageDescription: string;
  elapsedMs: number;
  durationMs: number;
  remainingMs: number;
  targetLevel: number;
  needsCrane: boolean;
}

const WATERCRAFT_IDS = new Set([
  'ind_fishing_boat',
  'ind_container_ship',
  'service_coast_guard',
  'leisure_luxury_yacht',
  'infra_ferry_boat',
]);

export function shouldStartWithConstruction(def?: BuildingDefinition | null): boolean {
  if (!def) return false;
  if (def.isRoad || def.id === RAIL_TRACK_ID) return false;
  if (WATERCRAFT_IDS.has(def.id)) return false;
  if (def.category === 'decoration') return false;
  return true;
}

/**
 * Duração equilibrada para obras iniciais (0% -> 100%) de acordo com porte e categoria.
 * Respeita integralmente pausa (0x) e aceleração (2x, 4x, 8x).
 */
export function getInitialConstructionDurationMs(def: BuildingDefinition): number {
  const { w, h } = getBuildingFootprint(def);
  const area = w * h;
  if (def.category === 'megastructures' || area >= 9) return 36_000;
  if (def.isTower || area >= 4) return 24_000;
  if (def.category === 'services' || def.category === 'military' || def.category === 'industrial') {
    return 18_000;
  }
  return 12_000;
}

export function getStageMeta(percent: number): {
  stage: ConstructionStageNumber;
  label: string;
  description: string;
} {
  if (percent >= 100) {
    return {
      stage: 4,
      label: 'Etapa 4 — Concluída',
      description: 'Obra finalizada e liberada para uso.',
    };
  }
  if (percent >= 60) {
    return {
      stage: 3,
      label: 'Etapa 3 — Acabamento',
      description: 'Telhado, fachada, portas e janelas em finalização.',
    };
  }
  if (percent >= 25) {
    return {
      stage: 2,
      label: 'Etapa 2 — Estrutura',
      description: 'Paredes, estrutura principal e andaimes montados.',
    };
  }
  return {
    stage: 1,
    label: 'Etapa 1 — Preparação do terreno',
    description: 'Terreno preparado, fundação inicial e área sinalizada.',
  };
}

export function getBuildingWorkStatus(
  b: PlacedBuilding,
  def?: BuildingDefinition | null,
  nowMs = Date.now()
): ActiveWorkStatus | null {
  if (!b.upgradeDurationMs || b.upgradeDurationMs <= 0) return null;
  if (b.upgradeStartedAt == null && b.workElapsedMs == null) return null;

  const durationMs = b.upgradeDurationMs;
  const elapsedMs =
    typeof b.workElapsedMs === 'number' && Number.isFinite(b.workElapsedMs)
      ? Math.max(0, Math.min(durationMs, b.workElapsedMs))
      : Math.max(0, Math.min(durationMs, nowMs - (b.upgradeStartedAt ?? nowMs)));

  const progress = Math.max(0, Math.min(1, elapsedMs / durationMs));
  const percent = Math.min(99, Math.floor(progress * 100));
  const meta = getStageMeta(percent);
  const mode: 'new' | 'upgrade' = b.workMode === 'new' ? 'new' : 'upgrade';
  const targetLevel = b.upgradeTargetLevel ?? (mode === 'new' ? 1 : b.level + 1);
  const fp = def ? getBuildingFootprint(def) : { w: 1, h: 1 };
  const needsCrane = Boolean(
    def?.isTower ||
      def?.category === 'megastructures' ||
      fp.w >= 2 ||
      fp.h >= 2 ||
      targetLevel >= 3
  );

  return {
    isUnderWork: true,
    mode,
    progress,
    percent,
    stage: meta.stage,
    stageLabel: meta.label,
    stageDescription: meta.description,
    elapsedMs,
    durationMs,
    remainingMs: Math.max(0, durationMs - elapsedMs),
    targetLevel,
    needsCrane,
  };
}

export function formatWorkRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
