import { MusicTrackId, SurfaceKind } from './types';

export const MUSIC_TRACK_META: { id: MusicTrackId; name: string; mood: string }[] = [
  { id: 'auto', name: 'Auto Match', mood: 'Matches each world' },
  { id: 'meadow', name: 'Morning Kalimba', mood: 'Warm acoustic pluck' },
  { id: 'jungle', name: 'Canopy Marimba', mood: 'Wooden groove & shaker' },
  { id: 'lunar', name: 'Lunar Music Box', mood: 'Celesta chimes & shimmer' },
];

/**
 * Procedural Web Audio foley & 3 distinct indie soundtracks.
 * 100% self-contained (zero external audio files) so it works offline in Android APKs.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicPlaying = false;
  private trackMode: 'meadow' | 'jungle' | 'lunar' = 'meadow';
  private acornStreak = 0;
  private lastAcornTime = 0;
  private lastPlantTime = 0;
  private lastTumbleTime = 0;

  // Track 1: Warm F Lydian / D Minor pentatonic (Meadow)
  private readonly meadowNotes = [174.61, 196.0, 220.0, 261.63, 293.66, 329.63, 349.23, 392.0, 440.0, 523.25, 587.33, 659.25];
  private readonly meadowRoots = [174.61, 146.83, 196.0, 130.81];
  private readonly meadowMelody = [6, -1, 8, 9, -1, 7, 6, 4, 5, -1, 8, -1, 9, 10, 8, 6];

  // Track 2: Lively G Mixolydian / Dorian wooden marimba (Jungle)
  private readonly jungleNotes = [196.0, 220.0, 246.94, 293.66, 329.63, 392.0, 440.0, 493.88, 587.33, 659.25];
  private readonly jungleRoots = [146.83, 196.0, 164.81, 196.0];
  private readonly jungleMelody = [5, 7, -1, 8, 6, 5, -1, 3, 4, 6, 7, -1, 9, 8, 6, 5];

  // Track 3: Ethereal C Maj9 / A Min9 celestial music box (Lunar Moon)
  private readonly lunarNotes = [261.63, 293.66, 329.63, 392.0, 493.88, 523.25, 587.33, 659.25, 783.99, 987.77, 1046.5];
  private readonly lunarRoots = [130.81, 110.0, 146.83, 164.81];
  private readonly lunarMelody = [7, -1, -1, 9, 8, -1, 6, -1, 5, -1, 7, -1, 10, -1, 8, -1];

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setTrack(track: 'meadow' | 'jungle' | 'lunar'): void {
    if (this.trackMode === track) return;
    this.trackMode = track;
    this.musicStep = 0;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.master && this.ctx) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(mute ? 0 : 0.85, now, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.85;
      this.master.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.92;
      this.sfxGain.connect(this.master);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.28;
      this.musicGain.connect(this.master);

      const length = Math.floor(this.ctx.sampleRate * 1.2);
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    if (!this.musicPlaying) {
      this.startMusic();
    }
  }

  public startMusic(): void {
    if (this.musicPlaying || !this.ctx) return;
    this.musicPlaying = true;
    const tick = () => {
      if (!this.musicPlaying) return;
      if (this.ctx && this.ctx.state === 'running' && !this.muted && this.musicGain) {
        this.playMusicStep();
      }
      const stepMs = this.trackMode === 'jungle' ? 235 : this.trackMode === 'lunar' ? 375 : 310;
      this.musicTimer = window.setTimeout(tick, stepMs);
    };
    tick();
  }

  public stopMusic(): void {
    this.musicPlaying = false;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private playMusicStep(): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const step = this.musicStep;

    if (this.trackMode === 'jungle') {
      const bar = Math.floor(step / 8) % this.jungleRoots.length;
      const beat = step % 8;

      // Syncopated warm tom / woodblock pulse
      if (beat === 0 || beat === 3 || beat === 6) {
        this.playWoodTom(this.jungleRoots[bar] * 0.72, now, beat === 0 ? 0.34 : 0.22);
      }
      // Crisp bamboo shaker off-beats
      if (this.noiseBuffer && (beat % 2 === 1 || beat === 4)) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 4800;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(beat === 1 ? 0.08 : 0.045, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        src.connect(hp).connect(g).connect(this.musicGain);
        src.start(now, Math.random() * 0.4, 0.065);
      }
      // Bouncy hollow marimba melody
      const mIdx = this.jungleMelody[step % this.jungleMelody.length];
      if (mIdx >= 0) {
        this.playMarimba(this.jungleNotes[mIdx], now, 0.24, 0.38);
      }
      if (beat % 2 === 0) {
        this.playMarimba(this.jungleNotes[(bar + beat) % 5], now, 0.14, 0.28);
      }
    } else if (this.trackMode === 'lunar') {
      const bar = Math.floor(step / 8) % this.lunarRoots.length;
      const beat = step % 8;

      // Deep velvety ambient cosmos pad
      if (beat === 0) {
        const root = this.lunarRoots[bar];
        const pad = this.ctx.createOscillator();
        const pad2 = this.ctx.createOscillator();
        const f = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        pad.type = 'sine';
        pad2.type = 'triangle';
        pad.frequency.setValueAtTime(root, now);
        pad2.frequency.setValueAtTime(root * 2.003, now);
        f.type = 'lowpass';
        f.frequency.setValueAtTime(520, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.24, now + 0.55);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 3.2);
        pad.connect(f);
        pad2.connect(f);
        f.connect(g).connect(this.musicGain);
        pad.start(now);
        pad2.start(now);
        pad.stop(now + 3.3);
        pad2.stop(now + 3.3);
      }

      // Sparkling music box celesta chimes
      const mIdx = this.lunarMelody[step % this.lunarMelody.length];
      if (mIdx >= 0) {
        this.playCelesta(this.lunarNotes[mIdx], now, 0.18, 1.9);
      }
      if (beat === 2 || beat === 6) {
        this.playCelesta(this.lunarNotes[(beat + bar * 2) % 8], now, 0.09, 1.5);
      }
    } else {
      // Morning Meadow Kalimba
      const bar = Math.floor(step / 8) % this.meadowRoots.length;
      const beat = step % 8;
      if (beat === 0) {
        const root = this.meadowRoots[bar];
        const pad = this.ctx.createOscillator();
        const padGain = this.ctx.createGain();
        const padFilter = this.ctx.createBiquadFilter();
        pad.type = 'triangle';
        pad.frequency.setValueAtTime(root, now);
        padFilter.type = 'lowpass';
        padFilter.frequency.setValueAtTime(420, now);
        padGain.gain.setValueAtTime(0.0001, now);
        padGain.gain.linearRampToValueAtTime(0.28, now + 0.14);
        padGain.gain.exponentialRampToValueAtTime(0.0008, now + 2.35);
        pad.connect(padFilter).connect(padGain).connect(this.musicGain);
        pad.start(now);
        pad.stop(now + 2.4);
      }
      const arpOffsets = [0, 2, 4, 6, 4, 2];
      const arpIdx = arpOffsets[beat % arpOffsets.length];
      const shift = bar === 1 ? -1 : bar === 2 ? 1 : bar === 3 ? -2 : 0;
      const noteIdx = Math.max(0, Math.min(this.meadowNotes.length - 1, arpIdx + shift + 3));
      if (beat % 2 === 0 || Math.random() > 0.35) {
        this.playKalimbaNote(this.meadowNotes[noteIdx], now, 0.16, 0.75);
      }
      const mIdx = this.meadowMelody[step % this.meadowMelody.length];
      if (mIdx >= 0 && (step % 32 < 16 || beat % 4 === 0)) {
        this.playKalimbaNote(this.meadowNotes[Math.min(this.meadowNotes.length - 1, mIdx)], now, 0.18, 1.15);
      }
    }

    this.musicStep++;
  }

  private playKalimbaNote(freq: number, time: number, vol: number, dur: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    harm.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    harm.frequency.setValueAtTime(freq * 2, time);

    const hGain = this.ctx.createGain();
    hGain.gain.setValueAtTime(0.18, time);
    hGain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);

    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, time + dur);
    osc.connect(g);
    harm.connect(hGain).connect(g);
    g.connect(this.musicGain);
    osc.start(time);
    harm.start(time);
    osc.stop(time + dur + 0.05);
    harm.stop(time + 0.12);
  }

  private playMarimba(freq: number, time: number, vol: number, dur: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.005);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g).connect(this.musicGain);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  private playWoodTom(freq: number, time: number, vol: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq * 1.65, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.8, time + 0.14);
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
    osc.connect(g).connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.24);
  }

  private playCelesta(freq: number, time: number, vol: number, dur: number): void {
    if (!this.ctx || !this.musicGain) return;
    const o1 = this.ctx.createOscillator();
    const o2 = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o1.type = 'sine';
    o2.type = 'sine';
    o1.frequency.setValueAtTime(freq, time);
    o2.frequency.setValueAtTime(freq * 3, time);
    const o2g = this.ctx.createGain();
    o2g.gain.setValueAtTime(0.14, time);
    o2g.gain.exponentialRampToValueAtTime(0.001, time + 0.25);

    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0005, time + dur);
    o1.connect(g);
    o2.connect(o2g).connect(g);
    g.connect(this.musicGain);
    o1.start(time);
    o2.start(time);
    o1.stop(time + dur + 0.05);
    o2.stop(time + 0.32);
  }

  public playStiltPlant(surface: SurfaceKind | 'log', intensity = 0.7): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastPlantTime < 0.045) return;
    this.lastPlantTime = now;

    const clamped = Math.max(0.25, Math.min(1.2, intensity));
    const baseFreq =
      surface === 'moon_rock' || surface === 'moon_float'
        ? 110
        : surface === 'stone' || surface === 'ice' || surface === 'jungle_stone'
        ? 340
        : surface === 'wood' || surface === 'seesaw' || surface === 'crumble' || surface === 'bamboo'
        ? 215
        : surface === 'raft'
        ? 150
        : surface === 'log'
        ? 175
        : 132;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = surface === 'stone' || surface === 'ice' ? 'triangle' : 'sine';
    const jitter = 0.92 + Math.random() * 0.16;
    osc.frequency.setValueAtTime(baseFreq * 1.45 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.52 * jitter, now + 0.09);

    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.32 * clamped, now + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.12);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);

    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value =
        surface === 'moon_rock' || surface === 'moon_float'
          ? 520
          : surface === 'ice'
          ? 2400
          : surface === 'stone'
          ? 1400
          : 780;
      filter.Q.value = surface === 'moon_rock' ? 0.9 : 2.2;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.18 * clamped, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      src.connect(filter).connect(ng).connect(this.sfxGain);
      src.start(now, Math.random() * 0.4, 0.08);
    }

    if (surface === 'raft') {
      this.playSoftSplash(0.35 * clamped);
    }
  }

  public playStiltLift(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(860, now + 0.09);
    filter.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.055, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
    src.connect(filter).connect(g).connect(this.sfxGain);
    src.start(now, Math.random() * 0.3, 0.12);
  }

  public playMushroomBounce(isGeyser = false): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isGeyser ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isGeyser ? 190 : 140, now);
    osc.frequency.exponentialRampToValueAtTime(isGeyser ? 680 : 420, now + (isGeyser ? 0.24 : 0.12));
    osc.frequency.exponentialRampToValueAtTime(isGeyser ? 420 : 280, now + (isGeyser ? 0.42 : 0.24));
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.36, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, now + (isGeyser ? 0.46 : 0.3));
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  public playCrumbleCrack(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.045;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = this.ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 600 + Math.random() * 600;
      f.Q.value = 3;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
      src.connect(f).connect(g).connect(this.sfxGain);
      src.start(t, Math.random() * 0.5, 0.08);
    }
  }

  public playSoftSplash(strength = 0.7): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1600 * strength + 500, now);
    f.frequency.exponentialRampToValueAtTime(320, now + 0.38);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.28 * strength, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.42);
    src.connect(f).connect(g).connect(this.sfxGain);
    src.start(now, Math.random() * 0.3, 0.44);
  }

  public playAcorn(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastAcornTime < 2.2) {
      this.acornStreak = Math.min(5, this.acornStreak + 1);
    } else {
      this.acornStreak = 0;
    }
    this.lastAcornTime = now;

    const pitchBoost = Math.pow(1.06, this.acornStreak);
    const notes = [587.33 * pitchBoost, 880 * pitchBoost];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + i * 0.055;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.32);
      osc.connect(g).connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  public playCheckpoint(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const chord = [392.0, 523.25, 659.25, 783.99];
    chord.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + i * 0.07;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.95);
      osc.connect(g).connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.0);
    });
  }

  public playUnlockFanfare(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + i * 0.075;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 1.3);
      osc.connect(g).connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.35);
    });
  }

  public playVictory(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const fanfare = [349.23, 440.0, 523.25, 698.46, 880.0];
    fanfare.forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + i * 0.085;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.22, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 1.2);
      osc.connect(g).connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 1.25);
    });
  }

  public playWipeout(reason: 'fall' | 'water' | 'bonk' | 'tip' | 'croc'): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;

    if (reason === 'water' || reason === 'croc') {
      this.playSoftSplash(1.1);
    } else {
      this.playStiltPlant('wood', 1.15);
      setTimeout(() => this.playStiltPlant('stone', 0.65), 85);
    }

    const osc = this.ctx.createOscillator();
    const vibrato = this.ctx.createOscillator();
    const vibGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(reason === 'croc' ? 290 : 360, now + 0.04);
    osc.frequency.exponentialRampToValueAtTime(reason === 'croc' ? 140 : 245, now + 0.36);

    vibrato.type = 'sine';
    vibrato.frequency.value = 18;
    vibGain.gain.value = 18;
    vibrato.connect(vibGain).connect(osc.frequency);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(920, now + 0.04);
    filter.Q.value = 2.8;

    g.gain.setValueAtTime(0.0001, now + 0.04);
    g.gain.linearRampToValueAtTime(0.16, now + 0.075);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.38);

    osc.connect(filter).connect(g).connect(this.sfxGain);
    osc.start(now + 0.04);
    vibrato.start(now + 0.04);
    osc.stop(now + 0.42);
    vibrato.stop(now + 0.42);
  }

  public playTumbleThud(speed: number): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastTumbleTime < 0.09) return;
    this.lastTumbleTime = now;
    const vol = Math.min(0.24, Math.max(0.04, speed / 750));
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115 + Math.random() * 45, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.08);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playButtonClick(): void {
    if (!this.ctx || !this.sfxGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(260, now + 0.04);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g).connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public dispose(): void {
    this.stopMusic();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
