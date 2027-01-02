import { CLEAVE_HALF_WIDTH, cleaveSpokes, COLLAPSE_RADIUS } from "../../src/sim/bosses/sunderer.ts";
/**
 * A player stand-in for headless runs. It steers away from whatever is about to hurt, drifts
 * towards loot, and takes upgrades by a fixed preference. It is much worse than a person at
 * reading a crowd, so compare its results with each other, not with your own.
 */
import { ARENA_HALF, DT, SHRINE_SLOT, WEAPON_SLOTS } from "../../src/sim/constants.ts";
import { dashCooldown } from "../../src/sim/dash.ts";
import { ROLL_BOOST } from "../../src/sim/enemies/kin.ts";
import { burstRadius, FUSE_SECONDS } from "../../src/sim/enemies/rift.ts";
import type { ModId } from "../../src/sim/mods/info.ts";
import { SIEGE } from "../../src/sim/mythics/tuning.ts";
import { canTakeShrine } from "../../src/sim/sites.ts";
import type {
  Enemy,
  EnemyKind,
  EvolutionId,
  Input,
  MythicId,
  Offer,
  PassiveId,
  Site,
  WeaponId,
  World,
} from "../../src/sim/types.ts";
import { amplifyBonus } from "../../src/sim/upgrades/amplify.ts";
import { EVOLUTION_PASSIVE, EVOLUTIONS, formsOf } from "../../src/sim/upgrades/evolutions.ts";
import { shrineAdds } from "../../src/sim/upgrades/mythic-offer.ts";
import { eliteDanger, lookAtElites } from "./elite-bot.ts";
import { foundryDanger, lookAtFoundry } from "./foundry-bot.ts";
import { lookAtReaver, reaverDanger, reaverOutOfReach } from "./reaver-bot.ts";
import { canSee } from "./sight.ts";
import { aroundCover, endsAt, offerReactors, terrainDanger } from "./terrain-bot.ts";
import { attack, boldness, traitPull } from "./trait-bot.ts";

export interface BotOptions {
  /** Forms to aim for, one per weapon at most. Others get one of the two at random per seed. */
  evolve: readonly EvolutionId[];
  /** Whether to go for shrines, zones and the split. */
  events: boolean;
  /** Mythics to take whenever they come up. Others are picked at random per seed. */
  mythics?: readonly MythicId[];
  /** Weapons to leave unevolved: their passive is only taken when nothing else is offered. */
  plain?: readonly WeaponId[];
}

/** Ticks between decisions. */
export const THINK_EVERY = 6;
/** Only enemies this close can matter before the next decision or two. */
const SIGHT = 260;
const HEADINGS = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2;
  return { x: Math.cos(a), y: Math.sin(a) };
});
const MOVES = [{ x: 0, y: 0 }, ...HEADINGS];
/** Seconds ahead at which a move is judged. */
const HORIZONS = [0.15, 0.35, 0.6];

const near: Enemy[] = [];

/** Distance from a point to the ray that starts at (x, y) along the unit (dx, dy). */
function fromRay(px: number, py: number, x: number, y: number, dx: number, dy: number, length: number): number {
  const along = Math.min(length, Math.max(0, (px - x) * dx + (py - y) * dy));
  return Math.hypot(px - x - dx * along, py - y - dy * along);
}

/** How far along its line a lunge can hurt. The default covers a Dart's and leaves room to spare. */
const LUNGE_REACH: Partial<Record<EnemyKind, number>> = { skitter: 220, burrower: 170 };

/** What an enemy's telegraphed attack adds at (x, y), `d` away from it, for a player of radius `r`. */
function attackDanger(e: Enemy, x: number, y: number, d: number, r: number): number {
  if (e.phase === "windup" || e.phase === "lunge")
    return fromRay(x, y, e.x, e.y, e.dirX, e.dirY, LUNGE_REACH[e.kind] ?? 320) < e.radius + r + 15 ? 25 : 0;
  if (e.phase === "fuse" && d < burstRadius(e) + r + 10) return 40 * Math.max(0.2, 1 - e.phaseT / FUSE_SECONDS);
  return 0;
}

// The helpers below add to the running total instead of returning their own share: another order
// of additions would round differently, and the bot would make other decisions.
function addEnemy(total: number, e: Enemy, x: number, y: number, t: number, r: number): number {
  const d = Math.hypot(x - e.x, y - e.y) || 1;
  // Enemies keep coming while we move.
  const pace = e.phase === "roll" ? ROLL_BOOST : e.phase === "chase" ? 1 : 0;
  const gap = d - e.radius - r - e.speed * pace * t;
  const contact = total + (e.damage * 40) / (Math.max(gap, 2) + 12) ** 1.6;
  return contact + attackDanger(e, x, y, d, r);
}

function addShots(total: number, world: World, x: number, y: number, t: number): number {
  const r = world.player.radius;
  const { shots } = world;
  for (let i = 0; i < shots.count; i++) {
    const s = shots.items[i];
    const d = Math.hypot(x - s.x - s.vx * t, y - s.y - s.vy * t);
    if (d < s.radius + r + 30) total += (s.damage * (s.radius + r + 30 - d)) / 10;
  }
  return total;
}

function addCleave(total: number, boss: Enemy, x: number, y: number, r: number): number {
  const spokes = cleaveSpokes(boss);
  const base = Math.atan2(boss.dirY, boss.dirX);
  for (let i = 0; i < spokes; i++) {
    const a = base + (i / spokes) * Math.PI * 2;
    if (fromRay(x, y, boss.x, boss.y, Math.cos(a), Math.sin(a), 1400) < CLEAVE_HALF_WIDTH + r + 14) total += 50;
  }
  return total;
}

function addBossAttack(total: number, boss: Enemy, x: number, y: number, r: number): number {
  if (boss.phase === "chargeWindup" || boss.phase === "charge")
    return total + (fromRay(x, y, boss.x, boss.y, boss.dirX, boss.dirY, 900) < boss.radius + r + 30 ? 60 : 0);
  if (boss.phase === "cleaveWindup" || boss.phase === "cleaveEcho") return addCleave(total, boss, x, y, r);
  // Here (dirX, dirY) is the circle's centre.
  if (boss.phase === "collapse" && Math.hypot(x - boss.dirX, y - boss.dirY) < COLLAPSE_RADIUS + r + 12)
    return total + 50;
  return total;
}

function addBoss(total: number, world: World, x: number, y: number): number {
  const r = world.player.radius;
  for (const boss of world.bosses) {
    const d = Math.hypot(x - boss.x, y - boss.y);
    if (d < boss.radius + r + 90) total += (boss.radius + r + 90 - d) / 2;
    total = addBossAttack(total, boss, x, y, r);
  }
  return total;
}

/** How bad it is to be at (x, y) in `t` seconds. */
function danger(world: World, x: number, y: number, t: number): number {
  const r = world.player.radius;
  let total = 0;
  for (const e of near) total = addEnemy(total, e, x, y, t, r);
  total = addShots(total, world, x, y, t);
  total = addBoss(total, world, x, y);
  total += reaverDanger(world, x, y, t);
  total += eliteDanger(world, x, y);
  total += terrainDanger(world, x, y);
  if (world.floor) total += foundryDanger(world, x, y, t);
  const wall = ARENA_HALF - 130 - Math.max(Math.abs(x), Math.abs(y));
  if (wall < 0) total += -wall / 6;
  return total;
}

interface Goal {
  x: number;
  y: number;
  pull: number;
}

/** Puts a spot forward as the one to walk to. */
type Offering = (x: number, y: number, pull: number) => void;

function offerPickups(world: World, offer: Offering): void {
  const { player: p, pickups } = world;
  for (let i = 0; i < pickups.count; i++) {
    const item = pickups.items[i];
    const hurt = p.hp < p.maxHp * 0.75;
    if (item.kind !== "heal" || hurt || p.shield === 0) offer(item.x, item.y, item.kind === "heal" && hurt ? 7 : 3);
  }
}

/** Whether a shrine's Mythic is one the bot would rather have than the one it replaces. */
function wantsMythic(world: World, { mythic }: Site, options: BotOptions): boolean {
  const old = world.mythics[SHRINE_SLOT];
  return !old || mythicRank(world, mythic!, options) > mythicRank(world, old, options);
}

function wantsSite(world: World, site: Site, options: BotOptions): boolean {
  const p = world.player;
  if (site.kind === "shrine") return canTakeShrine(world) && p.hp > p.maxHp * 0.6 && wantsMythic(world, site, options);
  if (site.kind === "calm") return p.hp < p.maxHp * 0.5;
  return p.hp > p.maxHp * 0.5;
}

function offerSites(world: World, options: BotOptions, offer: Offering): void {
  const { sites } = world;
  for (let i = 0; i < sites.count; i++) {
    const s = sites.items[i];
    // A Mythic on top is worth a longer way than one in place of another.
    if (wantsSite(world, s, options)) offer(s.x, s.y, s.kind === "shrine" && shrineAdds(world) ? 18 : 9);
  }
}

/** Weapons only reach so far: keep a boss in range. */
function offerBoss(world: World, offer: Offering): void {
  const { player: p, bosses } = world;
  const far = (b: Enemy): boolean => Math.hypot(b.x - p.x, b.y - p.y) > 260;
  if (bosses.every(far)) for (const boss of bosses) offer(boss.x, boss.y, 20);
}

/** The one spot worth walking to right now, and how much it is worth. */
function goal(world: World, options: BotOptions): Goal | null {
  const { player: p, chests, gems } = world;
  let best: Goal | null = null;
  let score = 0;
  const offer: Offering = (x, y, pull) => {
    const s = pull / (300 + Math.hypot(x - p.x, y - p.y));
    if (s > score) {
      score = s;
      best = { x, y, pull };
    }
  };
  for (let i = 0; i < chests.count; i++) offer(chests.items[i].x, chests.items[i].y, 6);
  offerPickups(world, offer);
  // A thinned sample is enough to find where the experience lies.
  for (let i = 0; i < gems.count; i += 1 + Math.floor(gems.count / 40)) offer(gems.items[i].x, gems.items[i].y, 2);
  if (options.events) offerSites(world, options, offer);
  offerBoss(world, offer);
  offerReactors(world, offer);
  const reaver = reaverOutOfReach(world);
  if (reaver) offer(reaver.x, reaver.y, 14);
  return best && aroundCover(world, best);
}

/** Collects the enemies close enough to matter. */
function lookAround(world: World): void {
  const { player: p, enemies } = world;
  near.length = 0;
  for (let i = 0; i < enemies.count; i++) {
    const e = enemies.items[i];
    if (e.kind === "boss" || e.dead || Math.abs(e.x - p.x) >= SIGHT || Math.abs(e.y - p.y) >= SIGHT) continue;
    // A warning shows in the dark too, so an enemy that gives one is reacted to all the same.
    if (e.phase !== "chase" || canSee(world, e)) near.push(e);
  }
  lookAtFoundry(world);
  lookAtReaver(world);
  lookAtElites(world);
}

/** Danger of holding a move, summed over the horizons. */
function riskOf(world: World, move: { x: number; y: number }): number {
  const { player: p, stats } = world;
  let risk = 0;
  for (const t of HORIZONS) {
    const at = endsAt(world, p.x + move.x * stats.moveSpeed * t, p.y + move.y * stats.moveSpeed * t);
    risk += danger(world, at.x, at.y, t);
  }
  return risk;
}

/** What a move is worth for getting to the goal. */
function pullOf(target: Goal, move: (typeof MOVES)[number], p: World["player"]): number {
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const d = Math.hypot(dx, dy) || 1;
  // Standing on the goal is the point of a site; otherwise reward heading there.
  if (d < 30) return move === MOVES[0] ? target.pull : 0;
  return (target.pull * (move.x * dx + move.y * dy)) / d;
}

/** What a move is worth for keeping a Siege Core charged: more the further it has climbed. */
function siegePull(world: World, move: (typeof MOVES)[number]): number {
  if (!world.mythics.includes("siege")) return 0;
  const { player: p, stats, mythicState } = world;
  const { siege } = mythicState;
  const ahead = stats.moveSpeed * 0.35;
  const gap = Math.hypot(p.x + move.x * ahead - siege.x, p.y + move.y * ahead - siege.y);
  return gap < SIEGE.radius ? 1 + 2 * siege.charge : 0;
}

/** How much danger is worth an escape. Slipstream makes the ability a weapon, so it goes out more freely. */
const dashAt = (world: World): number => (world.mythics.includes("slipstream") ? 18 : 30);

export function steer(world: World, options: BotOptions): Input {
  const { player: p } = world;
  lookAround(world);
  const target = goal(world, options);
  let best = MOVES[0];
  let bestScore = Infinity;
  let bestDanger = 0;
  const caution = boldness(world);
  for (const move of MOVES) {
    const risk = riskOf(world, move);
    let score = risk * caution;
    if (target) score -= pullOf(target, move, p);
    score -= siegePull(world, move);
    score -= traitPull(world, move, near);
    // Keep going the same way when nothing else matters, so it does not jitter.
    score -= 0.2 * (move.x * p.faceX + move.y * p.faceY);
    if (score < bestScore) {
      best = move;
      bestScore = score;
      bestDanger = risk;
    }
  }
  const ready = world.dash.cooldown <= DT && dashCooldown(world) > 0;
  if (ready && bestDanger > dashAt(world)) return { x: best.x, y: best.y, dash: true };
  const strike = ready ? attack(world, MOVES, near, (x, y) => danger(world, x, y, 0.3)) : null;
  const move = strike ?? best;
  return { x: move.x, y: move.y, dash: strike !== null };
}

/** The weapon the run is built around: the first wanted form's, else the one it started with. */
function mainWeapon(world: World, options: BotOptions): WeaponId {
  return options.evolve.length > 0 ? EVOLUTIONS[options.evolve[0]].weapon : world.loadout.weapon;
}

const PASSIVES: Record<PassiveId, number> = {
  overcharge: 50,
  capacitor: 45,
  splitter: 44,
  plating: 40,
  // Only above Fortune: taken higher, it fills slots that damage and evolutions need.
  regenerator: 29,
  thrusters: 36,
  breaker: 34,
  magnet: 32,
  targeting: 30,
  fortune: 28,
};

/** Both of a weapon's forms come up together: take the wanted one, else let the seed pick. */
function formRank(world: World, id: EvolutionId, options: BotOptions): number {
  const { weapon } = EVOLUTIONS[id];
  const wanted = options.evolve.find((e) => EVOLUTIONS[e].weapon === weapon);
  if (wanted) return wanted === id ? 1000 : 900;
  const forms = formsOf(world.loadout, weapon);
  const liked = forms[world.seed.charCodeAt(world.seed.length - 1) % forms.length];
  return id === liked ? 1000 : 900;
}

/** The other weapons with a wanted form, and their passives, come before the rest. */
const wanted = (options: BotOptions): WeaponId[] => options.evolve.map((id) => EVOLUTIONS[id].weapon);

function weaponRank(world: World, offer: Offer, main: WeaponId, options: BotOptions): number {
  if (offer.id === main) return 200;
  if (wanted(options).includes(offer.id as WeaponId)) return 190;
  // A second weapon early, then finish what we have.
  if (!offer.isNew) return 60;
  return world.weapons.length < WEAPON_SLOTS ? 70 : 10;
}

function passiveRank(offer: Offer, main: WeaponId, options: BotOptions): number {
  const id = offer.id as PassiveId;
  if (options.plain?.some((w) => id === EVOLUTION_PASSIVE[w])) return -1;
  // The first level of a main weapon's matching passive unlocks its evolution.
  if (offer.isNew && id === EVOLUTION_PASSIVE[main]) return 180;
  if (offer.isNew && wanted(options).some((w) => id === EVOLUTION_PASSIVE[w])) return 170;
  return PASSIVES[id];
}

/** Below any real upgrade; the main weapon's first, unless another is much rarer. */
const amplifyRank = (offer: Offer, main: WeaponId): number =>
  1 + 10 * amplifyBonus(offer.rarity) * (offer.id === main ? 2 : 1);

/** Wanted ones first, then in an order the seed decides. */
function mythicRank(world: World, id: MythicId, options: BotOptions): number {
  if (options.mythics?.includes(id)) return 600;
  let hash = 7;
  for (const c of `${id}${world.seed}${id}`) hash = (hash * 31 + c.charCodeAt(0)) % 1_000_003;
  return 500 + (hash % 100) / 100;
}

/** What the bot thinks each mod is worth. */
const MOD_WORTH: Record<ModId, number> = {
  fracture: 1,
  cinders: 1,
  cull: 0.95,
  chill: 0.9,
  leech: 0.9,
  echo: 0.9,
  overload: 0.85,
  opener: 0.8,
  salvage: 0.9,
  splinter: 0.8,
  repulsor: 0.75,
  grounding: 0.9,
  parry: 0.7,
  harvest: 0.75,
  afterglow: 0.95,
  rekindle: 0.85,
  lodestone: 0.9,
  payload: 0.95,
  keg: 0.95,
};

/** A good mod on the weapon doing the most work. */
function modRank(world: World, offer: Offer): number {
  const total = world.weapons.reduce((sum, w) => sum + (world.damageBy[w.id] ?? 0), 0);
  const share = (world.damageBy[offer.weapon!] ?? 0) / Math.max(1, total);
  return MOD_WORTH[offer.id as ModId] * (0.6 + share);
}

/** The endless cards that keep the ship alive. */
const TOUGH = new Set<string>(["bulkhead", "dampers", "plating", "regenerator"]);

function rank(world: World, offer: Offer, options: BotOptions): number {
  const main = mainWeapon(world, options);
  switch (offer.kind) {
    case "evolution":
      return formRank(world, offer.id as EvolutionId, options);
    case "mythic":
      return mythicRank(world, offer.id as MythicId, options);
    case "weapon":
      return weaponRank(world, offer, main, options);
    case "passive":
      return passiveRank(offer, main, options);
    case "amplify":
      return amplifyRank(offer, main);
    case "mod":
      return modRank(world, offer);
    default:
      // In endless a player who can choose toughness does.
      return world.endless && TOUGH.has(offer.id) ? 300 : 0;
  }
}

/** Index of the card to take. */
export function chooseCard(world: World, offers: readonly Offer[], options: BotOptions): number {
  let best = 0;
  for (let i = 1; i < offers.length; i++)
    if (rank(world, offers[i], options) > rank(world, offers[best], options)) best = i;
  return best;
}
