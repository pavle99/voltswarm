/**
 * Tripwire, Mines' third form: mines lie where they land, linked by live wires that hurt whatever crosses
 * them. A mine only blows when an enemy steps on it, which takes its wires with it.
 */
import { damageEnemy } from "../combat.ts";
import { DT } from "../constants.ts";
import { MAX_ENEMY_RADIUS } from "../enemies/enemy-core.ts";
import { OVERLOAD } from "../mods/tuning.ts";
import { eachNear } from "../near.ts";
import type { Enemy, WeaponState, World } from "../types.ts";
import type { Mine } from "./mine-state.ts";

/**
 * `damage` and `blast` are a mine's own. A drop throws `mines` of them, `near` to `far` from the ship, and they
 * lie for `life` seconds. Armed mines up to `link` apart are wired, each to its `links` closest. An enemy on
 * a wire takes `wire` every `rehit` seconds, and a big one across several takes it for each, up to `most`.
 */
export const TRIPWIRE = {
  damage: 120,
  mines: 5,
  blast: 80,
  cooldown: 0.85,
  near: 75,
  far: 215,
  life: 9,
  link: 250,
  links: 2,
  wire: 105,
  rehit: 0.4,
  most: 3,
};

/** Half the width of a wire, and how close an enemy's edge must come to a mine to set it off. */
const WIRE_WIDTH = 7;
const TRIGGER = 6;
/** Enemies on the wires are hurt in turns, so a big crowd doesn't all flash at once. */
const TURNS = 4;

export interface Wire {
  a: Mine;
  b: Mine;
}

const armed = (m: Mine): boolean => m.phase === "live" || m.phase === "lit";

const found: Wire[] = [];
const closest: { m: Mine; d: number }[] = [];

/** The wires between the armed mines as they lie now. The list is reused by the next call. */
export function wiresOf(world: World): readonly Wire[] {
  const { items, count } = world.mines;
  found.length = 0;
  for (let i = 0; i < count; i++) {
    const a = items[i];
    if (!armed(a)) continue;
    closest.length = 0;
    for (let j = 0; j < count; j++) {
      const m = items[j];
      const d = Math.hypot(m.x - a.x, m.y - a.y);
      if (j !== i && armed(m) && d <= TRIPWIRE.link) closest.push({ m, d });
    }
    closest.sort((p, q) => p.d - q.d);
    for (let k = 0; k < Math.min(TRIPWIRE.links, closest.length); k++) {
      const b = closest[k].m;
      if (!found.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a))) found.push({ a, b });
    }
  }
  return found;
}

function onWire(e: Enemy, { a, b }: Wire): boolean {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const k = Math.min(1, Math.max(0, ((e.x - a.x) * dx + (e.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(e.x - a.x - dx * k, e.y - a.y - dy * k) <= e.radius + WIRE_WIDTH;
}

/** Wires each enemy of this turn is across, by id. */
const crossed = new Map<number, { e: Enemy; wires: number }>();

function findCrossed(world: World, wires: readonly Wire[], turn: number): void {
  crossed.clear();
  for (const wire of wires) {
    const { a, b } = wire;
    const half = Math.hypot(b.x - a.x, b.y - a.y) / 2;
    eachNear(world, (a.x + b.x) / 2, (a.y + b.y) / 2, half + MAX_ENEMY_RADIUS, (e) => {
      if (e.dead || e.id % TURNS !== turn || !onWire(e, wire)) return;
      const seen = crossed.get(e.id);
      if (seen) seen.wires++;
      else crossed.set(e.id, { e, wires: 1 });
    });
  }
}

/** Hurts what is on the wires. Once a tick, after the mines have moved. */
export function burnWires(world: World, weapon: WeaponState): void {
  // Overload stretches the wires' interval as it does a recharge.
  const pace = weapon.mods?.includes("overload") ? OVERLOAD.rate : 1;
  const every = Math.max(1, Math.round(TRIPWIRE.rehit / pace / TURNS / DT));
  if (world.tick % every !== 0) return;
  findCrossed(world, wiresOf(world), (world.tick / every) % TURNS);
  const damage = TRIPWIRE.wire * weapon.boost;
  for (const { e, wires } of crossed.values()) damageEnemy(world, e, damage * Math.min(wires, TRIPWIRE.most), "mines");
}

/** Whether an armed Tripwire mine has been stepped on. */
export function steppedOn(world: World, m: Mine): boolean {
  let stepped = false;
  eachNear(world, m.x, m.y, TRIGGER, (e) => {
    if (!e.dead && Math.hypot(e.x - m.x, e.y - m.y) - e.radius <= TRIGGER) stepped = true;
  });
  return stepped;
}
