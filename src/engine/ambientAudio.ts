import {
  getAudioSettings,
  getSharedAudioContext,
  subscribeAudioSettings,
  type AudioSettings,
} from './soundEngine';

export interface SpatialAudioMetrics {
  /** 0..1 proximidade e densidade de água/rio sob a câmera */
  waterProximity: number;
  /** 0..1 proximidade de fontes/praças aquáticas */
  fountainProximity: number;
  /** 0..1 proximidade de árvores/parques */
  forestProximity: number;
  /** 0..1 densidade de trânsito/veículos perto da câmera (0 em área vazia) */
  trafficDensity: number;
  /** 0..1 obras ativas perto da câmera */
  constructionProximity: number;
  /** Presença de serviços de emergência próximos */
  hasHospitalNear: boolean;
  hasFireNear: boolean;
  hasPoliceNear: boolean;
  /** Estado do ambiente */
  isNight: boolean;
  isRaining?: boolean;
  speed: number;
  zoom: number;
}

const DEFAULT_METRICS: SpatialAudioMetrics = {
  waterProximity: 0,
  fountainProximity: 0,
  forestProximity: 0.25,
  trafficDensity: 0,
  constructionProximity: 0,
  hasHospitalNear: false,
  hasFireNear: false,
  hasPoliceNear: false,
  isNight: false,
  speed: 1,
  zoom: 0.68,
};

// Progressão original serena em Ré Maior / Lá Maior pentatônica (100% procedural)
const MUSIC_CHORDS: number[][] = [
  [293.66, 369.99, 440.0, 554.37], // Dmaj7
  [246.94, 329.63, 392.0, 493.88], // Bm7 / Em feel
  [196.0, 293.66, 369.99, 440.0], // Gmaj9
  [220.0, 329.63, 440.0, 554.37], // A6
];

/**
 * Motor leve de áudio ambiental espacial e música calma 100% procedural (Web Audio API):
 * - Zero arquivos externos com direitos autorais;
 * - Buffers de ruído filtrados reaproveitados (baixo custo de CPU);
 * - Modula suavemente volume de água, vento, folhas, trânsito, obras e eventos conforme posição da câmera.
 */
class AmbientAudioEngine {
  private running = false;
  private initializedNodes = false;
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private musicBus: GainNode | null = null;

  private windGain: GainNode | null = null;
  private leavesGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private fountainGain: GainNode | null = null;
  private trafficGain: GainNode | null = null;
  private engineHumGain: GainNode | null = null;

  private sources: AudioScheduledSourceNode[] = [];
  private metrics: SpatialAudioMetrics = { ...DEFAULT_METRICS };
  private settings: AudioSettings = getAudioSettings();
  private unsubSettings: (() => void) | null = null;
  private eventTimer: number | null = null;
  private musicTimer: number | null = null;
  private chordIndex = 0;

  private onUserGesture = () => {
    if (!this.running) return;
    this.ensureGraph();
    this.applyGains();
  };

  public start(): void {
    if (this.running) return;
    this.running = true;
    this.settings = getAudioSettings();
    this.unsubSettings = subscribeAudioSettings((s) => {
      this.settings = s;
      this.applyGains();
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', this.onUserGesture, { passive: true });
      window.addEventListener('keydown', this.onUserGesture, { passive: true });

      this.eventTimer = window.setInterval(() => this.tickSpatialEvents(), 2400);
      this.musicTimer = window.setInterval(() => this.tickCalmMusicChord(), 5400);
    }
  }

  public stop(): void {
    if (!this.running) return;
    this.running = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerdown', this.onUserGesture);
      window.removeEventListener('keydown', this.onUserGesture);
      if (this.eventTimer !== null) window.clearInterval(this.eventTimer);
      if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    }
    this.eventTimer = null;
    this.musicTimer = null;
    this.unsubSettings?.();
    this.unsubSettings = null;
    this.teardownGraph();
  }

  public updateSpatialMetrics(next: SpatialAudioMetrics): void {
    this.metrics = next;
    if (this.initializedNodes) {
      this.applyGains();
    }
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number, pink = true): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      if (pink) {
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.95 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.018) * 1.45;
      } else {
        data[i] = white * 0.35;
      }
    }
    return buffer;
  }

  private ensureGraph(): void {
    if (this.initializedNodes) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      return;
    }
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    this.ctx = ctx;

    try {
      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      this.masterGain = master;

      const ambientBus = ctx.createGain();
      ambientBus.gain.value = 0;
      ambientBus.connect(master);
      this.ambientBus = ambientBus;

      const musicBus = ctx.createGain();
      musicBus.gain.value = 0;
      musicBus.connect(master);
      this.musicBus = musicBus;

      const pinkBuf = this.createNoiseBuffer(ctx, 3.0, true);
      const whiteBuf = this.createNoiseBuffer(ctx, 2.5, false);

      const makeLoopNoise = (
        buf: AudioBuffer,
        filterType: BiquadFilterType,
        freq: number,
        q: number
      ): { gain: GainNode; filter: BiquadFilterNode } => {
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = freq;
        filter.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.value = 0.0001;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ambientBus);
        src.start();
        this.sources.push(src);
        return { gain, filter };
      };

      // 1. Vento suave com modulação orgânica lenta
      const wind = makeLoopNoise(pinkBuf, 'bandpass', 310, 0.85);
      const windLfo = ctx.createOscillator();
      const windLfoGain = ctx.createGain();
      windLfo.frequency.value = 0.14;
      windLfoGain.gain.value = 95;
      windLfo.connect(windLfoGain);
      windLfoGain.connect(wind.filter.frequency);
      windLfo.start();
      this.sources.push(windLfo);
      this.windGain = wind.gain;

      // 2. Folhas das árvores (farfalhar agudo suave)
      const leaves = makeLoopNoise(whiteBuf, 'bandpass', 1850, 1.4);
      this.leavesGain = leaves.gain;

      // 3. Água corrente (rios e orla)
      const water = makeLoopNoise(pinkBuf, 'bandpass', 760, 0.7);
      this.waterGain = water.gain;

      // 3B. Chuva suave integrada ao clima (sem alterar iluminação do mapa)
      const rain = makeLoopNoise(whiteBuf, 'bandpass', 1450, 0.55);
      this.rainGain = rain.gain;

      // 4. Fontes de água (brilho cristalino agudo)
      const fountain = makeLoopNoise(whiteBuf, 'highpass', 2400, 0.8);
      this.fountainGain = fountain.gain;

      // 5. Trânsito urbano (ruído grave de rodagem/fluxo)
      const traffic = makeLoopNoise(pinkBuf, 'lowpass', 220, 0.9);
      this.trafficGain = traffic.gain;

      // 6. Zumbido sutil de motores em avenidas movimentadas
      const engOsc = ctx.createOscillator();
      engOsc.type = 'sawtooth';
      engOsc.frequency.value = 72;
      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 145;
      const engGain = ctx.createGain();
      engGain.gain.value = 0.0001;
      engOsc.connect(engFilter);
      engFilter.connect(engGain);
      engGain.connect(ambientBus);
      engOsc.start();
      this.sources.push(engOsc);
      this.engineHumGain = engGain;

      this.initializedNodes = true;
      this.applyGains();
    } catch {
      this.teardownGraph();
    }
  }

  private teardownGraph(): void {
    for (const s of this.sources) {
      try {
        s.stop();
        s.disconnect();
      } catch {
        // ignore
      }
    }
    this.sources = [];
    this.masterGain?.disconnect();
    this.ambientBus?.disconnect();
    this.musicBus?.disconnect();
    this.masterGain = null;
    this.ambientBus = null;
    this.musicBus = null;
    this.windGain = null;
    this.leavesGain = null;
    this.waterGain = null;
    this.rainGain = null;
    this.fountainGain = null;
    this.trafficGain = null;
    this.engineHumGain = null;
    this.initializedNodes = false;
  }

  private applyGains(): void {
    if (!this.ctx || !this.initializedNodes || !this.masterGain || !this.ambientBus || !this.musicBus) {
      return;
    }
    const now = this.ctx.currentTime;
    const muted = this.settings.muted || !this.settings.enabled;
    const masterVal = muted ? 0 : this.settings.masterVolume;
    const ambVal = muted ? 0 : this.settings.ambientVolume;
    const musVal = muted ? 0 : this.settings.musicVolume;

    this.masterGain.gain.setTargetAtTime(masterVal, now, 0.14);
    this.ambientBus.gain.setTargetAtTime(ambVal, now, 0.18);
    this.musicBus.gain.setTargetAtTime(musVal * 0.18, now, 0.25);

    const m = this.metrics;
    const zoomBoost = Math.max(0.45, Math.min(1.25, m.zoom / 0.72));
    const speedActive = m.speed > 0 ? 1 : 0.22;

    // Vento mais audível quando afastado ou perto da natureza
    const windTarget = 0.022 + (1 - Math.min(1, m.zoom)) * 0.025 + m.forestProximity * 0.014;
    const leavesTarget = m.forestProximity * 0.026 * zoomBoost;
    // Água sobe suavemente ao aproximar a câmera de rios/praias e diminui ao afastar
    const waterTarget = m.waterProximity * 0.085 * zoomBoost;
    const fountainTarget = m.fountainProximity * 0.042 * zoomBoost;
    // Região vazia tem trânsito zerado!
    const trafficTarget = m.trafficDensity * 0.09 * zoomBoost * speedActive;
    const engineTarget = m.trafficDensity * 0.016 * zoomBoost * speedActive;

    this.windGain?.gain.setTargetAtTime(windTarget, now, 0.35);
    this.leavesGain?.gain.setTargetAtTime(leavesTarget, now, 0.35);
    this.waterGain?.gain.setTargetAtTime(waterTarget, now, 0.28);
    this.rainGain?.gain.setTargetAtTime(m.isRaining ? 0.055 * zoomBoost : 0.0001, now, 0.45);
    this.fountainGain?.gain.setTargetAtTime(fountainTarget, now, 0.28);
    this.trafficGain?.gain.setTargetAtTime(trafficTarget, now, 0.32);
    this.engineHumGain?.gain.setTargetAtTime(engineTarget, now, 0.32);
  }

  private tickCalmMusicChord(): void {
    if (!this.running || !this.initializedNodes || !this.ctx || !this.musicBus) return;
    if (this.settings.muted || this.settings.masterVolume <= 0.01 || this.settings.musicVolume <= 0.01) {
      return;
    }
    if (this.ctx.state !== 'running') return;

    const chord = MUSIC_CHORDS[this.chordIndex % MUSIC_CHORDS.length];
    this.chordIndex++;
    const now = this.ctx.currentTime;

    for (let i = 0; i < chord.length; i++) {
      const freq = chord[i];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 920;

      const peak = i === 0 ? 0.095 : 0.052;
      gain.gain.setValueAtTime(0.0001, now + i * 0.06);
      gain.gain.linearRampToValueAtTime(peak, now + i * 0.06 + 1.1);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.06 + 5.1);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicBus);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 5.2);
    }
  }

  private tickSpatialEvents(): void {
    if (!this.running || !this.initializedNodes || !this.ctx || !this.ambientBus) return;
    if (this.settings.muted || this.settings.masterVolume <= 0.01 || this.settings.ambientVolume <= 0.01) {
      return;
    }
    if (this.ctx.state !== 'running') return;

    const m = this.metrics;
    const ctx = this.ctx;
    const bus = this.ambientBus;
    const now = ctx.currentTime;
    const zoomScale = Math.max(0.4, Math.min(1.2, m.zoom / 0.72));

    // A. Pássaros diurnos perto de árvores/parques
    if (!m.isNight && m.forestProximity > 0.14 && Math.random() < 0.34 + m.forestProximity * 0.28) {
      const base = 1950 + Math.random() * 950;
      const chirps = 2 + Math.floor(Math.random() * 2);
      for (let c = 0; c < chirps; c++) {
        const t = now + c * 0.14;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(base, t);
        osc.frequency.exponentialRampToValueAtTime(base * 1.28, t + 0.055);
        osc.frequency.exponentialRampToValueAtTime(base * 0.92, t + 0.11);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.018 * m.forestProximity * zoomScale, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        osc.connect(g);
        g.connect(bus);
        osc.start(t);
        osc.stop(t + 0.13);
      }
    }

    // B. Sons noturnos (grilos suaves) à noite
    if (m.isNight && Math.random() < 0.45) {
      const pulses = 3 + Math.floor(Math.random() * 2);
      for (let p = 0; p < pulses; p++) {
        const t = now + p * 0.075;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(4200 + (p % 2) * 140, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.0085 * zoomScale, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.055);
        osc.connect(g);
        g.connect(bus);
        osc.start(t);
        osc.stop(t + 0.06);
      }
    }

    // C. Obras em andamento perto da câmera (marteladas suaves)
    if (m.speed > 0 && m.constructionProximity > 0.12 && Math.random() < 0.52) {
      const hits = 2 + Math.floor(Math.random() * 2);
      for (let h = 0; h < hits; h++) {
        const t = now + h * 0.24;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(340 + Math.random() * 90, t);
        osc.frequency.exponentialRampToValueAtTime(115, t + 0.065);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.028 * m.constructionProximity * zoomScale, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
        osc.connect(g);
        g.connect(bus);
        osc.start(t);
        osc.stop(t + 0.085);
      }
    }

    // D. Buzina ocasional distante (somente quando há trânsito relevante na região)
    if (m.speed > 0 && m.trafficDensity > 0.36 && Math.random() < 0.11) {
      const t = now + 0.15;
      for (const freq of [392, 493.88]) {
        const osc = ctx.createOscillator();
        const filt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, t);
        filt.type = 'bandpass';
        filt.frequency.value = 680;
        filt.Q.value = 1.6;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(0.011 * m.trafficDensity * zoomScale, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
        osc.connect(filt);
        filt.connect(g);
        g.connect(bus);
        osc.start(t);
        osc.stop(t + 0.28);
      }
    }

    // E. Sirenes ocasionais e distantes (ambulância / bombeiros / polícia quando próximos)
    if (
      m.speed > 0 &&
      m.trafficDensity > 0.15 &&
      (m.hasHospitalNear || m.hasFireNear || m.hasPoliceNear) &&
      Math.random() < 0.07
    ) {
      const t = now + 0.1;
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sine';
      filt.type = 'bandpass';
      filt.frequency.value = 820;
      if (m.hasHospitalNear) {
        // Hi-lo suave de ambulância
        osc.frequency.setValueAtTime(680, t);
        osc.frequency.setValueAtTime(880, t + 0.32);
        osc.frequency.setValueAtTime(680, t + 0.64);
        osc.frequency.setValueAtTime(880, t + 0.96);
      } else {
        // Sweep suave de bombeiros / polícia
        osc.frequency.setValueAtTime(560, t);
        osc.frequency.linearRampToValueAtTime(980, t + 0.55);
        osc.frequency.linearRampToValueAtTime(560, t + 1.15);
      }
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.012 * zoomScale, t + 0.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.25);
      osc.connect(filt);
      filt.connect(g);
      g.connect(bus);
      osc.start(t);
      osc.stop(t + 1.3);
    }
  }
}

export const ambientAudio = new AmbientAudioEngine();
