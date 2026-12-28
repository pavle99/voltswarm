/** What the note about things given without a screen has to say, and for how long. */
import type { Rarity, WeaponId, World } from "../../sim/types.ts";
import { amplifyBonus } from "../../sim/upgrades/amplify.ts";
import { HEAL } from "../../sim/upgrades/apply.ts";
import type { GivenKey } from "../../sim/upgrades/quiet.ts";

/** Real seconds the note stays after the last gain, whatever the game speed. */
export const NOTE_SECONDS = 2.5;

/** One line: how much was given in all, as a share of damage or as HP, and in how many pieces. */
export interface Gain {
  amount: number;
  times: number;
}

export class AmplifyTally {
  /** What each weapon, or Repair, gained while the note has been up. Empty when there is nothing to show. */
  readonly gains = new Map<WeaponId | "heal", Gain>();
  private run: World | null = null;
  /** The counts when last looked at. */
  private seen: World["given"] = {};
  private left = 0;

  /** `dt` is real seconds, 0 while the run stands still. True if `gains` changed. */
  update(world: World, dt: number): boolean {
    const had = this.gains.size > 0;
    if (world !== this.run) {
      // What a continued run was given before is not news.
      this.run = world;
      this.seen = { ...world.given };
      this.gains.clear();
      return had;
    }
    this.left -= dt;
    const over = this.left <= 0 || world.status === "won" || world.status === "lost";
    if (had && over) this.gains.clear();
    return this.read(world) || (had && over);
  }

  private read(world: World): boolean {
    let grew = false;
    for (const [key, total] of Object.entries(world.given) as [GivenKey, number][]) {
      const times = total - (this.seen[key] ?? 0);
      if (times <= 0) continue;
      const [, id, rarity] = key.split(":") as [string, WeaponId | "heal", Rarity];
      const gain = this.gains.get(id) ?? { amount: 0, times: 0 };
      const each = id === "heal" ? HEAL : amplifyBonus(rarity);
      this.gains.set(id, { amount: gain.amount + each * times, times: gain.times + times });
      this.seen[key] = total;
      this.left = NOTE_SECONDS;
      grew = true;
    }
    return grew;
  }
}
