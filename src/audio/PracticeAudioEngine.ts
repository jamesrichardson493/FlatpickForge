import type { AutoRampConfig, Measure, MetronomeSound } from '../types/practice';
import { noteToMidi } from '../data/tabBuilder';
import { getPluckedGuitarBuffer } from './karplusStrong';
import { clampBpm, computePendulumAngle } from './metronomeMath';

export interface AudioVisualSnapshot {
  isRunning: boolean;
  continuousBeat: number;
  angleDeg: number;
  currentBeatInBar: number;
  currentBarIndex: number;
  currentSlotIndex: number; // 0..7 eighth-note slot
  isCountIn: boolean;
  countInBeat: number; // 1..4 during count-in
  bpm: number;
}

export interface EngineCallbacks {
  onBpmAutoRamp?: (newBpm: number) => void;
  onBarCompleted?: (completedBars: number) => void;
}

export class PracticeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private metronomeGain: GainNode | null = null;
  private guitarGain: GainNode | null = null;

  private isRunning = false;
  private schedulerId: number | null = null;

  // Timing anchor ensures 150° pendulum phase stays continuous across live BPM changes
  private anchorAudioTime = 0;
  private anchorBeat = 0;
  private currentBpm = 120;

  // Lookahead scheduler state (in eighth-note slots, 2 slots = 1 beat)
  private nextSlotToSchedule = 0;
  private nextSlotTime = 0;
  private readonly lookaheadMs = 25;
  private readonly scheduleAheadSec = 0.11;

  private countInEnabled = true;
  private countInBeatsTotal = 0; // 4 when active, 0 otherwise
  private beatsPerBar = 4;

  // Active musical exercise
  private measures: Measure[] = [];
  private barsPlayed = 0;
  private autoRamp: AutoRampConfig = { enabled: false, bpmStep: 2, everyBars: 4 };

  // Sound config
  private sound: MetronomeSound = 'woodblock';
  private showEighthTick = false;
  private enableGuitarRef = true;
  private metronomeVolume = 0.85;
  private guitarVolume = 0.55;

  private callbacks: EngineCallbacks = {};

  // Active guitar voices so we can stop cleanly on pause
  private activeVoices = new Set<AudioBufferSourceNode>();

  public setCallbacks(callbacks: EngineCallbacks): void {
    this.callbacks = callbacks;
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.9;
      this.masterGain.connect(this.ctx.destination);

      this.metronomeGain = this.ctx.createGain();
      this.metronomeGain.gain.value = this.metronomeVolume;
      this.metronomeGain.connect(this.masterGain);

      this.guitarGain = this.ctx.createGain();
      this.guitarGain.gain.value = this.guitarVolume;
      this.guitarGain.connect(this.masterGain);
    }
    return this.ctx;
  }

  public async resumeIfNeeded(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
  }

  public setBpm(nextBpm: number): void {
    const clamped = clampBpm(nextBpm);
    if (clamped === this.currentBpm) return;

    if (this.isRunning && this.ctx) {
      const now = this.ctx.currentTime;
      const oldSecPerBeat = 60 / this.currentBpm;
      const newSecPerBeat = 60 / clamped;

      // Preserve exact continuous beat position so the 150° pendulum NEVER jumps
      const exactBeat = this.anchorBeat + (now - this.anchorAudioTime) / oldSecPerBeat;
      this.anchorBeat = exactBeat;
      this.anchorAudioTime = now;

      // Adjust upcoming scheduled slot smoothly relative to now
      const nextSlotBeat = this.nextSlotToSchedule / 2 - this.countInBeatsTotal;
      this.nextSlotTime = now + Math.max(0, (nextSlotBeat - exactBeat) * newSecPerBeat);
    }

    this.currentBpm = clamped;
  }

  public getBpm(): number {
    return this.currentBpm;
  }

  public setSound(sound: MetronomeSound): void {
    this.sound = sound;
  }

  public setShowEighthTick(enabled: boolean): void {
    this.showEighthTick = enabled;
  }

  public setEnableGuitarRef(enabled: boolean): void {
    this.enableGuitarRef = enabled;
  }

  public setCountInEnabled(enabled: boolean): void {
    this.countInEnabled = enabled;
  }

  public setMeasures(measures: Measure[]): void {
    this.measures = measures;
  }

  public setAutoRamp(config: AutoRampConfig): void {
    this.autoRamp = config;
  }

  public setMetronomeVolume(vol: number): void {
    this.metronomeVolume = Math.max(0, Math.min(1, vol));
    if (this.metronomeGain && this.ctx) {
      this.metronomeGain.gain.setTargetAtTime(this.metronomeVolume, this.ctx.currentTime, 0.02);
    }
  }

  public setGuitarVolume(vol: number): void {
    this.guitarVolume = Math.max(0, Math.min(1, vol));
    if (this.guitarGain && this.ctx) {
      this.guitarGain.gain.setTargetAtTime(this.guitarVolume, this.ctx.currentTime, 0.02);
    }
  }

  public async start(options?: { skipCountIn?: boolean; bpm?: number; resetBarCount?: boolean }): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    if (typeof options?.bpm === 'number') {
      this.currentBpm = clampBpm(options.bpm);
    }

    if (options?.resetBarCount !== false) {
      this.barsPlayed = 0;
    }

    this.stopSchedulerOnly();
    this.stopActiveVoices();

    const useCountIn = !options?.skipCountIn && this.countInEnabled;
    this.countInBeatsTotal = useCountIn ? this.beatsPerBar : 0;

    const startOffset = 0.05;
    const startTime = ctx.currentTime + startOffset;

    this.anchorBeat = -this.countInBeatsTotal;
    this.anchorAudioTime = startTime;
    this.nextSlotToSchedule = 0;
    this.nextSlotTime = startTime;
    this.isRunning = true;

    this.scheduler();
    this.schedulerId = window.setInterval(() => this.scheduler(), this.lookaheadMs);
  }

  public stop(): void {
    this.isRunning = false;
    this.stopSchedulerOnly();
    this.stopActiveVoices();
  }

  public async restartExercise(skipCountIn = false): Promise<void> {
    await this.start({ skipCountIn, bpm: this.currentBpm, resetBarCount: true });
  }

  private stopSchedulerOnly(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
  }

  private stopActiveVoices(): void {
    for (const src of this.activeVoices) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
    }
    this.activeVoices.clear();
  }

  private scheduler(): void {
    if (!this.isRunning || !this.ctx) return;

    while (this.nextSlotTime < this.ctx.currentTime + this.scheduleAheadSec) {
      this.scheduleSlot(this.nextSlotToSchedule, this.nextSlotTime);

      const secPerEighth = 60 / this.currentBpm / 2;
      this.nextSlotTime += secPerEighth;
      this.nextSlotToSchedule += 1;
    }
  }

  private scheduleSlot(absSlotIndex: number, when: number): void {
    const absBeat = absSlotIndex / 2;
    const isQuarterBeat = absSlotIndex % 2 === 0;
    const countInSlots = this.countInBeatsTotal * 2;
    const isCountIn = absSlotIndex < countInSlots;

    if (isCountIn) {
      if (isQuarterBeat) {
        const beatNum = Math.floor(absBeat); // 0..3
        this.playCountInClick(when, beatNum === 0);
      }
      return;
    }

    const playSlot = absSlotIndex - countInSlots;
    const playBeat = playSlot / 2;
    const beatInBar = Math.floor(playBeat) % this.beatsPerBar;
    const slotInBar = playSlot % (this.beatsPerBar * 2);

    // Check bar wrap for Auto-Ramp & callbacks
    if (slotInBar === 0 && playSlot > 0) {
      this.barsPlayed += 1;
      this.callbacks.onBarCompleted?.(this.barsPlayed);

      if (
        this.autoRamp.enabled &&
        this.barsPlayed % this.autoRamp.everyBars === 0 &&
        this.currentBpm < 240
      ) {
        const nextBpm = clampBpm(this.currentBpm + this.autoRamp.bpmStep);
        if (nextBpm !== this.currentBpm && this.ctx) {
          // Anchor at exact scheduled bar boundary so pendulum remains locked
          this.anchorBeat = playBeat;
          this.anchorAudioTime = when;
          this.currentBpm = nextBpm;
          this.callbacks.onBpmAutoRamp?.(nextBpm);
        }
      }
    }

    // Play metronome click
    if (this.sound !== 'muted') {
      if (isQuarterBeat) {
        this.playMetronomeBeat(when, beatInBar);
      } else if (this.showEighthTick) {
        this.playEighthSubdivision(when);
      }
    }

    // Play Karplus-Strong reference guitar notes
    if (this.enableGuitarRef && this.measures.length > 0 && this.ctx && this.guitarGain) {
      const barIndex = Math.floor(playSlot / (this.beatsPerBar * 2)) % this.measures.length;
      const measure = this.measures[barIndex];
      const step = measure?.steps[slotInBar];

      if (step && !step.isHold && !step.isRest && step.notes.length > 0) {
        const isSlur = step.pick === 'H' || step.pick === 'P' || step.pick === 'S';
        const velocity = step.accent ? 1.15 : step.notes.length > 2 ? 0.52 : 0.86;
        const strumSpread = step.notes.length > 1 ? 0.008 : 0;

        step.notes.forEach((note, i) => {
          const midi = noteToMidi(note.string, note.fret);
          const buffer = getPluckedGuitarBuffer(this.ctx!, midi, isSlur);
          const src = this.ctx!.createBufferSource();
          src.buffer = buffer;

          const voiceGain = this.ctx!.createGain();
          voiceGain.gain.setValueAtTime(velocity, when + i * strumSpread);

          src.connect(voiceGain);
          voiceGain.connect(this.guitarGain!);

          this.activeVoices.add(src);
          src.onended = () => this.activeVoices.delete(src);
          src.start(when + i * strumSpread);
        });
      }
    }
  }

  private playCountInClick(when: number, isFirst: boolean): void {
    if (!this.ctx || !this.metronomeGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(isFirst ? 1280 : 960, when);
    osc.frequency.exponentialRampToValueAtTime(isFirst ? 640 : 480, when + 0.035);

    gain.gain.setValueAtTime(isFirst ? 0.65 : 0.42, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.045);

    osc.connect(gain);
    gain.connect(this.metronomeGain);
    osc.start(when);
    osc.stop(when + 0.05);
  }

  private playMetronomeBeat(when: number, beatInBar: number): void {
    if (!this.ctx || !this.metronomeGain) return;
    const isOne = beatInBar === 0;
    const isBackbeat = beatInBar === 1 || beatInBar === 3;

    if (this.sound === 'woodblock') {
      const osc = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      const baseFreq = isOne ? 1040 : isBackbeat ? 760 : 810;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, when);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.65, when + 0.035);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(baseFreq * 1.52, when);
      osc2.frequency.exponentialRampToValueAtTime(baseFreq * 1.1, when + 0.02);

      const amp = isOne ? 0.9 : 0.62;
      gain.gain.setValueAtTime(amp, when);
      gain.gain.exponentialRampToValueAtTime(0.001, when + 0.055);

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(this.metronomeGain);

      osc.start(when);
      osc2.start(when);
      osc.stop(when + 0.06);
      osc2.stop(when + 0.03);
      return;
    }

    if (this.sound === 'rimclick') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(isOne ? 1750 : 1220, when);
      osc.frequency.exponentialRampToValueAtTime(520, when + 0.015);

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(isOne ? 2000 : 1400, when);
      filter.Q.setValueAtTime(3.2, when);

      gain.gain.setValueAtTime(isOne ? 0.72 : 0.45, when);
      gain.gain.exponentialRampToValueAtTime(0.001, when + 0.028);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.metronomeGain);
      osc.start(when);
      osc.stop(when + 0.032);
      return;
    }

    if (this.sound === 'bluegrass-chop') {
      if (beatInBar === 0 || beatInBar === 2) {
        // Upright bass-like thump on 1 & 3
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(isOne ? 132 : 112, when);
        osc.frequency.exponentialRampToValueAtTime(62, when + 0.09);

        gain.gain.setValueAtTime(isOne ? 0.95 : 0.75, when);
        gain.gain.exponentialRampToValueAtTime(0.001, when + 0.13);

        osc.connect(gain);
        gain.connect(this.metronomeGain);
        osc.start(when);
        osc.stop(when + 0.14);
      } else {
        // Crisp mandolin-style backbeat chop on 2 & 4 using filtered noise burst
        const len = Math.floor(this.ctx.sampleRate * 0.045);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
        }
        const noise = this.ctx.createBufferSource();
        noise.buffer = buf;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(2150, when);
        filter.Q.setValueAtTime(1.8, when);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.95, when);
        gain.gain.exponentialRampToValueAtTime(0.001, when + 0.05);

        noise.connect(filter);
        filter.connect(gain);
        gain.connect(this.metronomeGain);
        noise.start(when);
      }
    }
  }

  private playEighthSubdivision(when: number): void {
    if (!this.ctx || !this.metronomeGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, when);
    osc.frequency.exponentialRampToValueAtTime(420, when + 0.018);

    gain.gain.setValueAtTime(0.24, when);
    gain.gain.exponentialRampToValueAtTime(0.001, when + 0.024);

    osc.connect(gain);
    gain.connect(this.metronomeGain);
    osc.start(when);
    osc.stop(when + 0.028);
  }

  public getVisualSnapshot(): AudioVisualSnapshot {
    if (!this.isRunning || !this.ctx) {
      return {
        isRunning: false,
        continuousBeat: 0,
        angleDeg: computePendulumAngle(0),
        currentBeatInBar: -1,
        currentBarIndex: -1,
        currentSlotIndex: -1,
        isCountIn: false,
        countInBeat: 0,
        bpm: this.currentBpm,
      };
    }

    const secPerBeat = 60 / this.currentBpm;
    const continuousBeat = this.anchorBeat + (this.ctx.currentTime - this.anchorAudioTime) / secPerBeat;
    const angleDeg = computePendulumAngle(continuousBeat);

    if (continuousBeat < 0) {
      const countInBeat = Math.min(
        this.beatsPerBar,
        Math.max(1, Math.floor(continuousBeat + this.countInBeatsTotal) + 1)
      );
      return {
        isRunning: true,
        continuousBeat,
        angleDeg,
        currentBeatInBar: -1,
        currentBarIndex: -1,
        currentSlotIndex: -1,
        isCountIn: true,
        countInBeat,
        bpm: this.currentBpm,
      };
    }

    const totalEighths = Math.floor(continuousBeat * 2);
    const currentSlotIndex = totalEighths % (this.beatsPerBar * 2);
    const currentBeatInBar = Math.floor(continuousBeat) % this.beatsPerBar;
    const numBars = Math.max(1, this.measures.length);
    const currentBarIndex = Math.floor(totalEighths / (this.beatsPerBar * 2)) % numBars;

    return {
      isRunning: true,
      continuousBeat,
      angleDeg,
      currentBeatInBar,
      currentBarIndex,
      currentSlotIndex,
      isCountIn: false,
      countInBeat: 0,
      bpm: this.currentBpm,
    };
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
