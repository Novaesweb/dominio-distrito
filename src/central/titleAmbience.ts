import { getAudioSettings, getSharedAudioContext } from '../engine/soundEngine';

/**
 * Trilha ambiente instrumental leve (sintetizada em Web Audio, 100% autoral e sem
 * dependências externas) para a tela inicial. Só inicia após interação do jogador
 * e respeita rigorosamente muted, masterVolume e musicVolume.
 */
class TitleAmbiencePlayer {
  private active = false;
  private timer: number | null = null;
  private masterGain: GainNode | null = null;
  private chordIndex = 0;

  // Progressão cinematográfica quente e inspiradora (Cmaj9 -> Am9 -> Fmaj9 -> G6)
  private readonly chords: number[][] = [
    [130.81, 196.0, 246.94, 293.66, 329.63],
    [110.0, 164.81, 220.0, 246.94, 261.63],
    [87.31, 174.61, 220.0, 261.63, 329.63],
    [98.0, 196.0, 246.94, 293.66, 329.63],
  ];

  public syncWithSettings(): void {
    const s = getAudioSettings();
    const targetGain = s.muted ? 0 : Math.max(0, Math.min(0.14, s.masterVolume * s.musicVolume * 0.16));
    if (targetGain <= 0.001) {
      this.stop();
      return;
    }
    if (this.masterGain) {
      const ctx = getSharedAudioContext();
      if (ctx) {
        this.masterGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.25);
      }
    }
  }

  public startIfAllowed(): void {
    const s = getAudioSettings();
    const targetGain = s.muted ? 0 : Math.max(0, Math.min(0.14, s.masterVolume * s.musicVolume * 0.16));
    if (targetGain <= 0.001) {
      this.stop();
      return;
    }
    if (this.active) {
      this.syncWithSettings();
      return;
    }
    const ctx = getSharedAudioContext();
    if (!ctx) return;

    this.active = true;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(targetGain, ctx.currentTime + 1.4);
    gain.connect(ctx.destination);
    this.masterGain = gain;

    const triggerChord = () => {
      if (!this.active || !this.masterGain) return;
      const now = ctx.currentTime;
      const notes = this.chords[this.chordIndex % this.chords.length];
      this.chordIndex += 1;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(720, now);
      filter.Q.setValueAtTime(0.7, now);
      filter.connect(this.masterGain);

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const noteGain = ctx.createGain();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);

        const peak = idx === 0 ? 0.32 : 0.16;
        noteGain.gain.setValueAtTime(0.0001, now);
        noteGain.gain.linearRampToValueAtTime(peak, now + 1.3);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 5.6);

        osc.connect(noteGain);
        noteGain.connect(filter);
        osc.start(now);
        osc.stop(now + 5.8);
      });
    };

    triggerChord();
    this.timer = window.setInterval(triggerChord, 5200);
  }

  public stop(): void {
    this.active = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.masterGain) {
      try {
        const ctx = getSharedAudioContext();
        if (ctx) {
          this.masterGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
        }
        const ref = this.masterGain;
        window.setTimeout(() => {
          try {
            ref.disconnect();
          } catch {
            // ignore
          }
        }, 350);
      } catch {
        // ignore
      }
      this.masterGain = null;
    }
  }
}

export const titleAmbience = new TitleAmbiencePlayer();
