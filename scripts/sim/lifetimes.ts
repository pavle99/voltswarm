/** How long elites and boss fights last in endless, and whether an elite got its attacks in. */
import type { Enemy, Offer, World } from "../../src/sim/types.ts";
import { picksSince } from "../../src/sim/upgrades/auto-pick.ts";
import { isBoon } from "../../src/sim/upgrades/boon-info.ts";

/** Where each part of endless starts, in minutes after the win, and what it is called in the summary. */
const PARTS = [
  { from: 0, name: "0-5" },
  { from: 5, name: "5-10" },
  { from: 10, name: "10+" },
];

interface Life {
  /** Minutes after the win at which it arrived. */
  at: number;
  seconds: number;
  /** Elites only: whether it began an attack, and whether it made that of each type it has. */
  began?: boolean;
  all?: boolean;
}

export interface Lifetimes {
  elites: Life[];
  fights: Life[];
  /** What elites and their blasts took off the player in endless. */
  eliteDamage: number;
  /** What everything did there. */
  damage: number;
  /** Level-up cards taken there, and how many of those were for a weapon. */
  cards: number;
  weaponCards: number;
}

interface Watched {
  since: number;
  began: boolean;
  /** Attacks carried out. */
  made: number;
  /** One for each type it has. */
  types: number;
  step: number;
}

/** Watches one endless run. Slots in the enemy pool are reused, so an elite is known by its id. */
export class LifetimeWatch {
  readonly seen: Lifetimes = { elites: [], fights: [], eliteDamage: 0, damage: 0, cards: 0, weaponCards: 0 };
  private readonly living = new Map<number, Watched>();
  private fightFrom: number | null = null;
  private picked = 0;

  /** A level-up card taken, by the bot or by the game. */
  take(world: World, offer: Offer): void {
    if (!world.endless || !isBoon(offer)) return;
    this.seen.cards++;
    if (world.weapons.some((w) => w.id === offer.id)) this.seen.weaponCards++;
  }

  /** Notes what a living elite is doing. */
  private watch(e: Enemy, now: number): void {
    const w = this.living.get(e.id) ?? { since: now, began: false, made: 0, types: e.affix2 ? 2 : 1, step: 0 };
    if (e.affixStep === 2 && w.step !== 2) w.made++;
    w.step = e.affixStep;
    w.began ||= e.affixStep > 0;
    this.living.set(e.id, w);
  }

  /** Call after every tick, before the events are cleared. */
  look(world: World): void {
    if (!world.endless) return;
    for (const { pick } of picksSince(world.picked, this.picked)) this.take(world, pick);
    this.picked = world.picked.total;
    const now = world.time;
    const at = (since: number): number => (since - world.endless!.from) / 60;
    const here = new Set<number>();
    for (let i = 0; i < world.enemies.count; i++) {
      const e = world.enemies.items[i];
      if (!e.elite || e.dead) continue;
      here.add(e.id);
      this.watch(e, now);
    }
    for (const [id, { since, began, made, types }] of this.living) {
      if (here.has(id)) continue;
      this.living.delete(id);
      this.seen.elites.push({ at: at(since), seconds: now - since, began, all: made >= types });
    }
    this.lookAtBosses(world, at);
    this.lookAtHits(world);
  }

  private lookAtBosses(world: World, at: (since: number) => number): void {
    if (world.bosses.length > 0) this.fightFrom ??= world.time;
    else if (this.fightFrom !== null) {
      this.seen.fights.push({ at: at(this.fightFrom), seconds: world.time - this.fightFrom });
      this.fightFrom = null;
    }
  }

  private lookAtHits({ events }: World): void {
    for (let i = 0; i < events.count; i++) {
      const { type, kind, value } = events.items[i];
      if (type !== "hurt") continue;
      this.seen.damage += value;
      if (/elite|splinter/.test(kind)) this.seen.eliteDamage += value;
    }
  }
}

const quantile = (values: number[], q: number): string =>
  values.toSorted((a, b) => a - b)[Math.floor(q * (values.length - 1))].toFixed(1);

const spread = (lives: readonly Life[]): string => {
  const seconds = lives.map((l) => l.seconds);
  return `${quantile(seconds, 0.5)}s (${quantile(seconds, 0.1)}-${quantile(seconds, 0.9)})`;
};

const share = (part: number, whole: number): string => `${Math.round((100 * part) / Math.max(1, whole))}%`;

function byPart(lives: readonly Life[], describe: (part: readonly Life[]) => string): string {
  return PARTS.flatMap(({ from, name }, i) => {
    const part = lives.filter((l) => l.at >= from && l.at < (PARTS[i + 1]?.from ?? Infinity));
    return part.length > 0 ? [`${name} min ${describe(part)}`] : [];
  }).join(", ");
}

/** `minutes` is how long all the endless runs lasted together. */
export function lifetimeLines(all: readonly Lifetimes[], minutes: number): string[] {
  const elites = all.flatMap((l) => l.elites);
  const fights = all.flatMap((l) => l.fights);
  const sum = (pick: (l: Lifetimes) => number): number => all.reduce((n, l) => n + pick(l), 0);
  return [
    `Endless elites lived, median (10-90%): ${byPart(
      elites,
      (part) =>
        `${spread(part)}, ${share(part.filter((l) => l.began).length, part.length)} began an attack, ${share(part.filter((l) => l.all).length, part.length)} made all`,
    )}`,
    `Endless boss fights: ${byPart(fights, (part) => `${spread(part)}, ${part.length} of them`)}`,
    `Endless damage a minute: ${(sum((l) => l.damage) / minutes).toFixed(1)}, from elites ${(sum((l) => l.eliteDamage) / minutes).toFixed(1)}`,
    `Endless level-up cards for a weapon: ${share(
      sum((l) => l.weaponCards),
      sum((l) => l.cards),
    )}`,
  ];
}
