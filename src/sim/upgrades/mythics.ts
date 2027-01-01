/** Mythic upgrades: one of each per run, and each changes how the run plays. */
import { damageEnemy } from "../combat.ts";
import { CHAIN_SHARE } from "../constants.ts";
import { updateEntangle } from "../mythics/entangle.ts";
import { updateHalo } from "../mythics/halo.ts";
import { updateSiege } from "../mythics/siege.ts";
import { updateRifts } from "../mythics/slipstream.ts";
import { ENTANGLE, HALO, HORIZON, REACTOR, REDLINE, SIEGE, TWIN } from "../mythics/tuning.ts";
import { updateVolley } from "../mythics/volley.ts";
import type { MythicId, World } from "../types.ts";

const percent = (share: number): string => `${Math.round(100 * share)}%`;

export const MYTHIC_INFO: Record<MythicId, { name: string; description: string }> = {
  chain: {
    name: "Chain Reaction",
    description: `Destroyed enemies explode for ${percent(CHAIN_SHARE)} of their max HP, and those kills explode too.`,
  },
  conductor: { name: "Conductor", description: "Critical hits arc lightning to two more enemies." },
  phoenix: {
    name: "Phoenix Core",
    description:
      "Rise from destruction at full HP and blast the swarm. That burns it out, and you choose another Mythic in its place.",
  },
  twin: {
    name: "Twin Core",
    description: `${TWIN.projectiles} more Arc jumps, Orbit blades, Pulse rings, Lance beams, Wake sparks, mines, drones and harpoons, and +${percent(TWIN.damage)} damage.`,
  },
  reactor: { name: "Glass Reactor", description: `${REACTOR.damage}× damage, but half your max HP.` },
  volley: {
    name: "Gem Volley",
    description: "Every gem you collect fires a bolt at the nearest enemy. Bigger gems fire more.",
  },
  redline: {
    name: "Redline",
    description: `Weapons fire ${percent(REDLINE.base)} faster, and up to ${percent(REDLINE.missing)} more the lower your HP is.`,
  },
  slipstream: {
    name: "Slipstream",
    description:
      "Your ship ability recharges twice as fast and leaves a rift that burns and slows. Move speed makes it stronger.",
  },
  horizon: {
    name: "Event Horizon",
    description: `+${percent(HORIZON.damage)} damage to enemies close to you, but you move ${percent(1 - HORIZON.speed)} slower.`,
  },
  siege: {
    name: "Siege Core",
    description: `Stay inside the circle and your damage climbs to +${percent(SIEGE.damage)} over ${SIEGE.seconds} seconds. Leaving starts a new circle.`,
  },
  halo: {
    name: "Shard Halo",
    description: `Every ${HALO.kills} kills add a shard that circles you. It explodes on the first enemy or shot it touches.`,
  },
  entangle: {
    name: "Entangle",
    description: `Critical hits slow enemies. Slowed or hooked enemies pass ${percent(ENTANGLE.share)} of every hit to another one nearby.`,
  },
};

export const MYTHIC_IDS = Object.keys(MYTHIC_INFO) as MythicId[];

const SPARK_RANGE = 170;
const SPARK_TARGETS = 2;
const PHOENIX_RADIUS = 420;
const PHOENIX_DAMAGE = 400;

/** Saves the player from a killing blow, once. The blast and the choice of its successor follow at the end of the tick. */
export function tryRevive(world: World): boolean {
  if (world.phoenixSpent || !world.mythics.includes("phoenix")) return false;
  const p = world.player;
  world.phoenixSpent = true;
  world.rebirthSlot = world.mythics.indexOf("phoenix");
  world.mythics[world.rebirthSlot] = null;
  world.rebirth = true;
  p.hp = p.maxHp;
  p.invuln = 2.5;
  world.blasts.push({ x: p.x, y: p.y, radius: PHOENIX_RADIUS, damage: PHOENIX_DAMAGE, source: "phoenix" });
  world.events.push("revive", p.x, p.y);
  return true;
}

function landBlast(world: World, b: World["blasts"][number]): void {
  const { grid, enemies, bosses } = world;
  world.events.push("blast", b.x, b.y, b.radius, b.source);
  const n = grid.query(b.x, b.y, b.radius);
  for (let k = 0; k < n; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.kind !== "boss" && !e.dead && Math.hypot(e.x - b.x, e.y - b.y) <= b.radius + e.radius) {
      damageEnemy(world, e, b.damage, b.source, 0, 0, false);
    }
  }
  for (const boss of bosses) {
    if (!boss.dead && Math.hypot(boss.x - b.x, boss.y - b.y) <= b.radius + boss.radius)
      damageEnemy(world, boss, b.damage, b.source, 0, 0, false);
  }
}

function arcSpark(world: World, s: World["sparks"][number]): void {
  const { grid, enemies } = world;
  const n = grid.query(s.x, s.y, SPARK_RANGE);
  let left = SPARK_TARGETS;
  for (let k = 0; k < n && left > 0; k++) {
    const e = enemies.items[grid.found[k]];
    if (e.dead || e.id === s.from || Math.hypot(e.x - s.x, e.y - s.y) > SPARK_RANGE) continue;
    left--;
    world.events.push("arc", s.x, s.y, 0, "arc", e.x, e.y);
    damageEnemy(world, e, s.damage, "conductor", 0, 0, false);
  }
}

/**
 * Lands the explosions and arcs queued this tick. They wait until now because hits happen
 * while a weapon is still walking the grid's query results, which a new query would overwrite.
 */
export function updateMythics(world: World): void {
  const { blasts, sparks, mythics } = world;
  if (mythics.includes("siege")) updateSiege(world);
  if (mythics.includes("halo")) updateHalo(world);
  updateVolley(world);
  updateRifts(world);
  // Both lists can grow while being walked; each enemy dies only once, so it ends.
  for (let i = 0; i < blasts.length; i++) landBlast(world, blasts[i]);
  blasts.length = 0;

  for (const s of sparks) arcSpark(world, s);
  sparks.length = 0;
  updateEntangle(world);
}
