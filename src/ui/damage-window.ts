/** Damage per second over the last few seconds, from the totals the sim keeps. No DOM, so it can be tested in Node. */
import type { DamageSource, World } from "../sim/types.ts";
import { damageTotal } from "./damage-sources.ts";

/** How far back it looks, in seconds of game time, so the game speed doesn't change the result. */
const WINDOW = 5;
/** Game time between two samples. */
const EVERY = 0.25;
/** Right after a start one hit would read as a huge rate: nothing is measured over less than this. */
const SHORTEST = 1;

interface Sample {
  time: number;
  by: World["damageBy"];
  total: number;
}

const sampleOf = ({ time, damageBy }: World): Sample => ({
  time,
  by: { ...damageBy },
  total: damageTotal(damageBy),
});

export class DamageWindow {
  private world: World | null = null;
  /** Oldest first. The first is the newest one that is at least the whole window old, once there is one. */
  private samples: Sample[] = [];

  /** Call every frame. Another run, or a saved one that goes on, starts an empty window at the damage it already has. */
  track(world: World): void {
    if (world !== this.world) {
      this.world = world;
      this.samples = [sampleOf(world)];
      return;
    }
    if (world.time - this.samples.at(-1)!.time < EVERY) return;
    this.samples.push(sampleOf(world));
    while (this.samples.length > 1 && this.samples[1].time <= world.time - WINDOW) this.samples.shift();
  }

  /** What `source` does a second right now, or everything together. */
  dps(source?: DamageSource): number {
    if (!this.world) return 0;
    const { time, damageBy } = this.world;
    const [from] = this.samples;
    const dealt = source ? (damageBy[source] ?? 0) - (from.by[source] ?? 0) : damageTotal(damageBy) - from.total;
    return dealt / Math.max(time - from.time, SHORTEST);
  }
}
