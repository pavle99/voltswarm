/** Sound effects and their limits. */
import { streakNote } from "./limiter.ts";
import { REAVER_SOUNDS } from "./reaver-sfx.ts";
import { SFX, type SfxId } from "./sfx-rules.ts";
import { noise, tone, type Voice } from "./synth.ts";

const LEVELUP_NOTES = [523.25, 659.25, 783.99, 1174.66];
const WIN_NOTES = [440, 554.37, 659.25, 830.61, 880, 1318.51];
// Major pentatonic steps, so a pickup streak climbs without sounding sour.
const PICKUP_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const HEAL_NOTES = [392, 493.88, 587.33, 783.99];
const SURGE_NOTES = [220, 329.63, 440, 659.25, 880];
const STASIS_NOTES = [4186, 3135.96, 2637.02, 2093];
// Climbs through a diminished chord and stops short of home, which the payoff's major chord then reaches.
const OFFER_NOTES = [146.83, 174.61, 207.65, 246.94];
const MYTHIC_CHORD = [146.83, 220, 293.66, 369.99];
const MYTHIC_BELLS = [587.33, 739.99, 880, 1174.66, 1479.98];

// A big enemy's death is lower and longer.
const HEAVY_KILL = { pitch: 160, thump: 0.18, cutoff: 1600, crunch: 0.18 };
const LIGHT_KILL = { pitch: 420, thump: 0.1, cutoff: 3800, crunch: 0.09 };

/** The Foundry's struck metal: partials out of tune with each other, the higher ones dying first. */
function clang({ ctx, out }: Voice, f: number, t: number, duration: number, peak: number): void {
  tone(ctx, out, "triangle", f, f, t, duration, peak, 0.002);
  tone(ctx, out, "sine", f * 2.76, f * 2.76, t, duration * 0.7, peak * 0.6, 0.002);
  tone(ctx, out, "sine", f * 5.4, f * 5.4, t, duration * 0.4, peak * 0.3, 0.002);
}

const SOUNDS: Record<SfxId, (voice: Voice) => void> = {
  ...REAVER_SOUNDS,
  [SFX.fireArc]: ({ ctx, out, buf, t, jitter }) => {
    noise(ctx, out, buf, "bandpass", 5200 * jitter, 1400, t, 0.12, 0.13, 4);
    tone(ctx, out, "sawtooth", 1500 * jitter, 320, t, 0.09, 0.04);
  },
  [SFX.fireOrbit]: ({ ctx, out, buf, t, jitter }) => {
    noise(ctx, out, buf, "bandpass", 500 * jitter, 2400, t, 0.2, 0.09, 3);
  },
  [SFX.firePulse]: ({ ctx, out, buf, t, jitter }) => {
    tone(ctx, out, "sine", 130 * jitter, 420, t, 0.3, 0.13, 0.02);
    noise(ctx, out, buf, "lowpass", 300, 1800, t, 0.25, 0.05);
  },
  // a bright, falling zap
  [SFX.fireLance]: ({ ctx, out, buf, t, jitter }) => {
    tone(ctx, out, "sawtooth", 1900 * jitter, 220, t, 0.24, 0.07, 0.002, 4200);
    noise(ctx, out, buf, "highpass", 3000, 900, t, 0.16, 0.07);
  },
  // a rush of air with a rising zip over a low kick
  [SFX.dash]: ({ ctx, out, buf, t, jitter }) => {
    noise(ctx, out, buf, "bandpass", 800 * jitter, 4200, t, 0.22, 0.42, 1.2);
    tone(ctx, out, "triangle", 320 * jitter, 980, t, 0.16, 0.2);
    tone(ctx, out, "sine", 150 * jitter, 55, t, 0.14, 0.22, 0.002);
  },
  // falls away and pops back an octave up
  [SFX.blink]: ({ ctx, out, t, jitter }) => {
    tone(ctx, out, "sine", 1400 * jitter, 180, t, 0.12, 0.28);
    tone(ctx, out, "sine", 360 * jitter, 2800, t + 0.07, 0.14, 0.22);
    tone(ctx, out, "square", 2800 * jitter, 2800, t + 0.19, 0.1, 0.025, 0.002, 6000);
  },
  // thruster shove that climbs
  [SFX.leap]: ({ ctx, out, buf, t, jitter }) => {
    tone(ctx, out, "sawtooth", 90 * jitter, 360, t, 0.45, 0.24, 0.05, 1100);
    noise(ctx, out, buf, "lowpass", 300, 2600, t, 0.4, 0.24);
  },
  // heavy thud and grit
  [SFX.land]: ({ ctx, out, buf, t, jitter }) => {
    tone(ctx, out, "sine", 140 * jitter, 30, t, 0.55, 0.5, 0.002);
    tone(ctx, out, "square", 70, 35, t, 0.25, 0.14, 0.002, 400);
    noise(ctx, out, buf, "lowpass", 2600, 90, t, 0.4, 0.28);
  },
  // a sharper crack with a high ping
  [SFX.crit]: ({ ctx, out, buf, t, jitter }) => {
    noise(ctx, out, buf, "highpass", 3600 * jitter, 1500, t, 0.06, 0.12, 1.2);
    tone(ctx, out, "square", 1500 * jitter, 700, t, 0.09, 0.05, 0.002, 5000);
  },
  // a short wet chirp
  [SFX.spit]: ({ ctx, out, buf, t, jitter }) => {
    tone(ctx, out, "square", 760 * jitter, 240, t, 0.14, 0.05, 0.002, 2400);
    noise(ctx, out, buf, "bandpass", 1200, 500, t, 0.1, 0.05, 3);
  },
  // two rising alarm blasts
  [SFX.swarm]: ({ ctx, out, t }) => {
    for (let i = 0; i < 2; i++) {
      tone(ctx, out, "sawtooth", 330, 494, t + i * 0.45, 0.38, 0.16, 0.02, 2200);
      tone(ctx, out, "square", 333, 499, t + i * 0.45, 0.38, 0.07, 0.02, 2200);
    }
  },
  // a thin zip that drops out and back
  [SFX.warp]: ({ ctx, out, t, jitter }) => {
    tone(ctx, out, "sine", 2200 * jitter, 300, t, 0.08, 0.06);
    tone(ctx, out, "triangle", 500 * jitter, 1800, t + 0.06, 0.1, 0.05);
  },
  // a climbing whine
  [SFX.fuse]: ({ ctx, out, t, jitter }) => {
    tone(ctx, out, "square", 420 * jitter, 1500, t, 0.55, 0.045, 0.1, 3000);
  },
  [SFX.burst]: ({ ctx, out, buf, t, jitter }) => {
    tone(ctx, out, "sine", 210 * jitter, 45, t, 0.3, 0.28, 0.002);
    noise(ctx, out, buf, "lowpass", 3200, 200, t, 0.28, 0.2);
  },
  // a low suck that swells
  [SFX.pull]: ({ ctx, out, buf, t, jitter }) => {
    tone(ctx, out, "sawtooth", 320 * jitter, 60, t, 1.1, 0.09, 0.5, 700);
    noise(ctx, out, buf, "bandpass", 2400, 200, t, 1, 0.06, 4);
  },
  // a tearing slash
  [SFX.cleave]: ({ ctx, out, buf, t }) => {
    noise(ctx, out, buf, "highpass", 5000, 700, t, 0.35, 0.28, 0.8);
    tone(ctx, out, "sawtooth", 700, 55, t, 0.5, 0.2, 0.002, 2500);
  },
  // an inward thump
  [SFX.collapse]: ({ ctx, out, buf, t, jitter }) => {
    tone(ctx, out, "sine", 95 * jitter, 28, t, 0.45, 0.42, 0.002);
    noise(ctx, out, buf, "lowpass", 1400, 80, t, 0.35, 0.18);
  },
  // three low, soft klaxon pulses
  [SFX.bossWarning]: ({ ctx, out, t }) => {
    for (let i = 0; i < 3; i++) tone(ctx, out, "square", 233, 220, t + i * 0.42, 0.3, 0.06, 0.03, 900);
  },
  // a sub hit under a dark rising fifth
  [SFX.bossEnter]: ({ ctx, out, t }) => {
    tone(ctx, out, "sine", 90, 30, t, 0.9, 0.3, 0.004);
    tone(ctx, out, "sawtooth", 110, 110, t + 0.15, 1.3, 0.07, 0.2, 900);
    tone(ctx, out, "sawtooth", 164.81, 164.81, t + 0.4, 1.1, 0.06, 0.2, 1200);
  },
  // a snarl that climbs
  [SFX.bossPhase]: ({ ctx, out, buf, t }) => {
    tone(ctx, out, "sawtooth", 70, 280, t, 0.8, 0.12, 0.1, 1100);
    noise(ctx, out, buf, "bandpass", 400, 2400, t, 0.7, 0.08, 3);
  },
  // two distant bells
  [SFX.site]: ({ ctx, out, t }) => {
    tone(ctx, out, "sine", 587.33, 587.33, t, 0.7, 0.12, 0.008);
    tone(ctx, out, "sine", 880, 880, t + 0.2, 0.7, 0.1, 0.008);
    tone(ctx, out, "triangle", 293.66, 293.66, t, 0.8, 0.05, 0.02);
  },
  // a hum that winds up
  [SFX.siteStart]: ({ ctx, out, t }) => {
    tone(ctx, out, "sawtooth", 146.83, 293.66, t, 0.65, 0.07, 0.2, 900);
    tone(ctx, out, "sine", 440, 587.33, t, 0.65, 0.07, 0.2);
  },
  // a struck minor chord
  [SFX.siteDone]: ({ ctx, out, buf, t }) => {
    for (const f of [220, 261.63, 329.63, 440]) tone(ctx, out, "triangle", f, f, t, 0.85, 0.09, 0.004);
    noise(ctx, out, buf, "lowpass", 2000, 150, t, 0.3, 0.12);
  },
  // a faint crackle
  [SFX.sizzle]: ({ ctx, out, buf, t, jitter }) => {
    noise(ctx, out, buf, "bandpass", 3400 * jitter, 5200, t, 0.2, 0.045, 5);
  },
  // a short jet with a low push under it
  [SFX.scorch]: ({ ctx, out, buf, t, jitter }) => {
    noise(ctx, out, buf, "bandpass", 1800 * jitter, 500, t, 0.22, 0.1, 1.5);
    tone(ctx, out, "sine", 150 * jitter, 60, t, 0.18, 0.08, 0.004);
  },
  // a small latch clicking shut
  [SFX.mineDrop]: ({ ctx, out, buf, t, jitter }) => {
    tone(ctx, out, "square", 880 * jitter, 520, t, 0.05, 0.025, 0.002, 3000);
    noise(ctx, out, buf, "highpass", 4200, 2600, t, 0.04, 0.03);
  },
  // a dull, muffled pop
  [SFX.mineBlast]: ({ ctx, out, buf, t, jitter }) => {
    tone(ctx, out, "sine", 170 * jitter, 48, t, 0.22, 0.16, 0.002);
    noise(ctx, out, buf, "lowpass", 2000 * jitter, 180, t, 0.18, 0.1);
  },
  // a tiny motor spinning up
  [SFX.droneLaunch]: ({ ctx, out, t, jitter }) => {
    tone(ctx, out, "triangle", 420 * jitter, 1150, t, 0.15, 0.04, 0.01);
    tone(ctx, out, "sawtooth", 210 * jitter, 580, t, 0.13, 0.014, 0.01, 2200);
  },
  // a quick, dry snap
  [SFX.droneBite]: ({ ctx, out, buf, t, jitter }) => {
    noise(ctx, out, buf, "bandpass", 3000 * jitter, 1300, t, 0.07, 0.08, 2.5);
    tone(ctx, out, "square", 620 * jitter, 260, t, 0.08, 0.03, 0.002, 2600);
  },
  // a cable running out
  [SFX.harpoonThrow]: ({ ctx, out, buf, t, jitter }) => {
    noise(ctx, out, buf, "bandpass", 1500 * jitter, 3600, t, 0.18, 0.09, 3);
    tone(ctx, out, "triangle", 300 * jitter, 140, t, 0.1, 0.07, 0.002);
  },
  // metal striking metal
  [SFX.harpoonBite]: ({ ctx, out, buf, t, jitter }) => {
    tone(ctx, out, "triangle", 740 * jitter, 690, t, 0.22, 0.06, 0.002);
    tone(ctx, out, "sine", 120 * jitter, 50, t, 0.18, 0.13, 0.002);
    noise(ctx, out, buf, "bandpass", 2600, 900, t, 0.08, 0.08, 1.5);
  },
  // a tiny glass tick
  [SFX.volley]: ({ ctx, out, t, jitter }) => {
    tone(ctx, out, "triangle", 2300 * jitter, 1500, t, 0.05, 0.022, 0.002);
  },
  // a deep hum that locks into place
  [SFX.siegeFull]: ({ ctx, out, buf, t }) => {
    tone(ctx, out, "sine", 110, 36, t, 0.7, 0.36, 0.003);
    tone(ctx, out, "sawtooth", 73.42, 73.42, t, 1.05, 0.1, 0.03, 600);
    tone(ctx, out, "triangle", 220, 220, t + 0.06, 0.9, 0.08, 0.01);
    tone(ctx, out, "triangle", 329.63, 329.63, t + 0.06, 0.9, 0.05, 0.01);
    noise(ctx, out, buf, "lowpass", 1800, 120, t, 0.3, 0.12);
  },
  // a short electric snap
  [SFX.zap]: ({ ctx, out, buf, t, jitter }) => {
    noise(ctx, out, buf, "bandpass", 3800 * jitter, 1400, t, 0.06, 0.09, 2);
    tone(ctx, out, "square", 640 * jitter, 190, t, 0.09, 0.03, 0.002, 2400);
  },
  // two soft rising notes
  [SFX.veilUp]: ({ ctx, out, t }) => {
    tone(ctx, out, "sine", 660, 660, t, 0.22, 0.07, 0.02);
    tone(ctx, out, "sine", 990, 990, t + 0.1, 0.36, 0.07, 0.02);
  },
  // a glassy shell giving way
  [SFX.veilBreak]: ({ ctx, out, buf, t }) => {
    noise(ctx, out, buf, "highpass", 5200, 1600, t, 0.16, 0.14);
    tone(ctx, out, "sine", 1320, 330, t, 0.4, 0.1, 0.003);
    tone(ctx, out, "triangle", 440, 220, t, 0.3, 0.08, 0.003);
  },
  // a low thump, smaller than a landing
  [SFX.quake]: ({ ctx, out, buf, t, jitter }) => {
    tone(ctx, out, "sine", 110 * jitter, 38, t, 0.45, 0.26, 0.004);
    noise(ctx, out, buf, "lowpass", 1400, 90, t, 0.35, 0.14);
  },
  // a hollow hum that swells and drops
  [SFX.magnetPulse]: ({ ctx, out, t, jitter }) => {
    tone(ctx, out, "triangle", 130 * jitter, 520, t, 0.16, 0.12, 0.05, 1800);
    tone(ctx, out, "sine", 520 * jitter, 65, t + 0.12, 0.32, 0.18, 0.01);
  },
  // two detuned copies of one note, drifting apart
  [SFX.decoy]: ({ ctx, out, t, jitter }) => {
    tone(ctx, out, "triangle", 740 * jitter, 520, t, 0.3, 0.09, 0.01, 3000);
    tone(ctx, out, "triangle", 752 * jitter, 900, t + 0.04, 0.3, 0.07, 0.01, 3000);
  },
  // the copy folding in on itself, then bursting
  [SFX.decoyBurst]: ({ ctx, out, buf, t, jitter }) => {
    tone(ctx, out, "sine", 900 * jitter, 70, t, 0.16, 0.16, 0.002);
    tone(ctx, out, "sine", 190 * jitter, 42, t + 0.08, 0.4, 0.28, 0.004);
    noise(ctx, out, buf, "bandpass", 2600, 300, t + 0.08, 0.3, 0.2, 1.2);
  },
  // a small pane breaking
  [SFX.shardBreak]: ({ ctx, out, buf, t, jitter }) => {
    noise(ctx, out, buf, "highpass", 6500 * jitter, 3800, t, 0.09, 0.07);
    tone(ctx, out, "sine", 3100 * jitter, 2900, t, 0.22, 0.03, 0.002);
    tone(ctx, out, "sine", 4350 * jitter, 4200, t + 0.025, 0.18, 0.02, 0.002);
  },
  // a faint pluck
  [SFX.thread]: ({ ctx, out, t, jitter }) => {
    tone(ctx, out, "triangle", 980 * jitter, 1240, t, 0.13, 0.014, 0.003, 2600);
  },
  // slow steps up over a low drone and two heartbeats, left hanging
  [SFX.mythicOffer]: ({ ctx, out, buf, t }) => {
    tone(ctx, out, "sawtooth", 73.42, 73.42, t, 1.85, 0.12, 0.5, 420);
    tone(ctx, out, "sawtooth", 73.9, 74.6, t, 1.85, 0.09, 0.5, 420);
    tone(ctx, out, "sine", 72, 40, t, 0.35, 0.3, 0.004);
    tone(ctx, out, "sine", 72, 40, t + 0.7, 0.35, 0.3, 0.004);
    for (let i = 0; i < OFFER_NOTES.length; i++) {
      const f = OFFER_NOTES[i];
      const at = i * 0.3;
      tone(ctx, out, "triangle", f * 2, f * 2, t + at, 1.85 - at, 0.05 + 0.015 * i, 0.12);
      tone(ctx, out, "sawtooth", f, f, t + at, 1.85 - at, 0.04, 0.12, 1100);
    }
    noise(ctx, out, buf, "bandpass", 300, 2600, t, 1.7, 0.05, 3);
  },
  // a crack and a sub drop under a wide major chord, with bells running up over it
  [SFX.mythic]: ({ ctx, out, buf, t }) => {
    noise(ctx, out, buf, "highpass", 3200, 900, t, 0.14, 0.26, 0.8);
    noise(ctx, out, buf, "lowpass", 5200, 90, t, 1.3, 0.3);
    tone(ctx, out, "sine", 147, 36.71, t, 1.2, 0.5, 0.002);
    for (const f of MYTHIC_CHORD) {
      tone(ctx, out, "sawtooth", f, f, t + 0.05, 2, 0.07, 0.03, 1800);
      tone(ctx, out, "sawtooth", f * 1.006, f * 1.006, t + 0.05, 2, 0.045, 0.03, 1800);
    }
    for (let i = 0; i < MYTHIC_BELLS.length; i++) {
      const f = MYTHIC_BELLS[i];
      tone(ctx, out, "sine", f, f, t + 0.12 + i * 0.09, 1.4, 0.08, 0.004);
      tone(ctx, out, "triangle", f * 2, f * 2, t + 0.12 + i * 0.09, 0.7, 0.02, 0.004);
    }
  },
  // a low mains hum that swells as the plates charge
  [SFX.charge]: ({ ctx, out, t }) => {
    tone(ctx, out, "sawtooth", 82, 164, t, 1.9, 0.04, 1.5, 700);
    tone(ctx, out, "sawtooth", 83.5, 167, t, 1.9, 0.03, 1.5, 700);
    tone(ctx, out, "sine", 328, 656, t, 1.9, 0.012, 1.6);
  },
  // a dry crack and a thud on metal
  [SFX.discharge]: (voice) => {
    const { ctx, out, buf, t, jitter } = voice;
    noise(ctx, out, buf, "highpass", 4500 * jitter, 1800, t, 0.07, 0.14, 0.8);
    tone(ctx, out, "sine", 130 * jitter, 48, t, 0.2, 0.16, 0.002);
    clang(voice, 290 * jitter, t, 0.26, 0.06);
  },
  // steam let off, then spat
  [SFX.vent]: (voice) => {
    const { ctx, out, buf, t, jitter } = voice;
    noise(ctx, out, buf, "highpass", 6500 * jitter, 2600, t, 0.22, 0.08);
    tone(ctx, out, "square", 520 * jitter, 170, t + 0.08, 0.12, 0.045, 0.002, 2000);
    clang(voice, 620 * jitter, t + 0.08, 0.1, 0.025);
  },
  // a taut, buzzing twang
  [SFX.wire]: ({ ctx, out, buf, t, jitter }) => {
    const f = 392 * jitter;
    tone(ctx, out, "triangle", f * 1.5, f, t, 0.45, 0.11, 0.002);
    tone(ctx, out, "sawtooth", f * 1.53, f * 1.02, t, 0.4, 0.06, 0.002, 2800);
    noise(ctx, out, buf, "bandpass", 5000, 3000, t, 0.09, 0.09, 5);
  },
  // a furnace catching under two warning strikes
  [SFX.stoke]: (voice) => {
    const { ctx, out, buf, t, jitter } = voice;
    tone(ctx, out, "sine", 62 * jitter, 135, t, 0.5, 0.3, 0.08);
    noise(ctx, out, buf, "lowpass", 250, 2400, t, 0.45, 0.19);
    clang(voice, 880, t, 0.16, 0.11);
    clang(voice, 880, t + 0.17, 0.3, 0.11);
  },
  // a generator spinning up to speed
  [SFX.arms]: (voice) => {
    const { ctx, out, buf, t } = voice;
    tone(ctx, out, "sawtooth", 40, 230, t, 1.3, 0.14, 0.7, 1300);
    tone(ctx, out, "sawtooth", 42, 238, t, 1.3, 0.11, 0.7, 1300);
    tone(ctx, out, "square", 160, 920, t, 1.3, 0.03, 0.9, 2400);
    noise(ctx, out, buf, "bandpass", 200, 2200, t, 1.2, 0.11, 3);
    clang(voice, 230, t, 0.5, 0.09);
  },
  [SFX.hit]: ({ ctx, out, buf, t, jitter }) => {
    noise(ctx, out, buf, "bandpass", 2200 * jitter, 900, t, 0.045, 0.09, 1.5);
  },
  [SFX.kill]: ({ ctx, out, buf, t, jitter, heavy }) => {
    const size = heavy ? HEAVY_KILL : LIGHT_KILL;
    const f = size.pitch * jitter;
    tone(ctx, out, "square", f, f * 0.25, t, size.thump, 0.06, 0.002, 2200);
    noise(ctx, out, buf, "lowpass", size.cutoff, 300, t, size.crunch, 0.1);
  },
  [SFX.pickup]: ({ ctx, out, t, step }) => {
    const top = PICKUP_SEMITONES.length - 1;
    const f = 660 * 2 ** (PICKUP_SEMITONES[streakNote(step, top)] / 12);
    // A long streak (a magnet pull) turns into a quieter, purer shimmer.
    const long = step > top;
    tone(ctx, out, "sine", f, f, t, 0.1, long ? 0.055 : 0.09);
    if (!long) tone(ctx, out, "triangle", f * 2, f * 2, t + 0.02, 0.09, 0.03);
  },
  [SFX.hurt]: ({ ctx, out, buf, t }) => {
    tone(ctx, out, "sawtooth", 240, 60, t, 0.28, 0.26, 0.002, 1100);
    noise(ctx, out, buf, "lowpass", 2400, 200, t, 0.2, 0.22);
  },
  [SFX.choose]: ({ ctx, out, t }) => {
    tone(ctx, out, "triangle", 587.33, 587.33, t, 0.12, 0.14);
    tone(ctx, out, "triangle", 880, 880, t + 0.08, 0.22, 0.14);
  },
  [SFX.levelup]: ({ ctx, out, t }) => {
    for (let i = 0; i < LEVELUP_NOTES.length; i++) {
      const f = LEVELUP_NOTES[i];
      tone(ctx, out, "square", f, f, t + i * 0.08, 0.4, 0.07, 0.005, 3500);
      tone(ctx, out, "sine", f * 2, f * 2, t + i * 0.08, 0.45, 0.04);
    }
  },
  [SFX.bossSpawn]: ({ ctx, out, buf, t }) => {
    tone(ctx, out, "sawtooth", 55, 41, t, 1.6, 0.25, 0.3, 500);
    tone(ctx, out, "sawtooth", 58.3, 43.5, t, 1.6, 0.2, 0.3, 500);
    noise(ctx, out, buf, "lowpass", 100, 900, t, 1.4, 0.14);
  },
  [SFX.bossWindup]: ({ ctx, out, t }) => {
    tone(ctx, out, "sawtooth", 110, 620, t, 0.7, 0.13, 0.4, 2000);
    tone(ctx, out, "square", 113, 640, t, 0.7, 0.05, 0.4, 2000);
  },
  [SFX.bossAttack]: ({ ctx, out, buf, t }) => {
    tone(ctx, out, "sine", 180, 32, t, 0.55, 0.4, 0.002);
    noise(ctx, out, buf, "lowpass", 3000, 120, t, 0.5, 0.25);
  },
  [SFX.death]: ({ ctx, out, buf, t }) => {
    tone(ctx, out, "sawtooth", 440, 40, t, 1.5, 0.2, 0.01, 1500);
    tone(ctx, out, "square", 330, 30, t + 0.12, 1.4, 0.1, 0.01, 900);
    noise(ctx, out, buf, "lowpass", 4000, 80, t, 1.2, 0.2);
  },
  [SFX.win]: ({ ctx, out, t }) => {
    for (let i = 0; i < WIN_NOTES.length; i++) {
      const f = WIN_NOTES[i];
      const length = i === WIN_NOTES.length - 1 ? 1 : 0.4;
      tone(ctx, out, "square", f, f, t + i * 0.13, length, 0.08, 0.008, 3000);
      tone(ctx, out, "triangle", f / 2, f / 2, t + i * 0.13, length, 0.09, 0.008);
    }
  },
  // soft two-note chime
  [SFX.drop]: ({ ctx, out, t }) => {
    tone(ctx, out, "sine", 1046.5, 1046.5, t, 0.45, 0.11, 0.008);
    tone(ctx, out, "sine", 1567.98, 1567.98, t + 0.11, 0.48, 0.09, 0.008);
    tone(ctx, out, "sine", 3135.96, 3135.96, t + 0.11, 0.25, 0.015, 0.008);
  },
  // warm, slow-attack rising chord
  [SFX.collectHeal]: ({ ctx, out, t }) => {
    for (let i = 0; i < HEAL_NOTES.length; i++) {
      const f = HEAL_NOTES[i];
      tone(ctx, out, "sine", f, f, t + i * 0.07, 0.38, 0.13, 0.03);
      tone(ctx, out, "triangle", f * 2, f * 2, t + i * 0.07, 0.3, 0.03, 0.03);
    }
  },
  // upward pull: two beating sines and a closing hum
  [SFX.collectMagnet]: ({ ctx, out, buf, t }) => {
    tone(ctx, out, "sine", 180, 1100, t, 0.6, 0.16, 0.12);
    tone(ctx, out, "sine", 196, 1150, t, 0.6, 0.14, 0.12);
    tone(ctx, out, "sawtooth", 90, 550, t, 0.55, 0.08, 0.1, 900);
    noise(ctx, out, buf, "bandpass", 300, 3500, t, 0.55, 0.08, 5);
  },
  // fast, gritty power-up run
  [SFX.collectSurge]: ({ ctx, out, t }) => {
    for (let i = 0; i < SURGE_NOTES.length; i++) {
      const f = SURGE_NOTES[i];
      tone(ctx, out, "square", f, f, t + i * 0.045, 0.2, 0.09, 0.004, 3200);
    }
    tone(ctx, out, "sawtooth", 110, 440, t, 0.65, 0.17, 0.05, 1400);
    tone(ctx, out, "sawtooth", 111.5, 446, t, 0.65, 0.13, 0.05, 1400);
  },
  // crack, sub drop, long rumble and an echo thump
  [SFX.collectBomb]: ({ ctx, out, buf, t }) => {
    noise(ctx, out, buf, "highpass", 2500, 600, t, 0.12, 0.3, 0.7);
    noise(ctx, out, buf, "lowpass", 6000, 60, t, 1.4, 0.45);
    tone(ctx, out, "sine", 160, 28, t, 1.3, 0.6, 0.002);
    tone(ctx, out, "square", 90, 30, t, 0.5, 0.18, 0.002, 500);
    tone(ctx, out, "sine", 80, 30, t + 0.22, 0.9, 0.35, 0.004);
  },
  // glassy descending crystals over a frosty hiss
  [SFX.collectStasis]: ({ ctx, out, buf, t }) => {
    for (let i = 0; i < STASIS_NOTES.length; i++) {
      const f = STASIS_NOTES[i];
      tone(ctx, out, "sine", f, f, t + i * 0.09, 0.9, 0.06, 0.002);
      tone(ctx, out, "sine", f * 1.007, f * 1.007, t + i * 0.09, 0.9, 0.035, 0.002);
    }
    tone(ctx, out, "triangle", 1046.5, 1030, t, 1.2, 0.07, 0.05);
    noise(ctx, out, buf, "highpass", 9000, 5000, t, 0.7, 0.07, 1);
  },
};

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
  SOUNDS[id]({ ctx, out, buf, t, jitter, step, heavy });
}
