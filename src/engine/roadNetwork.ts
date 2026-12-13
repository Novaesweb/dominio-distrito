import type { RoadVariant } from '../types/game';

export type RoadLayerKind = 'curb' | 'side' | 'road' | 'inner';

export interface RoadVariantStyle {
  variant: RoadVariant;
  /** Meias-larguras em coordenadas de grade (0..0.5) */
  curb: number;
  side: number;
  road: number;
  inner: number;
  /** Cores naturais sem bordas brancas artificiais */
  curbColor: number;
  sideColor: number;
  roadColor: number;
  innerColor: number;
  asphaltTint: number;
  /** Se usa textura de asfalto sobre o miolo da pista */
  useAsphaltTex: boolean;
  /** Se é via não-pavimentada (terra / rural) */
  isUnpaved: boolean;
  /** Se possui canteiro central verde (avenida de pista dupla) */
  hasMedian: boolean;
  /** Se possui faixas de pedestre e semáforos em cruzamentos */
  hasUrbanSignals: boolean;
  /** Multiplicador de velocidade dos veículos nesta via */
  speedMult: number;
  /** Deslocamento lateral da faixa de tráfego em coordenadas de grade (0..0.35) para alinhamento isométrico 2:1 exato */
  laneGridOffset: number;
  /** Deslocamento lateral da faixa de tráfego (pixels de mundo - referência legada) */
  laneOffsetPx: number;
  /** Prioridade visual/hierárquica para transições entre larguras */
  tier: number;
}

export const ROAD_STYLES: Record<RoadVariant, RoadVariantStyle> = {
  dirt: {
    variant: 'dirt',
    curb: 0.25,
    side: 0.23,
    road: 0.195,
    inner: 0.165,
    curbColor: 0x6f7f4c,
    sideColor: 0x8a7554,
    roadColor: 0x9b7952,
    innerColor: 0xab885e,
    asphaltTint: 0xffffff,
    useAsphaltTex: false,
    isUnpaved: true,
    hasMedian: false,
    hasUrbanSignals: false,
    speedMult: 0.62,
    laneGridOffset: 0.085,
    laneOffsetPx: 3.1,
    tier: 1,
  },
  rural: {
    variant: 'rural',
    curb: 0.295,
    side: 0.27,
    road: 0.22,
    inner: 0.19,
    curbColor: 0x6e8248,
    sideColor: 0x9c8b68,
    roadColor: 0xa6835a,
    innerColor: 0xb79468,
    asphaltTint: 0xffffff,
    useAsphaltTex: false,
    isUnpaved: true,
    hasMedian: false,
    hasUrbanSignals: false,
    speedMult: 0.76,
    laneGridOffset: 0.095,
    laneOffsetPx: 3.7,
    tier: 2,
  },
  residential: {
    variant: 'residential',
    curb: 0.365,
    side: 0.34,
    road: 0.23,
    inner: 0.2,
    curbColor: 0x76736a,
    sideColor: 0xc8c2b6,
    roadColor: 0x343c48,
    innerColor: 0x3e4754,
    asphaltTint: 0xd6dde8,
    useAsphaltTex: true,
    isUnpaved: false,
    hasMedian: false,
    hasUrbanSignals: true,
    speedMult: 0.90,
    laneGridOffset: 0.105,
    laneOffsetPx: 4.2,
    tier: 3,
  },
  street: {
    variant: 'street',
    curb: 0.4,
    side: 0.375,
    road: 0.255,
    inner: 0.225,
    curbColor: 0x6d7074,
    sideColor: 0xc2beb5,
    roadColor: 0x2d3440,
    innerColor: 0x363e4c,
    asphaltTint: 0xcbd4e0,
    useAsphaltTex: true,
    isUnpaved: false,
    hasMedian: false,
    hasUrbanSignals: true,
    speedMult: 1.0,
    laneGridOffset: 0.118,
    laneOffsetPx: 4.8,
    tier: 4,
  },
  bridge: {
    variant: 'bridge',
    curb: 0.43,
    side: 0.405,
    road: 0.295,
    inner: 0.265,
    curbColor: 0x475569,
    sideColor: 0x94a3b8,
    roadColor: 0x2a323e,
    innerColor: 0x343d4b,
    asphaltTint: 0xc2ccd9,
    useAsphaltTex: true,
    isUnpaved: false,
    hasMedian: false,
    hasUrbanSignals: false,
    speedMult: 1.1,
    laneGridOffset: 0.135,
    laneOffsetPx: 5.3,
    tier: 5,
  },
  avenue: {
    variant: 'avenue',
    curb: 0.455,
    side: 0.43,
    road: 0.33,
    inner: 0.3,
    curbColor: 0x646b75,
    sideColor: 0xc8cfd8,
    roadColor: 0x242b36,
    innerColor: 0x2c3442,
    asphaltTint: 0xb5bfce,
    useAsphaltTex: true,
    isUnpaved: false,
    hasMedian: true,
    hasUrbanSignals: true,
    speedMult: 1.24,
    laneGridOffset: 0.165,
    laneOffsetPx: 6.2,
    tier: 6,
  },
  connector: {
    variant: 'connector',
    curb: 0.475,
    side: 0.45,
    road: 0.365,
    inner: 0.335,
    curbColor: 0x646b75,
    sideColor: 0xc8cfd8,
    roadColor: 0x252c38,
    innerColor: 0x2e3645,
    asphaltTint: 0xb8c2d0,
    useAsphaltTex: true,
    isUnpaved: false,
    hasMedian: false,
    hasUrbanSignals: false,
    speedMult: 0.86,
    laneGridOffset: 0.175,
    laneOffsetPx: 6.2,
    tier: 6,
  },
  dual_avenue: {
    variant: 'dual_avenue',
    curb: 0.485,
    side: 0.46,
    road: 0.37,
    inner: 0.34,
    curbColor: 0x5c6470,
    sideColor: 0xcad1da,
    roadColor: 0x212834,
    innerColor: 0x293140,
    asphaltTint: 0xadb8c8,
    useAsphaltTex: true,
    isUnpaved: false,
    hasMedian: true,
    hasUrbanSignals: true,
    speedMult: 1.34,
    laneGridOffset: 0.195,
    laneOffsetPx: 7.5,
    tier: 7,
  },
  highway: {
    variant: 'highway',
    curb: 0.49,
    side: 0.465,
    road: 0.39,
    inner: 0.36,
    curbColor: 0x334155,
    sideColor: 0x4b5563,
    roadColor: 0x1b222e,
    innerColor: 0x232b3a,
    asphaltTint: 0x9aa4b4,
    useAsphaltTex: true,
    isUnpaved: false,
    hasMedian: false,
    hasUrbanSignals: false,
    speedMult: 1.68,
    laneGridOffset: 0.21,
    laneOffsetPx: 8.1,
    tier: 8,
  },
  boardwalk: {
    variant: 'boardwalk',
    curb: 0.45,
    side: 0.42,
    road: 0.33,
    inner: 0.27,
    curbColor: 0x8f7758,
    sideColor: 0xe7decb,
    roadColor: 0xb98956,
    innerColor: 0xcfa06c,
    asphaltTint: 0xffffff,
    useAsphaltTex: false,
    isUnpaved: false,
    hasMedian: false,
    hasUrbanSignals: false,
    speedMult: 0,
    laneGridOffset: 0.14,
    laneOffsetPx: 5.0,
    tier: 3,
  },
};

export function getRoadStyle(variant?: string): RoadVariantStyle {
  if (variant && variant in ROAD_STYLES) {
    return ROAD_STYLES[variant as RoadVariant];
  }
  return ROAD_STYLES.street;
}

/**
 * Conexão universal entre estradas:
 * TODA via (terra, rural, residencial, asfaltada, avenida, pista dupla, rodovia, rotatória e ponte)
 * reconhece automaticamente qualquer via vizinha, mantendo 100% de paridade entre visual e trânsito.
 */
export function roadsCanConnect(varA?: string, varB?: string): boolean {
  return Boolean(varA && varB);
}

export function getLayerWidth(variant: string | undefined, layer: RoadLayerKind): number {
  const s = getRoadStyle(variant);
  return s[layer];
}

/**
 * Largura simétrica na divisa compartilhada entre duas células rodoviárias.
 * Como f(A, B) === f(B, A), os vértices na borda comum (±0.506) coincidem com precisão sub-pixel,
 * eliminando degraus, cortes e frestas entre vias de larguras diferentes!
 */
export function getSharedEdgeWidth(
  varA: string | undefined,
  varB: string | undefined,
  layer: RoadLayerKind
): number {
  const wA = getLayerWidth(varA, layer);
  if (!varB || varA === varB) return wA;
  const wB = getLayerWidth(varB, layer);
  const lo = Math.min(wA, wB);
  const hi = Math.max(wA, wB);
  // Adapta a largura suavemente favorecendo o encaixe limpo da via menor na maior
  return lo + (hi - lo) * 0.3;
}
