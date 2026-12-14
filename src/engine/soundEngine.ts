export type SoundEffectKind =
  | 'click'
  | 'build'
  | 'road'
  | 'demolish'
  | 'upgrade'
  | 'terrain'
  | 'save'
  | 'error'
  | 'coin'
  | 'siren'
  | 'meteor';

export interface AudioSettings {
  /** Compatibilidade legada: espelho de !muted */
  enabled: boolean;
  /** Compatibilidade legada: espelho de masterVolume */
  volume: number; // 0..1
  /** Controles independentes de mixagem */
  muted: boolean;
  masterVolume: number; // 0..1
  musicVolume: number; // 0..1
  ambientVolume: number; // 0..1
  sfxVolume: number; // 0..1
}

const STORAGE_KEY = 'dd:audio:v2';

function clamp01(val: unknown, fallback: number): number {
  return typeof val === 'number' && Number.isFinite(val)
    ? Math.max(0, Math.min(1, val))
    : fallback;
}

function loadSettings(): AudioSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {
        enabled: false,
        volume: 0,
        muted: true,
        masterVolume: 0,
        musicVolume: 0,
        ambientVolume: 0,
        sfxVolume: 0,
      };
    }
    const parsed = JSON.parse(raw) as Partial<AudioSettings>;
    const muted =
      typeof parsed.muted === 'boolean' ? parsed.muted : parsed.enabled === false;
    const masterVolume = clamp01(parsed.masterVolume ?? parsed.volume, 0.7);
    return {
      enabled: !muted,
      volume: masterVolume,
      muted,
      masterVolume,
      musicVolume: clamp01(parsed.musicVolume, 0.35),
      ambientVolume: clamp01(parsed.ambientVolume, 0.65),
      sfxVolume: clamp01(parsed.sfxVolume, 0.75),
    };
  } catch {
    return {
      enabled: false,
      volume: 0,
      muted: true,
      masterVolume: 0,
      musicVolume: 0,
      ambientVolume: 0,
      sfxVolume: 0,
    };
  }
}

let settings: AudioSettings = loadSettings();
let audioCtx: AudioContext | null = null;
const listeners = new Set<(s: AudioSettings) => void>();

export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function getAudioSettings(): AudioSettings {
  return { ...settings };
}

export function subscribeAudioSettings(cb: (s: AudioSettings) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function setAudioSettings(partial: Partial<AudioSettings>): AudioSettings {
  const nextMuted =
    partial.muted !== undefined
      ? Boolean(partial.muted)
      : partial.enabled !== undefined
      ? !partial.enabled
      : settings.muted;
  const nextMaster = clamp01(
    partial.masterVolume ?? partial.volume,
    settings.masterVolume
  );

  settings = {
    enabled: !nextMuted,
    volume: nextMaster,
    muted: nextMuted,
    masterVolume: nextMaster,
    musicVolume: clamp01(partial.musicVolume, settings.musicVolume),
    ambientVolume: clamp01(partial.ambientVolume, settings.ambientVolume),
    sfxVolume: clamp01(partial.sfxVolume, settings.sfxVolume),
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota
  }
  for (const cb of listeners) cb({ ...settings });
  return { ...settings };
}

function playTone(
  ctx: AudioContext,
  freq: number,
  endFreq: number,
  durationSec: number,
  gainVal: number,
  type: OscillatorType = 'sine',
  delaySec = 0
): void {
  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playSound(kind: SoundEffectKind): void {
  if (settings.muted || !settings.enabled) return;
  const effectiveVol = settings.masterVolume * settings.sfxVolume;
  if (effectiveVol <= 0.005) return;
  const ctx = getSharedAudioContext();
  if (!ctx) return;

  const v = effectiveVol * 0.16;
  try {
    switch (kind) {
      case 'click':
        playTone(ctx, 640, 520, 0.045, v * 0.45, 'triangle');
        break;
      case 'build':
        playTone(ctx, 210, 145, 0.09, v * 0.9, 'triangle');
        playTone(ctx, 440, 587, 0.11, v * 0.75, 'sine', 0.035);
        break;
      case 'road':
        playTone(ctx, 320, 390, 0.055, v * 0.55, 'triangle');
        break;
      case 'terrain':
        playTone(ctx, 260, 220, 0.065, v * 0.5, 'sine');
        break;
      case 'demolish':
        playTone(ctx, 180, 75, 0.14, v * 0.85, 'sawtooth');
        break;
      case 'upgrade':
        playTone(ctx, 523.25, 523.25, 0.11, v * 0.75, 'sine', 0);
        playTone(ctx, 659.25, 659.25, 0.12, v * 0.75, 'sine', 0.08);
        playTone(ctx, 783.99, 1046.5, 0.18, v * 0.85, 'sine', 0.16);
        break;
      case 'save':
        playTone(ctx, 587.33, 587.33, 0.09, v * 0.65, 'sine', 0);
        playTone(ctx, 880, 880, 0.14, v * 0.7, 'sine', 0.07);
        break;
      case 'error':
        playTone(ctx, 220, 165, 0.11, v * 0.65, 'square');
        break;
      case 'coin':
        playTone(ctx, 987.77, 987.77, 0.08, v * 0.65, 'sine', 0);
        playTone(ctx, 1318.5, 1318.5, 0.16, v * 0.72, 'sine', 0.07);
        break;
      case 'siren':
        playTone(ctx, 680, 920, 0.22, v * 0.55, 'triangle', 0);
        playTone(ctx, 920, 680, 0.24, v * 0.5, 'triangle', 0.22);
        break;
      case 'meteor':
        playTone(ctx, 150, 45, 0.42, v * 1.15, 'sawtooth', 0);
        playTone(ctx, 90, 38, 0.55, v * 1.1, 'triangle', 0.08);
        break;
    }
  } catch {
    // ignore Web Audio exceptions
  }
}
