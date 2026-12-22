/** Sound effects and their limits. */
import { type SoundRule } from './limiter.ts';
import { noise, tone } from './synth.ts';

export const SFX = {
  fireArc: 0,
  fireOrbit: 1,
  firePulse: 2,
  hit: 3,
  kill: 4,
  pickup: 5,
  hurt: 6,
  choose: 7,
  levelup: 8,
  bossSpawn: 9,
  bossWindup: 10,
  bossAttack: 11,
  death: 12,
  win: 13,
} as const;

export type SfxId = (typeof SFX)[keyof typeof SFX];

// Indexed by SfxId.
export const SFX_RULES: readonly SoundRule[] = [
  { interval: 0.09, duration: 0.14, priority: 0 }, // fireArc
  { interval: 0.18, duration: 0.2, priority: 0 }, // fireOrbit
  { interval: 0.15, duration: 0.32, priority: 0 }, // firePulse
  { interval: 0.05, duration: 0.06, priority: 0 }, // hit
  { interval: 0.045, duration: 0.18, priority: 0 }, // kill
  { interval: 0.04, duration: 0.12, priority: 0 }, // pickup
  { interval: 0.18, duration: 0.28, priority: 1 }, // hurt
  { interval: 0.1, duration: 0.3, priority: 1 }, // choose
  { interval: 0.3, duration: 0.7, priority: 2 }, // levelup
  { interval: 1, duration: 1.6, priority: 2 }, // bossSpawn
  { interval: 0.3, duration: 0.7, priority: 2 }, // bossWindup
  { interval: 0.2, duration: 0.6, priority: 2 }, // bossAttack
  { interval: 1, duration: 1.6, priority: 2 }, // death
  { interval: 1, duration: 1.8, priority: 2 }, // win
];

const LEVELUP_NOTES = [523.25, 659.25, 783.99, 1174.66];
const WIN_NOTES = [440, 554.37, 659.25, 830.61, 880, 1318.51];
// Major pentatonic steps, so a pickup streak climbs without sounding sour.
const PICKUP_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export const PICKUP_STEPS = PICKUP_SEMITONES.length - 1;

/** `step` is the pickup streak; `heavy` marks a big enemy's death. */
export function playSfx(
  ctx: AudioContext,
  out: AudioNode,
  buf: AudioBuffer,
  id: SfxId,
  step: number,
  heavy: boolean,
): void {
  const t = ctx.currentTime;
  const jitter = 0.94 + Math.random() * 0.12;
  switch (id) {
    case SFX.fireArc:
      noise(ctx, out, buf, 'bandpass', 5200 * jitter, 1400, t, 0.12, 0.13, 4);
      tone(ctx, out, 'sawtooth', 1500 * jitter, 320, t, 0.09, 0.04);
      break;
    case SFX.fireOrbit:
      noise(ctx, out, buf, 'bandpass', 500 * jitter, 2400, t, 0.2, 0.09, 3);
      break;
    case SFX.firePulse:
      tone(ctx, out, 'sine', 130 * jitter, 420, t, 0.3, 0.13, 0.02);
      noise(ctx, out, buf, 'lowpass', 300, 1800, t, 0.25, 0.05);
      break;
    case SFX.hit:
      noise(ctx, out, buf, 'bandpass', 2200 * jitter, 900, t, 0.045, 0.09, 1.5);
      break;
    case SFX.kill: {
      const f = (heavy ? 160 : 420) * jitter;
      tone(ctx, out, 'square', f, f * 0.25, t, heavy ? 0.18 : 0.1, 0.06, 0.002, 2200);
      noise(ctx, out, buf, 'lowpass', heavy ? 1600 : 3800, 300, t, heavy ? 0.18 : 0.09, 0.1);
      break;
    }
    case SFX.pickup: {
      const f = 660 * 2 ** (PICKUP_SEMITONES[step]! / 12);
      tone(ctx, out, 'sine', f, f, t, 0.1, 0.09);
      tone(ctx, out, 'triangle', f * 2, f * 2, t + 0.02, 0.09, 0.03);
      break;
    }
    case SFX.hurt:
      tone(ctx, out, 'sawtooth', 240, 60, t, 0.28, 0.26, 0.002, 1100);
      noise(ctx, out, buf, 'lowpass', 2400, 200, t, 0.2, 0.22);
      break;
    case SFX.choose:
      tone(ctx, out, 'triangle', 587.33, 587.33, t, 0.12, 0.14);
      tone(ctx, out, 'triangle', 880, 880, t + 0.08, 0.22, 0.14);
      break;
    case SFX.levelup:
      for (let i = 0; i < LEVELUP_NOTES.length; i++) {
        const f = LEVELUP_NOTES[i]!;
        tone(ctx, out, 'square', f, f, t + i * 0.08, 0.4, 0.07, 0.005, 3500);
        tone(ctx, out, 'sine', f * 2, f * 2, t + i * 0.08, 0.45, 0.04);
      }
      break;
    case SFX.bossSpawn:
      tone(ctx, out, 'sawtooth', 55, 41, t, 1.6, 0.25, 0.3, 500);
      tone(ctx, out, 'sawtooth', 58.3, 43.5, t, 1.6, 0.2, 0.3, 500);
      noise(ctx, out, buf, 'lowpass', 100, 900, t, 1.4, 0.14);
      break;
    case SFX.bossWindup:
      tone(ctx, out, 'sawtooth', 110, 620, t, 0.7, 0.13, 0.4, 2000);
      tone(ctx, out, 'square', 113, 640, t, 0.7, 0.05, 0.4, 2000);
      break;
    case SFX.bossAttack:
      tone(ctx, out, 'sine', 180, 32, t, 0.55, 0.4, 0.002);
      noise(ctx, out, buf, 'lowpass', 3000, 120, t, 0.5, 0.25);
      break;
    case SFX.death:
      tone(ctx, out, 'sawtooth', 440, 40, t, 1.5, 0.2, 0.01, 1500);
      tone(ctx, out, 'square', 330, 30, t + 0.12, 1.4, 0.1, 0.01, 900);
      noise(ctx, out, buf, 'lowpass', 4000, 80, t, 1.2, 0.2);
      break;
    case SFX.win:
      for (let i = 0; i < WIN_NOTES.length; i++) {
        const f = WIN_NOTES[i]!;
        const length = i === WIN_NOTES.length - 1 ? 1 : 0.4;
        tone(ctx, out, 'square', f, f, t + i * 0.13, length, 0.08, 0.008, 3000);
        tone(ctx, out, 'triangle', f / 2, f / 2, t + i * 0.13, length, 0.09, 0.008);
      }
      break;
  }
}
