export type GraphicsQuality = 'ultra' | 'high' | 'medium' | 'low';

export interface GraphicsSettings {
  quality: GraphicsQuality;
  zoomSensitivity: number; // 0.5 .. 2.0 (1.0 = padrão)
  citizenThoughts: boolean;
  waterEffects: boolean;
  vegetationDetails: boolean;
  groundTraffic: boolean;
  buildingShadows: boolean;
}

const STORAGE_KEY = 'dd:graphics_settings_v1';

const DEFAULT_SETTINGS: GraphicsSettings = {
  quality: 'high',
  zoomSensitivity: 1.0,
  citizenThoughts: true,
  waterEffects: true,
  vegetationDetails: true,
  groundTraffic: true,
  buildingShadows: true,
};

export function getGraphicsSettings(): GraphicsSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GraphicsSettings>;
    const quality: GraphicsQuality =
      parsed.quality === 'low' || parsed.quality === 'medium' || parsed.quality === 'high' || parsed.quality === 'ultra'
        ? parsed.quality
        : 'high';
    const zoomSensitivity =
      typeof parsed.zoomSensitivity === 'number' && Number.isFinite(parsed.zoomSensitivity)
        ? Math.max(0.5, Math.min(2.0, parsed.zoomSensitivity))
        : 1.0;
    return { quality, zoomSensitivity, citizenThoughts: parsed.citizenThoughts !== false,
      waterEffects: parsed.waterEffects !== false, vegetationDetails: parsed.vegetationDetails !== false,
      groundTraffic: parsed.groundTraffic !== false, buildingShadows: parsed.buildingShadows !== false };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function setGraphicsSettings(patch: Partial<GraphicsSettings>): GraphicsSettings {
  const next: GraphicsSettings = {
    ...getGraphicsSettings(),
    ...patch,
  };
  next.zoomSensitivity = Math.max(0.5, Math.min(2.0, Number(next.zoomSensitivity) || 1.0));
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

export function getQualityResolution(quality: GraphicsQuality): number {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  if (quality === 'low') return 1;
  if (quality === 'medium') return Math.min(dpr, 1.35);
  return Math.min(dpr, quality === 'ultra' ? 2.5 : 2);
}
