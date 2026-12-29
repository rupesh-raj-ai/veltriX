import { createAudio, type AudioManager } from '@pillowfort/web-kit/audio';
import type { BiomeKind } from './types';

interface BiomeTrack {
  stepMs: number;
  leadWave: OscillatorType;
  melody: number[];
  bass: number[];
}

const BIOME_TRACKS: Record<BiomeKind, BiomeTrack> = {
  // Tropical C-major pentatonic / calypso riff
  forest: {
    stepMs: 148,
    leadWave: 'triangle',
    melody: [
      523.25, 0, 659.25, 783.99, 0, 659.25, 587.33, 523.25,
      440.0, 0, 523.25, 659.25, 783.99, 0, 880.0, 783.99,
      698.46, 0, 659.25, 587.33, 523.25, 0, 587.33, 659.25,
      783.99, 659.25, 587.33, 0, 523.25, 0, 659.25, 0,
    ],
    bass: [
      130.81, 0, 0, 196.0, 130.81, 0, 196.0, 0,
      110.0, 0, 0, 164.81, 110.0, 0, 164.81, 0,
      174.61, 0, 0, 130.81, 174.61, 0, 196.0, 0,
      196.0, 0, 146.83, 0, 130.81, 0, 196.0, 0,
    ],
  },
  // Bright G-major coastal steel-drum groove
  coastal: {
    stepMs: 142,
    leadWave: 'triangle',
    melody: [
      783.99, 0, 659.25, 587.33, 0, 783.99, 880.0, 783.99,
      659.25, 0, 587.33, 493.88, 587.33, 0, 659.25, 0,
      783.99, 0, 987.77, 880.0, 783.99, 0, 659.25, 587.33,
      659.25, 587.33, 493.88, 0, 392.0, 0, 587.33, 0,
    ],
    bass: [
      196.0, 0, 0, 146.83, 196.0, 0, 146.83, 0,
      164.81, 0, 0, 123.47, 164.81, 0, 123.47, 0,
      130.81, 0, 0, 196.0, 130.81, 0, 196.0, 0,
      146.83, 0, 196.0, 0, 146.83, 0, 196.0, 0,
    ],
  },
  // Upbeat D-minor / Dorian city arcade groove
  city: {
    stepMs: 134,
    leadWave: 'sawtooth',
    melody: [
      587.33, 0, 698.46, 880.0, 0, 783.99, 698.46, 587.33,
      523.25, 0, 587.33, 698.46, 0, 880.0, 783.99, 0,
      698.46, 0, 659.25, 587.33, 523.25, 0, 587.33, 698.46,
      880.0, 783.99, 698.46, 0, 587.33, 0, 523.25, 0,
    ],
    bass: [
      146.83, 0, 146.83, 0, 220.0, 0, 146.83, 0,
      130.81, 0, 130.81, 0, 196.0, 0, 130.81, 0,
      116.54, 0, 116.54, 0, 174.61, 0, 130.81, 0,
      164.81, 0, 220.0, 0, 146.83, 0, 220.0, 0,
    ],
  },
  // Driving A-minor highway overbridge riff
  overbridge: {
    stepMs: 130,
    leadWave: 'triangle',
    melody: [
      440.0, 0, 523.25, 659.25, 0, 587.33, 523.25, 440.0,
      392.0, 0, 440.0, 523.25, 659.25, 0, 783.99, 659.25,
      698.46, 0, 659.25, 523.25, 587.33, 0, 659.25, 783.99,
      880.0, 783.99, 659.25, 0, 523.25, 0, 440.0, 0,
    ],
    bass: [
      110.0, 0, 164.81, 0, 110.0, 0, 164.81, 0,
      130.81, 0, 196.0, 0, 130.81, 0, 196.0, 0,
      174.61, 0, 130.81, 0, 146.83, 0, 196.0, 0,
      164.81, 0, 196.0, 0, 110.0, 0, 164.81, 0,
    ],
  },
  // Soaring E-minor / G-major alpine summit theme
  mountain: {
    stepMs: 138,
    leadWave: 'triangle',
    melody: [
      659.25, 0, 783.99, 987.77, 0, 880.0, 783.99, 659.25,
      587.33, 0, 659.25, 783.99, 0, 987.77, 880.0, 783.99,
      659.25, 0, 587.33, 493.88, 587.33, 0, 659.25, 783.99,
      880.0, 783.99, 659.25, 0, 587.33, 0, 659.25, 0,
    ],
    bass: [
      164.81, 0, 0, 123.47, 164.81, 0, 196.0, 0,
      146.83, 0, 0, 110.0, 146.83, 0, 196.0, 0,
      130.81, 0, 0, 196.0, 146.83, 0, 220.0, 0,
      196.0, 0, 146.83, 0, 164.81, 0, 123.47, 0,
    ],
  },
};

/**
 * Procedural tropical Web Audio API soundtrack and arcade SFX,
 * routed through @pillowfort/web-kit/audio for unified unlock, mute, and volume buses.
 */
export class RushAudio {
  private audio: AudioManager;
  private bgmTimer: number | null = null;
  private step = 0;
  private bgmRunning = false;
  private bgmPaused = false;
  private speedIntensity = 0;
  private currentTrackId: string | null = null;
  private activeTrack: BiomeTrack = BIOME_TRACKS.forest;
  private bgmSessionGain: GainNode | null = null;
  private readonly activeBgmNodes = new Set<AudioScheduledSourceNode>();

  constructor() {
    this.audio = createAudio({
      bgmVolume: 0.38,
      sfxVolume: 0.72,
      muteStorageKey: 'bicycle_rush_muted',
    });
  }

  public unlock(): void {
    this.audio.unlock();
  }

  public isMuted(): boolean {
    return this.audio.isMuted();
  }

  public toggleMute(): boolean {
    this.audio.unlock();
    return this.audio.toggleMute();
  }

  public setSpeedIntensity(v: number): void {
    this.speedIntensity = Math.max(0, Math.min(1, v));
  }

  public isBgmPlaying(): boolean {
    return this.bgmRunning && !this.bgmPaused;
  }

  public getBgmTrackId(): string | null {
    return this.bgmRunning ? this.currentTrackId : null;
  }

  public getBgmStep(): number {
    return this.step;
  }

  public setPaused(paused: boolean): void {
    this.bgmPaused = paused;
    if (paused) {
      this.silenceActiveBgmNodes();
    }
  }

  public startBgm(biome: BiomeKind = 'forest', levelId = 1): void {
    // Always stop and clean up any previous BGM session so tracks never overlap or linger across levels
    this.stopBgm();
    this.audio.unlock();

    this.activeTrack = BIOME_TRACKS[biome] ?? BIOME_TRACKS.forest;
    this.currentTrackId = `${biome}_L${levelId}`;
    this.step = 0;
    this.bgmRunning = true;
    this.bgmPaused = false;

    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmRunning || this.bgmPaused || document.hidden || this.audio.isMuted()) return;
      this.playBgmStep();
    }, this.activeTrack.stepMs);
  }

  public stopBgm(): void {
    this.bgmRunning = false;
    this.bgmPaused = false;
    this.step = 0;
    this.speedIntensity = 0;
    this.currentTrackId = null;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.silenceActiveBgmNodes();
    this.audio.stopBgm();
  }

  private silenceActiveBgmNodes(): void {
    for (const node of this.activeBgmNodes) {
      try {
        node.onended = null;
        node.stop();
        node.disconnect();
      } catch {
        // Ignore nodes that have already stopped
      }
    }
    this.activeBgmNodes.clear();

    if (this.bgmSessionGain) {
      try {
        const ctx = this.audio.context;
        if (ctx) {
          this.bgmSessionGain.gain.cancelScheduledValues(ctx.currentTime);
          this.bgmSessionGain.gain.setValueAtTime(0, ctx.currentTime);
        }
        this.bgmSessionGain.disconnect();
      } catch {
        // Ignore already disconnected gain node
      }
      this.bgmSessionGain = null;
    }
  }

  private trackBgmNode(node: AudioScheduledSourceNode): void {
    this.activeBgmNodes.add(node);
    node.onended = () => {
      this.activeBgmNodes.delete(node);
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    };
  }

  private playBgmStep(): void {
    const ctx = this.audio.context;
    const bus = this.audio.bgmGain;
    if (!ctx || !bus || ctx.state !== 'running') return;

    if (!this.bgmSessionGain) {
      this.bgmSessionGain = ctx.createGain();
      this.bgmSessionGain.gain.setValueAtTime(1, ctx.currentTime);
      this.bgmSessionGain.connect(bus);
    }
    const sessionBus = this.bgmSessionGain;

    const now = ctx.currentTime + 0.015;
    const melodyNotes = this.activeTrack.melody;
    const bassNotes = this.activeTrack.bass;
    const idx = this.step % melodyNotes.length;
    this.step++;

    // Steel-drum / synth lead melody
    const mFreq = melodyNotes[idx];
    if (mFreq > 0) {
      const osc = ctx.createOscillator();
      const harm = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = this.activeTrack.leadWave;
      harm.type = 'sine';
      osc.frequency.setValueAtTime(mFreq, now);
      harm.frequency.setValueAtTime(mFreq * 2, now);

      const leadPeak = this.activeTrack.leadWave === 'sawtooth' ? 0.09 : 0.16;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(leadPeak, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

      const hGain = ctx.createGain();
      hGain.gain.value = 0.25;

      osc.connect(gain);
      harm.connect(hGain);
      hGain.connect(gain);
      gain.connect(sessionBus);

      this.trackBgmNode(osc);
      this.trackBgmNode(harm);

      osc.start(now);
      harm.start(now);
      osc.stop(now + 0.26);
      harm.stop(now + 0.26);
    }

    // Warm island / arcade bass
    const bFreq = bassNotes[idx];
    if (bFreq > 0) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(bFreq, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.connect(gain);
      gain.connect(sessionBus);
      this.trackBgmNode(osc);
      osc.start(now);
      osc.stop(now + 0.28);
    }

    // Light shaker pulse on off-beats
    if (idx % 2 === 1) {
      this.playNoiseBurst(ctx, sessionBus, now, 0.04, 5200, 0.04 + this.speedIntensity * 0.03, true);
    }
  }

  private playNoiseBurst(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    dur: number,
    filterHz: number,
    vol: number,
    trackAsBgm = false,
  ): void {
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = filterHz;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    if (trackAsBgm) {
      this.trackBgmNode(src);
    }
    src.start(time);
  }

  public playClick(): void {
    this.audio.unlock();
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.055);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playCountdownBeep(isGo: boolean): void {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isGo ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    if (isGo) {
      osc.frequency.setValueAtTime(1174.66, now + 0.08);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isGo ? 0.24 : 0.22, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.42 : 0.22));
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + (isGo ? 0.44 : 0.24));
  }

  public playCashPickup(): void {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const notes = [880, 1318.51];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playRampJump(): void {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.24);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.30);

    this.playNoiseBurst(ctx, bus, now, 0.22, 1200, 0.14);
  }

  public playTrick(): void {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const notes = [587.33, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(t);
      osc.stop(t + 0.16);
    });
  }

  public playLanding(): void {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.11);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playFinishFanfare(): void {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.24, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(gain);
      gain.connect(bus);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  public playHazardBump(): void {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.16);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(bus);
    osc.start(now);
    osc.stop(now + 0.2);

    this.playNoiseBurst(ctx, bus, now, 0.12, 600, 0.16);
  }

  public playMudSplash(): void {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    this.playNoiseBurst(ctx, bus, now, 0.14, 900, 0.12);
  }

  public playBikeCrash(): void {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;

    // Low impact thud
    const thud = ctx.createOscillator();
    const thudGain = ctx.createGain();
    thud.type = 'triangle';
    thud.frequency.setValueAtTime(150, now);
    thud.frequency.exponentialRampToValueAtTime(38, now + 0.22);
    thudGain.gain.setValueAtTime(0.32, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    thud.connect(thudGain);
    thudGain.connect(bus);
    thud.start(now);
    thud.stop(now + 0.26);

    // Metallic bike frame clatter
    const clankFreqs = [420, 610, 310];
    clankFreqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      const t = now + idx * 0.045;
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.65, t + 0.09);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
      osc.connect(g);
      g.connect(bus);
      osc.start(t);
      osc.stop(t + 0.12);
    });

    // Skid/tumble scrape
    this.playNoiseBurst(ctx, bus, now + 0.02, 0.24, 1100, 0.18);
  }

  public playRemount(): void {
    const ctx = this.audio.context;
    const bus = this.audio.sfxGain;
    if (!ctx || !bus || this.audio.isMuted()) return;
    const now = ctx.currentTime;
    const notes = [392, 523.25];
    notes.forEach((f, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.06;
      osc.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(g);
      g.connect(bus);
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  public dispose(): void {
    this.stopBgm();
    this.audio.dispose();
  }
}
