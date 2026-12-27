/** The Reaver's voice: whirring saws and scraped metal, higher and thinner than a boss's. */
import { SFX } from "./sfx-rules.ts";
import { noise, tone, type Voice } from "./synth.ts";

type Sound = (voice: Voice) => void;

type ReaverSfx = (typeof SFX)[
  | "reaverWarn"
  | "reaverEnter"
  | "reaverWindup"
  | "reaverSaws"
  | "reaverWire"
  | "reaverLeap"
  | "reaverSlam"
  | "reaverDown"
  | "reaverGone"];

export const REAVER_SOUNDS: Record<ReaverSfx, Sound> = {
  // two rising horn calls over a scrape
  [SFX.reaverWarn]: ({ ctx, out, buf, t }) => {
    for (let i = 0; i < 2; i++) {
      const at = t + i * 0.42;
      tone(ctx, out, "sawtooth", 233, 311, at, 0.34, 0.16, 0.03, 1500);
      tone(ctx, out, "square", 116.5, 155.5, at, 0.34, 0.09, 0.03, 700);
    }
    noise(ctx, out, buf, "bandpass", 500, 2600, t, 0.9, 0.06, 6);
  },
  // a blade spinning up, then the thud of landing
  [SFX.reaverEnter]: ({ ctx, out, buf, t }) => {
    tone(ctx, out, "sawtooth", 80, 640, t, 0.55, 0.14, 0.2, 2400);
    tone(ctx, out, "sawtooth", 86, 690, t, 0.55, 0.12, 0.2, 2400);
    noise(ctx, out, buf, "lowpass", 2400, 90, t + 0.5, 0.6, 0.3);
    tone(ctx, out, "sine", 130, 34, t + 0.5, 0.7, 0.45, 0.002);
  },
  // a ratchet drawing back
  [SFX.reaverWindup]: ({ ctx, out, t }) => {
    for (let i = 0; i < 6; i++) {
      const f = 330 + i * 75;
      tone(ctx, out, "square", f, f * 0.8, t + i * 0.085, 0.07, 0.1, 0.002, 2200);
    }
  },
  [SFX.reaverSaws]: ({ ctx, out, buf, t, jitter }) => {
    noise(ctx, out, buf, "bandpass", 3800 * jitter, 900, t, 0.9, 0.14, 4);
    tone(ctx, out, "sawtooth", 520 * jitter, 260, t, 0.8, 0.07, 0.04, 2600);
    tone(ctx, out, "sawtooth", 548 * jitter, 274, t, 0.8, 0.06, 0.04, 2600);
  },
  // wire pulled tight
  [SFX.reaverWire]: ({ ctx, out, t }) => {
    tone(ctx, out, "sine", 440, 1320, t, 1.1, 0.09, 0.25);
    tone(ctx, out, "sine", 447, 1341, t, 1.1, 0.08, 0.25);
    tone(ctx, out, "triangle", 220, 660, t, 1, 0.05, 0.2);
  },
  [SFX.reaverLeap]: ({ ctx, out, buf, t }) => {
    noise(ctx, out, buf, "bandpass", 400, 2400, t, 0.34, 0.16, 2);
    tone(ctx, out, "triangle", 140, 420, t, 0.3, 0.09, 0.02);
  },
  [SFX.reaverSlam]: ({ ctx, out, buf, t }) => {
    noise(ctx, out, buf, "lowpass", 3200, 80, t, 0.55, 0.32);
    tone(ctx, out, "sine", 150, 36, t, 0.55, 0.5, 0.002);
    tone(ctx, out, "square", 210, 70, t, 0.18, 0.12, 0.002, 900);
  },
  // the blade winds down and breaks
  [SFX.reaverDown]: ({ ctx, out, buf, t }) => {
    tone(ctx, out, "sawtooth", 700, 45, t, 1.1, 0.18, 0.004, 2200);
    noise(ctx, out, buf, "highpass", 3000, 700, t, 0.2, 0.26, 0.8);
    noise(ctx, out, buf, "lowpass", 2600, 70, t + 0.08, 0.9, 0.3);
    for (let i = 0; i < 3; i++) {
      const f = 523.25 * (1 + i * 0.25);
      tone(ctx, out, "sine", f, f, t + 0.45 + i * 0.09, 0.6, 0.09, 0.006);
    }
  },
  [SFX.reaverGone]: ({ ctx, out, t }) => {
    tone(ctx, out, "sawtooth", 480, 70, t, 0.8, 0.09, 0.05, 1200);
    tone(ctx, out, "sine", 240, 35, t, 0.8, 0.12, 0.05);
  },
};
