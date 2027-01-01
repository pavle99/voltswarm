/**
 * Game feel that lives outside the simulation: hit stop, boss beats and effect limits.
 * Nothing here changes the world, so seeds and saves are unaffected. Pure, so it can be tested in Node.
 */
import { bossDue } from "./sim/endless.ts";
import type { EventQueue } from "./sim/events.ts";
import type { Boss, World } from "./sim/types.ts";

/** Real seconds each big moment freezes the game. */
export const HIT_STOP = { elite: 0.07, bomb: 0.08, enrage: 0.12, bossDeath: 0.22 } as const;
/** Real seconds that must pass after a freeze before a minor one, so the late game never stutters. */
export const HIT_STOP_GAP = 2.5;

export class HitStop {
  private left = 0;
  private since = Infinity;

  get active(): boolean {
    return this.left > 0;
  }

  /** A major freeze ignores the gap. */
  request(seconds: number, major = false): void {
    if (!major && this.since < HIT_STOP_GAP) return;
    this.left = Math.max(this.left, seconds);
    this.since = 0;
  }

  /** Picks out the big kills among a frame's events. */
  observe(events: EventQueue): void {
    for (let i = 0; i < events.count; i++) {
      const e = events.items[i];
      if (e.type === "kill" && e.kind === "boss") this.request(HIT_STOP.bossDeath, true);
      else if (e.type === "eliteDown") this.request(HIT_STOP.elite);
      else if (e.type === "collect" && e.kind === "bomb") this.request(HIT_STOP.bomb);
    }
  }

  /** Advances by real seconds. */
  tick(dt: number): void {
    this.left = Math.max(0, this.left - dt);
    this.since += dt;
  }

  reset(): void {
    this.left = 0;
    this.since = Infinity;
  }
}

/** Simulated seconds of warning before the boss arrives. */
const WARNING_LEAD = 5;

export function warningDue(world: World): boolean {
  return world.status !== "lost" && !world.bossSpawned && world.time >= bossDue(world) - WARNING_LEAD;
}

/** Whether the Reaver or a boss is out. It turns true in the very tick one arrives. */
export const bossFight = (world: World): boolean => world.bossSpawned || world.miniBoss.status === "here";

const belowHalf = (boss: Boss): boolean => !boss.dead && boss.hp < boss.maxHp / 2;

/** Says once per boss when it drops below half health. A loaded run already past it stays quiet. */
export class PhaseWatch {
  private world: World | null = null;
  /** Every boss seen so far, by id, and whether it has been below half. */
  private readonly past = new Map<number, boolean>();

  /** The boss that just did, if any. Should two in one frame, the other follows in the next. */
  crossed(world: World): Boss | null {
    if (world !== this.world) this.past.clear();
    this.world = world;
    for (const boss of world.bosses) {
      const past = this.past.get(boss.id);
      if (past || (past === false && !belowHalf(boss))) continue;
      this.past.set(boss.id, belowHalf(boss));
      if (past === false) return boss;
    }
    return null;
  }
}

/** Shares of max health: a hit leaving less than `low` drops the speed, and only above `rearm` can it again. */
const HEALTH = { low: 0.5, rearm: 0.75 } as const;

/** Says when a hit first leaves the player low. A shrine's price isn't one. */
export class HealthWatch {
  private spent = false;

  reset(): void {
    this.spent = false;
  }

  /** Call after every tick, with the newest of the world's hits from before it. */
  low(world: World, before: World["hits"][number] | undefined): boolean {
    const { hp, maxHp } = world.player;
    if (hp > maxHp * HEALTH.rearm) this.spent = false;
    const hit = world.hits.at(-1);
    if (this.spent || hit === before || hit?.source === "shrine price" || hp >= maxHp * HEALTH.low) return false;
    this.spent = true;
    return true;
  }
}

/** Real seconds the camera leans towards an arriving boss. */
export const INTRO_SECONDS = 2;

/** How far the camera leans, 0..1, over the intro's progress: eases out, holds, eases back. */
export function introPan(progress: number): number {
  if (progress <= 0 || progress >= 1) return 0;
  const k = Math.min(1, progress / 0.25, (1 - progress) / 0.35);
  return k * k * (3 - 2 * k);
}

/** A token bucket: at most `rate` per second on average, `burst` at once. */
export class Budget {
  private readonly rate: number;
  private readonly burst: number;
  private tokens: number;

  constructor(rate: number, burst: number) {
    this.rate = rate;
    this.burst = burst;
    this.tokens = burst;
  }

  refill(dt: number): void {
    this.tokens = Math.min(this.burst, this.tokens + this.rate * dt);
  }

  take(n = 1): boolean {
    if (this.tokens < n) return false;
    this.tokens -= n;
    return true;
  }
}

/**
 * Opacity of the additive effects layer: turned down as the screen fills with sparks,
 * and further while the boss is showing or making an attack.
 */
export function effectOpacity(sparks: number, bossAttacking: boolean): number {
  const crowd = 1 - 0.3 * Math.min(1, Math.max(0, (sparks - 400) / 800));
  return bossAttacking ? Math.min(crowd, 0.65) : crowd;
}
