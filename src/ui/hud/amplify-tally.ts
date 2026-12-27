/** What the note about automatic Amplifies has to say, and for how long. */
import type { WeaponId, World } from "../../sim/types.ts";

/** Real seconds the note stays after the last gain, whatever the game speed. */
export const NOTE_SECONDS = 2.5;

export class AmplifyTally {
  /** What each weapon gained while the note has been up. Empty when there is nothing to show. */
  readonly gains = new Map<WeaponId, number>();
  private run: World | null = null;
  /** What each weapon had been given when last looked at. */
  private seen: World["amplified"] = {};
  private left = 0;

  /** `dt` is real seconds, 0 while the run stands still. True if `gains` changed. */
  update(world: World, dt: number): boolean {
    const had = this.gains.size > 0;
    if (world !== this.run) {
      // What a continued run was given before is not news.
      this.run = world;
      this.seen = { ...world.amplified };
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
    for (const { id } of world.weapons) {
      const total = world.amplified[id] ?? 0;
      const gained = total - (this.seen[id] ?? 0);
      if (gained <= 0) continue;
      this.gains.set(id, (this.gains.get(id) ?? 0) + gained);
      this.seen[id] = total;
      this.left = NOTE_SECONDS;
      grew = true;
    }
    return grew;
  }
}
