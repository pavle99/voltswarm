/**
 * Optional risk and reward on the map: shrines, hold zones and a two-way split. Walking
 * past costs nothing. Everything random here comes from the 'site' stream.
 */
import { clampToArena } from "./arena.ts";
import { ARENA_HALF, BOSS_SECONDS, DT } from "./constants.ts";
import { airborne } from "./dash.ts";
import { bossDue, crowdTime } from "./endless.ts";
import { addEnemy, mirrorInside } from "./enemies/enemy-core.ts";
import { atCap, crowded, pickKind, spawnRate } from "./enemies/spawner.ts";
import { rememberHit } from "./last-hits.ts";
import { dropChest } from "./loot/chests.ts";
import { applyPickup } from "./loot/pickups.ts";
import type { Loadout } from "./meta/meta.ts";
import { ruleNow } from "./meta/threat.ts";
import { repair } from "./repair.ts";
import type { Rng } from "./rng.ts";
import { hpScale } from "./scaling.ts";
import { pushOut } from "./terrain/cover.ts";
import type { MythicId, Site, SiteKind, World } from "./types.ts";
import { grantMythic } from "./upgrades/apply.ts";
import { mythicToSwap, shrineAdds, shrineWaits, usefulMythics } from "./upgrades/mythic-offer.ts";
import { MYTHIC_INFO } from "./upgrades/mythics.ts";

/** Seconds into the run, before jitter. All of them are over well ahead of the boss. */
export const SITE_SCHEDULE: readonly { kind: "shrine" | "zone" | "split"; at: number }[] = [
  { kind: "shrine", at: 105 },
  { kind: "zone", at: 150 },
  { kind: "split", at: 230 },
  { kind: "shrine", at: 320 },
  { kind: "zone", at: 400 },
];
/** The Workshop's extra shrine, in the longest quiet stretch: from the last event to the boss. */
const EXTRA_SITE = { kind: "shrine", at: 465 } as const;
const JITTER = 6;
/** Anything still standing is withdrawn this long before the boss. */
const CUTOFF_LEAD = 20;
export const SITE_CUTOFF = BOSS_SECONDS - CUTOFF_LEAD;
/** In endless the schedule starts over, one event following the other at this distance in seconds. */
const ENDLESS_EVERY = 65;

/** radius; seconds inside to take it; seconds it stays while the player is elsewhere. */
export const SITE_INFO: Record<SiteKind, { radius: number; need: number; life: number }> = {
  shrine: { radius: 70, need: 2, life: 45 },
  zone: { radius: 170, need: 12, life: 45 },
  onslaught: { radius: 60, need: 1, life: 22 },
  calm: { radius: 60, need: 1, life: 22 },
};

/** Share of max HP a shrine takes. */
const SHRINE_COST = 0.4;
export const CALM_HEAL = 0.2;
export const ONSLAUGHT_SECONDS = 14;
/** Extra enemies, as multiples of the normal spawn rate. A zone ramps from the first to the second. */
const ZONE_PRESSURE_START = 1;
const ZONE_PRESSURE_END = 3.5;
const ONSLAUGHT_PRESSURE = 2.5;
const ONSLAUGHT_BULWARKS = 6;
/** Pressure draws from the mix this far ahead. */
const KIND_LEAD = 150;
/** Pressure enemies are tougher and quicker than the ordinary swarm. */
const PRESSURE_HP = 1.5;
const PRESSURE_SPEED = 1.25;
/** A zone drains this much faster than it fills. */
const ZONE_DRAIN = 1.5;

export interface SiteSchedule {
  /** Tick of the next event, and how many have come and gone. */
  next: number;
  count: number;
}

/** The run's own events. Runs saved before the extra shrine have no rank for it. */
const scheduleFor = ({ ranks }: Loadout): typeof SITE_SCHEDULE =>
  ranks.shrine ? [...SITE_SCHEDULE, EXTRA_SITE] : SITE_SCHEDULE;

/** Whether the run has events still to come in its first nine minutes. */
export const sitesLeft = ({ siteSchedule, loadout }: World): boolean =>
  siteSchedule.count < scheduleFor(loadout).length;

export function createSchedule(rng: Rng): SiteSchedule {
  return { next: siteTick(rng, 0), count: 0 };
}

function siteTick(rng: Rng, index: number, schedule = SITE_SCHEDULE): number {
  return Math.round((schedule[index].at + rng.range(-JITTER, JITTER)) / DT);
}

export function shrineCost(world: World): number {
  return Math.round(world.player.maxHp * SHRINE_COST);
}

/** A shrine never takes the last of the player's health. */
const canPay = (world: World): boolean => world.player.hp > shrineCost(world);

/** Whether standing in a shrine gets its Mythic. */
export const canTakeShrine = (world: World): boolean => canPay(world) && !shrineWaits(world);

/** What a shrine asks for, and whether its Mythic comes on top or in place of another. */
function shrineTerms(world: World, { swap }: Site): string {
  const cost = `${shrineCost(world)} HP`;
  if (shrineWaits(world)) return "Choose your Phoenix's successor first";
  if (!canPay(world)) return `Needs more than ${cost}`;
  if (shrineAdds(world)) return `Costs ${cost}, adds a Mythic`;
  // Not named yet only until the next tick, in a run saved when shrines had other rules.
  return `Costs ${cost} and ${swap ? MYTHIC_INFO[swap].name : "a Mythic"}`;
}

/** Famine turns the calm beacon's heal into a pull on every gem. */
export function siteLabel(world: World, s: Site): { title: string; detail: string } {
  switch (s.kind) {
    case "shrine": {
      const name = s.mythic ? MYTHIC_INFO[s.mythic].name : "";
      return { title: `Shrine: ${name}`, detail: shrineTerms(world, s) };
    }
    case "zone":
      return { title: "Hold for a cache", detail: `${Math.ceil(s.need - s.progress)}s inside` };
    case "onslaught":
      return { title: "Onslaught", detail: `Survive ${ONSLAUGHT_SECONDS}s for a rich cache` };
    case "calm":
      return {
        title: "Calm",
        detail: world.rules.healDrops ? `Repair ${Math.round(world.player.maxHp * CALM_HEAL)} HP` : "Pull every gem",
      };
  }
}

export function addSite(world: World, kind: SiteKind, x: number, y: number): Site | null {
  const s = world.sites.acquire();
  if (!s) return null;
  const info = SITE_INFO[kind];
  s.kind = kind;
  s.x = clampToArena(x, info.radius);
  s.y = clampToArena(y, info.radius);
  // Its middle stays reachable. A wide zone may still take cover in.
  pushOut(world.terrain, s, Math.min(info.radius, SITE_INFO.shrine.radius));
  s.radius = info.radius;
  s.need = info.need;
  s.life = info.life;
  s.progress = 0;
  s.timer = 0;
  s.budget = 0;
  s.mythic = null;
  s.swap = null;
  s.dead = false;
  world.events.push("site", s.x, s.y, 0, kind);
  return s;
}

function freeMythic(world: World): MythicId | null {
  const left = usefulMythics(world);
  return left.length > 0 ? left[world.rng.site.int(left.length)] : null;
}

/** A shrine that can't add a Mythic names the one it takes in return, and sticks to it. */
function nameSwap(world: World, s: Site): void {
  if (shrineAdds(world) || shrineWaits(world)) s.swap = null;
  else if (!s.swap || !world.mythics.includes(s.swap)) s.swap = mythicToSwap(world);
}

/** Somewhere near the edge of the view, mirrored back inside the arena. */
function nearby(world: World, radius: number): { x: number; y: number } {
  const rng = world.rng.site;
  const angle = rng.range(0, Math.PI * 2);
  const dist = rng.range(450, 600);
  const { x, y } = world.player;
  const dx = mirrorInside(x, Math.cos(angle) * dist, ARENA_HALF - radius);
  const dy = mirrorInside(y, Math.sin(angle) * dist, ARENA_HALF - radius);
  return { x: x + dx, y: y + dy };
}

export function openShrine(world: World): void {
  const at = nearby(world, SITE_INFO.shrine.radius);
  const mythic = freeMythic(world);
  if (!mythic) return;
  const s = addSite(world, "shrine", at.x, at.y);
  if (!s) return;
  s.mythic = mythic;
  nameSwap(world, s);
}

export function openZone(world: World): void {
  const at = nearby(world, SITE_INFO.zone.radius);
  addSite(world, "zone", at.x, at.y);
}

/** Two beacons, both on the arena's side of the player. */
export function openSplit(world: World): void {
  const rng = world.rng.site;
  const { x, y } = world.player;
  const jitter = rng.range(-0.4, 0.4);
  const inward = Math.hypot(x, y) > 200 ? Math.atan2(-y, -x) : -Math.PI / 2;
  const side = rng.next() < 0.5 ? 1 : -1;
  const at = (turn: number) => {
    const a = inward + jitter + turn;
    return { x: x + Math.cos(a) * 340, y: y + Math.sin(a) * 340 };
  };
  const hard = at(side * 1.1);
  const soft = at(-side * 1.1);
  addSite(world, "onslaught", hard.x, hard.y);
  addSite(world, "calm", soft.x, soft.y);
}

/** Extra enemies closing on (cx, cy). Always draws three numbers per spawn, whatever the pool holds. */
function pressure(world: World, s: Site, cx: number, cy: number, times: number): void {
  const rng = world.rng.site;
  s.budget += spawnRate(crowdTime(world)) * times * ruleNow(world, "spawnRate") * DT;
  while (s.budget >= 1) {
    s.budget -= 1;
    const angle = rng.range(0, Math.PI * 2);
    const dist = rng.range(440, 580);
    let kind = pickKind(world.time + KIND_LEAD, rng.next(), world.loadout.stage);
    const x = cx + Math.cos(angle) * dist;
    const y = cy + Math.sin(angle) * dist;
    if (Math.abs(x) > ARENA_HALF || Math.abs(y) > ARENA_HALF) continue;
    if (crowded(world)) continue;
    if (atCap(world, kind)) kind = "drifter";
    const e = addEnemy(world, kind, x, y, hpScale(world.time) * PRESSURE_HP);
    if (!e) continue;
    e.speed *= PRESSURE_SPEED;
    world.events.push("muster", x, y);
  }
}

function startOnslaught(world: World, s: Site): void {
  s.timer = ONSLAUGHT_SECONDS;
  const offset = world.rng.site.range(0, Math.PI * 2);
  const { x, y } = world.player;
  for (let i = 0; i < ONSLAUGHT_BULWARKS; i++) {
    const a = offset + (i / ONSLAUGHT_BULWARKS) * Math.PI * 2;
    const ex = x + Math.cos(a) * 500;
    const ey = y + Math.sin(a) * 500;
    if (Math.abs(ex) > ARENA_HALF || Math.abs(ey) > ARENA_HALF) continue;
    if (addEnemy(world, "bulwark", ex, ey, hpScale(world.time))) world.events.push("muster", ex, ey);
  }
}

function grantShrine(world: World, s: Site): void {
  const p = world.player;
  const cost = shrineCost(world);
  p.hp -= cost;
  rememberHit(world, cost, "shrine price");
  world.events.push("hurt", p.x, p.y, cost, "shrine price");
  grantMythic(world, s.mythic!, s.swap);
  s.dead = true;
}

/** The calm beacon's reward: a repair, or every gem when healing is off. */
function calm(world: World): void {
  const p = world.player;
  if (!world.rules.healDrops) applyPickup(world, "magnet");
  else {
    repair(world, Math.round(p.maxHp * CALM_HEAL));
    world.events.push("collect", p.x, p.y, 0, "heal");
  }
}

/** Choosing one beacon puts the other out. */
function chooseBeacon(world: World, s: Site): void {
  for (let i = 0; i < world.sites.count; i++) {
    const other = world.sites.items[i];
    if (other !== s && (other.kind === "calm" || other.kind === "onslaught")) other.dead = true;
  }
  if (s.kind === "onslaught") startOnslaught(world, s);
  else {
    s.dead = true;
    calm(world);
  }
}

function complete(world: World, s: Site): void {
  world.events.push("siteDone", s.x, s.y, 0, s.kind);
  switch (s.kind) {
    case "shrine":
      grantShrine(world, s);
      break;
    case "zone":
      dropChest(world, s.x, s.y);
      s.dead = true;
      break;
    case "calm":
    case "onslaught":
      chooseBeacon(world, s);
  }
}

/** A chosen onslaught: it follows the player until it is over. */
function runOnslaught(world: World, s: Site): void {
  const p = world.player;
  s.timer -= DT;
  pressure(world, s, p.x, p.y, ONSLAUGHT_PRESSURE);
  if (s.timer > 0) return;
  s.dead = true;
  world.events.push("siteDone", p.x, p.y, 0, "cache");
  dropChest(world, p.x, p.y, true);
}

/**
 * A level-up can hand out the mythic a shrine was holding. It then offers another, or goes
 * out when none is left. False if it went out.
 */
function restock(world: World, s: Site): boolean {
  if (s.kind !== "shrine") return true;
  if (!usefulMythics(world).includes(s.mythic!)) s.mythic = freeMythic(world);
  if (!s.mythic) s.dead = true;
  nameSwap(world, s);
  return !s.dead;
}

/** A tick spent inside, counting towards taking the site. */
function advance(world: World, s: Site): void {
  if (s.progress === 0) world.events.push("siteStart", s.x, s.y, 0, s.kind);
  s.progress += DT;
  if (s.kind === "zone") {
    const ramp = s.progress / s.need;
    pressure(world, s, s.x, s.y, ZONE_PRESSURE_START + (ZONE_PRESSURE_END - ZONE_PRESSURE_START) * ramp);
  }
  // Rounding must not cost an extra tick.
  if (s.progress >= s.need - DT / 2) complete(world, s);
}

/** A tick without progress. A site only ages while the player is elsewhere. */
function lapse(world: World, s: Site, inside: boolean): void {
  s.progress = s.kind === "zone" ? Math.max(0, s.progress - DT * ZONE_DRAIN) : 0;
  if (inside) return;
  s.life -= DT;
  if (s.life <= 0) {
    s.dead = true;
    world.events.push("siteGone", s.x, s.y, 0, s.kind);
  }
}

function updateSite(world: World, s: Site): void {
  if (s.timer > 0) {
    runOnslaught(world, s);
    return;
  }
  if (!restock(world, s)) return;
  const p = world.player;
  const inside = !airborne(world) && (p.x - s.x) ** 2 + (p.y - s.y) ** 2 < s.radius ** 2;
  if (inside && (s.kind !== "shrine" || canTakeShrine(world))) advance(world, s);
  else lapse(world, s, inside);
}

const OPENERS = { shrine: openShrine, zone: openZone, split: openSplit };

/** The tick of the event after the one that just came. */
function nextSite(world: World): number {
  const { rng, siteSchedule, tick, endless } = world;
  if (endless) return tick + Math.round((ENDLESS_EVERY + rng.site.range(-JITTER, JITTER)) / DT);
  const schedule = scheduleFor(world.loadout);
  return siteSchedule.count < schedule.length ? siteTick(rng.site, siteSchedule.count, schedule) : siteSchedule.next;
}

/** Opens the next scheduled site once its time comes. */
function openScheduled(world: World): void {
  const schedule = world.siteSchedule;
  if ((!world.endless && !sitesLeft(world)) || world.tick < schedule.next) return;
  // Far past its time (a jump ahead): skip it.
  if (world.tick - schedule.next < 1 / DT) {
    const events = scheduleFor(world.loadout);
    // Endless goes round the usual events, as if the extra one had never been.
    const index = world.endless
      ? (schedule.count - (events.length - SITE_SCHEDULE.length)) % SITE_SCHEDULE.length
      : schedule.count;
    OPENERS[events[index].kind](world);
  }
  schedule.count++;
  schedule.next = nextSite(world);
}

export function updateSites(world: World): void {
  const { sites } = world;
  if (world.bossSpawned || world.time >= bossDue(world) - CUTOFF_LEAD) {
    sites.clear();
    return;
  }
  openScheduled(world);
  for (let i = 0; i < sites.count; i++) {
    if (!sites.items[i].dead) updateSite(world, sites.items[i]);
  }
  for (let i = sites.count - 1; i >= 0; i--) if (sites.items[i].dead) sites.release(i);
}
