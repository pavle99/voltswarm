/** Pure voice and rate limiting. No WebAudio here, so it runs under `node --test`. */

export interface SoundRule {
  /** Minimum seconds between two starts of this sound. */
  interval: number;
  /** Seconds the sound occupies a voice. */
  duration: number;
  /** 0 = spammable, 1 = important, 2 = critical. */
  priority: 0 | 1 | 2;
}

export class VoiceLimiter {
  private readonly rules: readonly SoundRule[];
  private readonly lastStart: Float64Array;
  private readonly endsAt: Float64Array;
  private readonly limits: readonly [number, number, number];

  /**
   * `maxVoices` is the global cap. The last `reservedImportant` voices are closed
   * to priority 0, and the last `reservedCritical` of those also to priority 1.
   */
  constructor(
    rules: readonly SoundRule[],
    maxVoices: number,
    reservedImportant: number,
    reservedCritical: number,
  ) {
    this.rules = rules;
    this.lastStart = new Float64Array(rules.length).fill(-Infinity);
    this.endsAt = new Float64Array(maxVoices).fill(-Infinity);
    this.limits = [maxVoices - reservedImportant, maxVoices - reservedCritical, maxVoices];
  }

  /** Claims a voice for sound `id` at time `now`. False means: don't play it. */
  tryPlay(id: number, now: number): boolean {
    const rule = this.rules[id];
    if (!rule || now - this.lastStart[id]! < rule.interval) return false;
    let busy = 0;
    let free = -1;
    for (let i = 0; i < this.endsAt.length; i++) {
      if (this.endsAt[i]! > now) busy++;
      else free = i;
    }
    if (free < 0 || busy >= this.limits[rule.priority]) return false;
    this.endsAt[free] = now + rule.duration;
    this.lastStart[id] = now;
    return true;
  }

  activeCount(now: number): number {
    let busy = 0;
    for (let i = 0; i < this.endsAt.length; i++) if (this.endsAt[i]! > now) busy++;
    return busy;
  }

  reset(): void {
    this.lastStart.fill(-Infinity);
    this.endsAt.fill(-Infinity);
  }
}

/** Counts quick successive pickups so their pitch can climb. */
export class Combo {
  private readonly window: number;
  private readonly maxStep: number;
  private last = -Infinity;
  private step = 0;

  constructor(window: number, maxStep: number) {
    this.window = window;
    this.maxStep = maxStep;
  }

  /** Registers one hit at `now` and returns its step, 0..maxStep. */
  next(now: number): number {
    this.step = now - this.last <= this.window ? Math.min(this.step + 1, this.maxStep) : 0;
    this.last = now;
    return this.step;
  }
}

// Where a long streak keeps rippling instead of sitting on its shrillest note.
const RIPPLE = [7, 5, 8, 6, 9, 7];

/** Scale step for the `count`th pickup of a streak: climbs to `top`, then ripples below it. */
export function streakNote(count: number, top: number): number {
  return count <= top ? count : Math.min(top, RIPPLE[count % RIPPLE.length]!);
}
