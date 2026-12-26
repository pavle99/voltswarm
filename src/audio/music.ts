/**
 * The looping track: 8 bars of section A, 8 of section B, scheduled ahead on the
 * AudioContext clock. Every other pass varies the arpeggio so long runs stay fresh. The Foundry
 * plays it darker, with its own B arpeggio and a struck-metal off-beat.
 */
import type { StageId } from "../sim/types.ts";
import { noise, tone } from "./synth.ts";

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

const ARP_FOUNDRY = [0, -1, 0, 3, -1, 2, -1, 1, 0, -1, 0, 4, -1, 3, 2, -1];

const BASS_A = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 0, 0];
const BASS_B = [1, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 1, 0];

const PART_A = { chords: SECTION_A, arp: ARP_A, bass: BASS_A };
const PART_B = { chords: SECTION_B, arp: ARP_B, bass: BASS_B };

/** What a stage changes: section B, the pad and arpeggio filters (below 1 is darker) and the anvil. */
const PLAIN = { partB: PART_B, shade: 1, anvil: false };
const FOUNDRY: typeof PLAIN = { partB: { ...PART_B, arp: ARP_FOUNDRY }, shade: 0.65, anvil: true };

// Sparse high line for the most intense moments: chord-tone index per half beat.
const LEAD = [3, -1, -1, 2, -1, 4, -1, -1, 1, -1, 2, -1, -1, -1, 0, -1];

/** Where one sixteenth falls in the track, and what it plays into. */
interface Beat {
  ctx: AudioContext;
  bus: AudioNode;
  buffer: AudioBuffer;
  t: number;
  level: number;
  style: typeof PLAIN;
  /** Sixteenth within the bar. */
  s: number;
  barInSection: number;
  /** Second pass of A+B. */
  alt: boolean;
  isB: boolean;
  part: typeof PART_A;
  harmony: Chord;
  /** The last beat of a section. */
  fill: boolean;
}

function beatAt(
  ctx: AudioContext,
  bus: AudioNode,
  buffer: AudioBuffer,
  step: number,
  t: number,
  level: number,
  style: typeof PLAIN,
): Beat {
  const s = step % BAR_STEPS;
  const bar = Math.floor(step / BAR_STEPS);
  const section = Math.floor(bar / SECTION_BARS);
  const isB = section % 2 === 1;
  const alt = Math.floor(section / 2) % 2 === 1;
  const barInSection = bar % SECTION_BARS;
  const part = isB ? style.partB : PART_A;
  const harmony = part.chords[barInSection >> 1];
  const fill = barInSection === SECTION_BARS - 1 && s >= 12;
  return { ctx, bus, buffer, t, level, style, s, barInSection, alt, isB, part, harmony, fill };
}

function pad({ ctx, bus, t, level, style, s, barInSection, harmony }: Beat): void {
  if (s === 0 && barInSection % 2 === 0) {
    for (let i = 0; i < harmony.pad.length; i++) {
      const f = harmony.pad[i];
      const length = STEP * BAR_STEPS * 2;
      tone(ctx, bus, "sawtooth", f, f, t, length, 0.022, 0.4, (600 + 1400 * level) * style.shade);
    }
  }
}

function bass({ ctx, bus, t, level, s, part, harmony }: Beat): void {
  if (part.bass[s]) {
    tone(ctx, bus, "sawtooth", harmony.bass, harmony.bass, t, STEP * 1.8, 0.14, 0.005, 320 + 500 * level);
  } else if (level > 0.6 && s % 4 === 2) {
    tone(ctx, bus, "square", harmony.bass * 2, harmony.bass * 2, t, STEP * 0.9, 0.045, 0.005, 900);
  }
}

function arpNote({ ctx, bus, t, level, style, alt, isB }: Beat, f: number): void {
  const wave = isB === alt ? "square" : "triangle";
  const peak = (wave === "square" ? 0.022 : 0.05) * (0.7 + 0.5 * level);
  tone(ctx, bus, wave, f, f, t, STEP * 1.5, peak, 0.004, (1800 + 3000 * level) * style.shade);
}

/** Eighths when calm, sixteenths once things heat up. */
const onArp = ({ level, s }: Beat): boolean => level >= 0.35 || s % 2 === 0;

function arp(beat: Beat): void {
  const { s, alt, part, harmony } = beat;
  if (onArp(beat)) {
    const index = part.arp[alt ? (s + 6) % BAR_STEPS : s];
    if (index >= 0) arpNote(beat, harmony.arp[index]);
  }
}

/** Half time when calm, four on the floor later. */
function kick({ ctx, bus, t, level, s }: Beat): void {
  if (s % 8 === 0 || (level >= 0.25 && s % 4 === 0)) {
    tone(ctx, bus, "sine", 140, 45, t, 0.16, 0.3, 0.002);
  }
}

const onSnare = ({ level, s, fill }: Beat): boolean => s % 8 === 4 || (fill && level >= 0.4);

function snare(beat: Beat): void {
  const { ctx, bus, buffer, t, level } = beat;
  if (level >= 0.2 && onSnare(beat)) {
    noise(ctx, bus, buffer, "bandpass", 1900, 1200, t, 0.12, 0.12, 0.8);
  }
}

const onHat = ({ level, s }: Beat): boolean => level >= 0.4 && (s % 2 === 0 || level >= 0.65);

function hat(beat: Beat): void {
  if (!onHat(beat)) return;
  const { ctx, bus, buffer, t, s } = beat;
  const [duration, peak] = s % 4 === 2 ? [0.09, 0.06] : [0.03, 0.035];
  noise(ctx, bus, buffer, "highpass", 7500, 7500, t, duration, peak, 0.7);
}

const leadIndex = ({ s, barInSection, alt }: Beat): number =>
  LEAD[((barInSection % 2) * 8 + s / 2 + (alt ? 5 : 0)) % LEAD.length];

function lead(beat: Beat): void {
  const { ctx, bus, t, level, s, harmony } = beat;
  if (level >= 0.75 && s % 2 === 0) {
    const index = leadIndex(beat);
    if (index >= 0) {
      const f = harmony.arp[index];
      tone(ctx, bus, "sawtooth", f, f, t, STEP * 3.5, 0.028, 0.02, 2600);
    }
  }
}

/** The Foundry's anvil, on the last off-beat of each half bar. */
function anvil({ ctx, bus, t, level, style, s }: Beat): void {
  if (!style.anvil || level < 0.2 || s % 8 !== 6) return;
  tone(ctx, bus, "triangle", 587, 587, t, 0.14, 0.04, 0.002);
  tone(ctx, bus, "sine", 1620, 1620, t, 0.09, 0.025, 0.002);
}

export class Music {
  private readonly ctx: AudioContext;
  private readonly out: AudioNode;
  private readonly buffer: AudioBuffer;
  private bus: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private nextTime = 0;
  private style = PLAIN;
  intensity = 0;

  constructor(ctx: AudioContext, out: AudioNode, buffer: AudioBuffer) {
    this.ctx = ctx;
    this.out = out;
    this.buffer = buffer;
  }

  start(stage: StageId): void {
    this.stop();
    this.style = stage === "foundry" ? FOUNDRY : PLAIN;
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
    if (!this.bus) return;
    const beat = beatAt(this.ctx, this.bus, this.buffer, step, t, this.intensity, this.style);
    pad(beat);
    bass(beat);
    arp(beat);
    kick(beat);
    snare(beat);
    hat(beat);
    lead(beat);
    anvil(beat);
  }
}
