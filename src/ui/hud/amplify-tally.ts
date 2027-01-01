/** What the note about things given without a screen has to say, and for how long. */
import type { Offer, Rarity, WeaponId, World } from "../../sim/types.ts";
import { amplifyBonus } from "../../sim/upgrades/amplify.ts";
import { HEAL } from "../../sim/upgrades/apply.ts";
import { picksSince } from "../../sim/upgrades/auto-pick.ts";
import type { GivenKey } from "../../sim/upgrades/quiet.ts";

/** Real seconds the note stays after the last gain, whatever the game speed. */
export const NOTE_SECONDS = 2.5;

/** One line: how much was given in all, as a share of damage or as HP, and in how many pieces. */
export interface Gain {
  amount: number;
  times: number;
  /** A card taken for the player that is no Amplify or Repair: the newest of its kind. */
  card?: Offer;
  /** The level before the first of those cards, 0 for something new. */
  from?: number;
}

/** What a card's line says: the levels it went through, however many cards that took. */
export function stepText({ card, from = 0 }: Gain): string {
  if (!card) return "";
  if (card.kind === "evolution") return "evolved";
  if (from > 0) return `Lv ${from} → ${card.level}`;
  return card.level > 1 ? `new → Lv ${card.level}` : "new";
}

/** An Amplify or a Repair goes by what it is for. Any other card has a line of its own. */
export type Line = WeaponId | "heal" | `card:${Offer["id"]}`;

export class AmplifyTally {
  /** What each weapon, or Repair, gained while the note has been up. Empty when there is nothing to show. */
  readonly gains = new Map<Line, Gain>();
  private run: World | null = null;
  /** The counts when last looked at. */
  private seen: World["given"] = {};
  private picks = 0;
  private left = 0;

  /** `dt` is real seconds, 0 while the run stands still. True if `gains` changed. */
  update(world: World, dt: number): boolean {
    const had = this.gains.size > 0;
    if (world !== this.run) {
      // What a continued run was given before is not news.
      this.run = world;
      this.seen = { ...world.given };
      this.picks = world.picked.total;
      this.gains.clear();
      return had;
    }
    this.left -= dt;
    const over = this.left <= 0 || world.status === "won" || world.status === "lost";
    if (had && over) this.gains.clear();
    const picked = this.readPicks(world);
    return this.read(world) || picked || (had && over);
  }

  private read(world: World): boolean {
    let grew = false;
    for (const [key, total] of Object.entries(world.given) as [GivenKey, number][]) {
      const times = total - (this.seen[key] ?? 0);
      if (times <= 0) continue;
      const [, id, rarity] = key.split(":") as [string, WeaponId | "heal", Rarity];
      const each = id === "heal" ? HEAL : amplifyBonus(rarity);
      this.add(id, each * times, times);
      this.seen[key] = total;
      grew = true;
    }
    return grew;
  }

  private readPicks({ picked }: World): boolean {
    const fresh = picksSince(picked, this.picks);
    this.picks = picked.total;
    for (const { pick } of fresh) {
      if (pick.kind === "heal") this.add("heal", HEAL, 1);
      else if (pick.kind === "amplify") this.add(pick.id as WeaponId, amplifyBonus(pick.rarity, pick.times), 1);
      else this.add(`card:${pick.id}`, 0, 1, pick);
    }
    return fresh.length > 0;
  }

  private add(line: Line, amount: number, times: number, card?: Offer): void {
    const gain = this.gains.get(line) ?? { amount: 0, times: 0 };
    const levels = card && { card, from: gain.from ?? card.level - 1 };
    this.gains.set(line, { amount: gain.amount + amount, times: gain.times + times, ...levels });
    this.left = NOTE_SECONDS;
  }
}
