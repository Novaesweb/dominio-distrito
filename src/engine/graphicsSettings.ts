export type GraphicsQuality = 'ultra' | 'high' | 'medium' | 'low';
export type TextureQuality = 'standard' | 'high' | 'ultra';

export interface GraphicsSettings {
  quality: GraphicsQuality;
  zoomSensitivity: number; // 0.5 .. 2.0 (1.0 = padrão)
  maxFps: 30 | 60;
  resolutionScale: number; // 0.75 .. 1.25 (1.0 = padrão do perfil)
  textureQuality: TextureQuality;
  antialias: boolean;
  lightingEffects: boolean;
  visualEffects: boolean;
  adaptiveQuality: boolean;
  citizenThoughts: boolean;
  waterEffects: boolean;
  vegetationDetails: boolean;
  groundTraffic: boolean;
  buildingShadows: boolean;
}

const STORAGE_KEY = 'dd:graphics_settings_v1';

export function isMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isCapacitor = Boolean((window as Window & { Capacitor?: unknown }).Capacitor);
  const isTouchSmall =
    ('ontouchstart' in window || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0)) &&
    Math.min(window.innerWidth, window.innerHeight) <= 600;
  return isCapacitor || /Android|iPhone|iPad|iPod/i.test(ua) || isTouchSmall;
}

export function getPresetPatch(quality: GraphicsQuality): Partial<GraphicsSettings> {
  if (quality === 'low') {
    return {
      quality: 'low',
      resolutionScale: 0.9,
      textureQuality: 'standard',
      antialias: false,
      lightingEffects: false,
      visualEffects: false,
      waterEffects: false,
      vegetationDetails: false,
      buildingShadows: false,
      maxFps: 30,
      adaptiveQuality: true,
    };
  }
  if (quality === 'medium') {
    return {
      quality: 'medium',
      resolutionScale: 1.0,
      textureQuality: 'high',
      antialias: true,
      lightingEffects: true,
      visualEffects: true,
      waterEffects: true,
      vegetationDetails: true,
      buildingShadows: true,
      maxFps: 60,
      adaptiveQuality: true,
    };
  }
  if (quality === 'ultra') {
    return {
      quality: 'ultra',
      resolutionScale: 1.15,
      textureQuality: 'ultra',
      antialias: true,
      lightingEffects: true,
      visualEffects: true,
      waterEffects: true,
      vegetationDetails: true,
      buildingShadows: true,
      maxFps: 60,
      adaptiveQuality: false,
    };
  }
  // 'high' (padrão nítido Mobile HD & Desktop)
  return {
    quality: 'high',
    resolutionScale: 1.0,
    textureQuality: 'high',
    antialias: true,
    lightingEffects: true,
    visualEffects: true,
    waterEffects: true,
    vegetationDetails: true,
    buildingShadows: true,
    maxFps: 60,
    adaptiveQuality: isMobileDevice(),
  };
}

function getDefaultSettings(): GraphicsSettings {
  const mobile = isMobileDevice();
  const baseQuality: GraphicsQuality = mobile ? 'high' : 'high';
  return {
    quality: baseQuality,
    zoomSensitivity: 1.0,
    maxFps: 60,
    resolutionScale: 1.0,
    textureQuality: 'high',
    antialias: true,
    lightingEffects: true,
    visualEffects: true,
    adaptiveQuality: mobile,
    citizenThoughts: true,
    waterEffects: true,
    vegetationDetails: true,
    groundTraffic: true,
    buildingShadows: true,
  };
}

export function getGraphicsSettings(): GraphicsSettings {
  const defaults = getDefaultSettings();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GraphicsSettings>;
    const quality: GraphicsQuality =
      parsed.quality === 'low' ||
      parsed.quality === 'medium' ||
      parsed.quality === 'high' ||
      parsed.quality === 'ultra'
        ? parsed.quality
        : defaults.quality;
    const zoomSensitivity =
      typeof parsed.zoomSensitivity === 'number' && Number.isFinite(parsed.zoomSensitivity)
        ? Math.max(0.5, Math.min(2.0, parsed.zoomSensitivity))
        : 1.0;
    const resolutionScale =
      typeof parsed.resolutionScale === 'number' && Number.isFinite(parsed.resolutionScale)
        ? Math.max(0.75, Math.min(1.25, parsed.resolutionScale))
        : 1.0;
    const textureQuality: TextureQuality =
      parsed.textureQuality === 'standard' ||
      parsed.textureQuality === 'high' ||
      parsed.textureQuality === 'ultra'
        ? parsed.textureQuality
        : quality === 'low'
        ? 'standard'
        : quality === 'ultra'
        ? 'ultra'
        : 'high';
    const maxFps: 30 | 60 = parsed.maxFps === 30 ? 30 : 60;
    return {
      quality,
      zoomSensitivity,
      maxFps,
      resolutionScale,
      textureQuality,
      antialias: parsed.antialias !== undefined ? Boolean(parsed.antialias) : quality !== 'low',
      lightingEffects: parsed.lightingEffects !== undefined ? Boolean(parsed.lightingEffects) : quality !== 'low',
      visualEffects: parsed.visualEffects !== undefined ? Boolean(parsed.visualEffects) : quality !== 'low',
      adaptiveQuality:
        parsed.adaptiveQuality !== undefined ? Boolean(parsed.adaptiveQuality) : defaults.adaptiveQuality,
      citizenThoughts: parsed.citizenThoughts !== false,
      waterEffects: parsed.waterEffects !== false,
      vegetationDetails:
        parsed.vegetationDetails !== undefined ? Boolean(parsed.vegetationDetails) : defaults.vegetationDetails,
      groundTraffic: parsed.groundTraffic !== false,
      buildingShadows: parsed.buildingShadows !== false,
    };
  } catch {
    return defaults;
  }
}

export function setGraphicsSettings(patch: Partial<GraphicsSettings>): GraphicsSettings {
  const next: GraphicsSettings = {
    ...getGraphicsSettings(),
    ...patch,
  };
  next.zoomSensitivity = Math.max(0.5, Math.min(2.0, Number(next.zoomSensitivity) || 1.0));
  next.resolutionScale = Math.max(0.75, Math.min(1.25, Number(next.resolutionScale) || 1.0));
  next.maxFps = next.maxFps === 30 ? 30 : 60;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('dd:graphics-settings-changed', { detail: next }));
  }
  return next;
}

export function getTextureAnisotropy(quality: TextureQuality): number {
  if (quality === 'ultra') return 8;
  if (quality === 'high') return 4;
  return 2;
}

/**
 * Calcula a resolução real do Canvas WebGL aproveitando telas Mobile HD/AMOLED (DPR 2x–3x)
 * sem estourar limites seguros de GPU e respeitando a escala escolhida + fator adaptativo.
 */
export function getQualityResolution(
  quality: GraphicsQuality,
  resolutionScale = 1.0,
  adaptiveFactor = 1.0
): number {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const maxDprByProfile =
    quality === 'low' ? 1.25 : quality === 'medium' ? 1.85 : quality === 'ultra' ? 3.0 : 2.35;
  const base = Math.min(Math.max(dpr, 1), maxDprByProfile);
  const scaled = base * Math.max(0.75, Math.min(1.25, resolutionScale)) * Math.max(0.72, Math.min(1.0, adaptiveFactor));
  // Teto seguro de GPU (3.0) e piso legível (0.9)
  return Math.round(Math.max(0.9, Math.min(3.0, scaled)) * 100) / 100;
}
