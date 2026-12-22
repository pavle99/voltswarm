/**
 * The looping track: 8 bars of section A, 8 of section B, scheduled ahead on the
 * AudioContext clock. Every other pass varies the arpeggio so long runs stay fresh.
 */
import { noise, tone } from './synth.ts';

const BPM = 112;
const STEP = 60 / BPM / 4; // one sixteenth
const BAR_STEPS = 16;
const SECTION_BARS = 8;
const LOOKAHEAD = 0.25;
const TICK_MS = 40;

const hz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

interface Chord {
  bass: number;
  pad: readonly number[];
  arp: readonly number[];
}

const chord = (root: number, third: number, fifth: number, top: number): Chord => ({
  bass: hz(root - 12),
  pad: [hz(root + 12), hz(third + 12), hz(fifth + 12), hz(top + 12)],
  arp: [hz(root + 24), hz(third + 24), hz(fifth + 24), hz(top + 24), hz(root + 36)],
});

// Two bars per chord.
const SECTION_A = [
  chord(42, 45, 49, 52), // F#m7
  chord(38, 42, 45, 49), // Dmaj7
  chord(35, 38, 42, 45), // Bm7
  chord(40, 45, 47, 50), // E7sus4
];
const SECTION_B = [
  chord(45, 49, 52, 56), // Amaj7
  chord(37, 40, 44, 47), // C#m7
  chord(38, 42, 45, 52), // Dadd9
  chord(40, 44, 47, 50), // E7
];

// Arpeggio patterns index into Chord.arp; -1 rests.
const ARP_A = [0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 1, 3, 4, 3, 2, 1];
const ARP_B = [4, -1, 2, 3, -1, 1, 2, -1, 3, -1, 0, 2, -1, 4, 3, -1];

const BASS_A = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0];
const BASS_B = [1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0];

// Sparse high line for the most intense moments: chord-tone index per half beat.
const LEAD = [3, -1, -1, 2, -1, 4, -1, -1, 1, -1, 2, -1, -1, -1, 0, -1];

export class Music {
  private readonly ctx: AudioContext;
  private readonly out: AudioNode;
  private readonly buffer: AudioBuffer;
  private bus: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private nextTime = 0;
  intensity = 0;

  constructor(ctx: AudioContext, out: AudioNode, buffer: AudioBuffer) {
    this.ctx = ctx;
    this.out = out;
    this.buffer = buffer;
  }

  start(): void {
    this.stop();
    this.bus = this.ctx.createGain();
    this.bus.gain.value = 0.55;
    this.bus.connect(this.out);
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.05;
    this.timer = setInterval(this.tick, TICK_MS);
    this.tick();
  }

  /** Fades out; notes already scheduled die with the old bus. */
  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    const bus = this.bus;
    if (!bus) return;
    this.bus = null;
    bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    setTimeout(() => bus.disconnect(), 400);
  }

  private readonly tick = (): void => {
    const now = this.ctx.currentTime;
    // After a stalled timer, carry on from now instead of bursting the backlog.
    if (this.nextTime < now) this.nextTime = now + 0.05;
    while (this.nextTime < now + LOOKAHEAD) {
      this.scheduleStep(this.step++, this.nextTime);
      this.nextTime += STEP;
    }
  };

  private scheduleStep(step: number, t: number): void {
    const bus = this.bus;
    if (!bus) return;
    const ctx = this.ctx;
    const level = this.intensity;
    const s = step % BAR_STEPS;
    const bar = Math.floor(step / BAR_STEPS);
    const section = Math.floor(bar / SECTION_BARS);
    const isB = section % 2 === 1;
    const alt = Math.floor(section / 2) % 2 === 1; // second pass of A+B
    const barInSection = bar % SECTION_BARS;
    const c = (isB ? SECTION_B : SECTION_A)[barInSection >> 1]!;
    const fill = barInSection === SECTION_BARS - 1 && s >= 12;

    if (s === 0 && barInSection % 2 === 0) {
      for (let i = 0; i < c.pad.length; i++) {
        const f = c.pad[i]!;
        const length = STEP * BAR_STEPS * 2;
        tone(ctx, bus, 'sawtooth', f, f, t, length, 0.022, 0.4, 600 + 1400 * level);
      }
    }

    const bassPattern = isB ? BASS_B : BASS_A;
    if (bassPattern[s]) {
      tone(ctx, bus, 'sawtooth', c.bass, c.bass, t, STEP * 1.8, 0.14, 0.005, 320 + 500 * level);
    } else if (level > 0.6 && s % 4 === 2) {
      tone(ctx, bus, 'square', c.bass * 2, c.bass * 2, t, STEP * 0.9, 0.045, 0.005, 900);
    }

    // Arpeggio: eighths when calm, sixteenths once things heat up.
    if (level >= 0.35 || s % 2 === 0) {
      const pattern = isB ? ARP_B : ARP_A;
      const index = pattern[alt ? (s + 6) % BAR_STEPS : s]!;
      if (index >= 0) {
        const f = c.arp[index]!;
        const wave = isB === alt ? 'square' : 'triangle';
        const peak = (wave === 'square' ? 0.022 : 0.05) * (0.7 + 0.5 * level);
        tone(ctx, bus, wave, f, f, t, STEP * 1.5, peak, 0.004, 1800 + 3000 * level);
      }
    }

    // Kick: half time when calm, four on the floor later.
    if (s === 0 || s === 8 || (level >= 0.25 && s % 4 === 0)) {
      tone(ctx, bus, 'sine', 140, 45, t, 0.16, 0.3, 0.002);
    }
    if (level >= 0.2 && (s === 4 || s === 12 || (fill && level >= 0.4))) {
      noise(ctx, bus, this.buffer, 'bandpass', 1900, 1200, t, 0.12, 0.12, 0.8);
    }
    if (level >= 0.4 && (s % 2 === 0 || level >= 0.65)) {
      const open = s % 4 === 2;
      noise(ctx, bus, this.buffer, 'highpass', 7500, 7500, t, open ? 0.09 : 0.03, open ? 0.06 : 0.035, 0.7);
    }

    if (level >= 0.75 && s % 2 === 0) {
      const index = LEAD[((barInSection % 2) * 8 + s / 2 + (alt ? 5 : 0)) % LEAD.length]!;
      if (index >= 0) {
        const f = c.arp[index]!;
        tone(ctx, bus, 'sawtooth', f, f, t, STEP * 3.5, 0.028, 0.02, 2600);
      }
    }
  }
}
