export type GraphicsQuality = 'ultra' | 'high' | 'medium' | 'low';

export interface GraphicsSettings {
  quality: GraphicsQuality;
  zoomSensitivity: number; // 0.5 .. 2.0 (1.0 = padrão)
  maxFps: 30 | 60;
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

function getDefaultSettings(): GraphicsSettings {
  const mobile = isMobileDevice();
  return {
    quality: mobile ? 'medium' : 'high',
    zoomSensitivity: 1.0,
    maxFps: mobile ? 60 : 60,
    citizenThoughts: true,
    waterEffects: true,
    vegetationDetails: !mobile,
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
    const maxFps: 30 | 60 = parsed.maxFps === 30 ? 30 : 60;
    return {
      quality,
      zoomSensitivity,
      maxFps,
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

export function getQualityResolution(quality: GraphicsQuality): number {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  if (quality === 'low') return 1;
  if (quality === 'medium') return Math.min(dpr, 1.35);
  return Math.min(dpr, quality === 'ultra' ? 2.5 : 2);
}
