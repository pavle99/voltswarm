import { MAX_EVENTS } from "./constants.ts";

/** Things that happened in the simulation, for rendering and audio to react to. */
export type EventType =
  | "arc" // lightning segment from (x, y) to (x2, y2)
  | "beam" // lance shot from (x, y) to (x2, y2); value = half width
  | "fire" // weapon triggered at (x, y); kind = weapon id
  | "hit" // enemy damaged; value = damage, kind = enemy kind
  | "crit" // the same, for a critical hit (sent instead of 'hit'); x2 = how many times it crit
  | "kill" // enemy died; kind = enemy kind
  | "hurt" // player damaged; value = damage, kind = what did it
  | "pickup" // gem collected; value = xp
  | "leech" // Leech repaired a player low on health, at (x, y); value = HP
  | "levelup"
  | "choose" // upgrade picked
  | "bossShield" // the boss at (x, y) raised a shield
  | "evolve" // a weapon evolved; kind = evolution id
  | "bossRage" // the boss at (x, y) fights on alone after the one it came with fell
  | "bossSpawn"
  | "bossWindup" // boss starts telegraphing
  | "bossAttack"
  | "death" // player died
  | "drop" // a pickup appeared; kind = pickup kind
  | "collect" // a pickup was collected at (x, y); kind = pickup kind
  | "blast" // a mythic explosion at (x, y); value = radius, kind = mythic id
  | "mythicOffer" // a choice of Mythics opened
  | "modOffer" // a choice of weapon mods opened
  | "boonOffer" // a choice of endless upgrades opened
  | "mythic" // one was taken; kind = mythic id
  | "revive" // the Phoenix Core went off
  | "dash" // the Space ability, from (x, y) towards (x2, y2); kind = ship id
  | "land" // a leap came down at (x, y); value = radius
  | "shockwave" // Magnet's pulse around (x, y); value = radius
  | "elite" // an elite arrived; kind = enemy kind, value = its types (affixCodes)
  | "unlock" // the elite at (x, y) can be destroyed from now on
  | "eliteDown" // a chest dropped at (x, y); value = the fallen elite's types, 0 for other chests
  | "chest" // the chest at (x, y) was opened
  | "spit" // a spitter fired from (x, y)
  | "block" // a Grinder blade destroyed an enemy shot at (x, y)
  | "swarm" // a swarm event was announced; kind = swarm kind
  | "warp" // a blinker teleported from (x, y) to (x2, y2)
  | "fuse" // a burster lit up at (x, y)
  | "burst" // it exploded; value = radius
  | "pull" // a siphon started dragging from (x, y)
  | "cleave" // one spoke of the Rift boss's strike from (x, y) to (x2, y2); value = half width
  | "collapse" // one of its circles went off at (x, y); value = radius
  | "charge" // a circuit started charging, heard at (x, y); value = 1 for the boss's checkerboard
  | "discharge" // the plate around (x, y) went off
  | "vent" // a dynamo let go of its shots at (x, y)
  | "wire" // a pylon's wire from (x, y) to (x2, y2) went live
  | "stoke" // a stoker at (x, y) charged the plate around (x2, y2)
  | "arms" // the Foundry boss's arms went live around (x, y)
  | "site" // a map event appeared at (x, y); kind = site kind
  | "siteStart" // the player began holding it
  | "siteDone" // it was taken, or an onslaught survived
  | "siteGone" // it faded unused
  | "muster" // a site called in an enemy at (x, y)
  | "miniWarn" // the mini-boss is on its way
  | "miniSpawn" // it arrived at (x, y)
  | "miniWindup" // it started telegraphing; kind = its phase
  | "miniStrike" // an attack let go at (x, y); value = radius, kind = saws, noose, pounce or slam
  | "miniGone" // it left unbeaten from (x, y); value = radius
  | "zap" // Spark dashed through an enemy: from (x, y) to it at (x2, y2)
  | "nearMiss" // something passed Wisp close by at (x, y)
  | "veilUp" // Wisp's veil is ready
  | "veil" // it took a hit
  | "quake" // Bastion's quake around (x, y); value = radius
  | "decoy" // Mirage left one at (x, y)
  | "decoyBurst" // it exploded; value = radius
  | "reactorReady" // a reactor at (x, y) is full
  | "reactorArm" // its fuse was lit; value = blast radius
  | "reactorBlast" // it blew up; value = radius
  | "win";

export interface GameEvent {
  type: EventType;
  x: number;
  y: number;
  x2: number;
  y2: number;
  value: number;
  kind: string;
}

export class EventQueue {
  readonly items: GameEvent[] = Array.from({ length: MAX_EVENTS }, () => ({
    type: "hit",
    x: 0,
    y: 0,
    x2: 0,
    y2: 0,
    value: 0,
    kind: "",
  }));
  count = 0;

  /** Drops the event when full: these are cosmetic, never gameplay state. */
  push(type: EventType, x = 0, y = 0, value = 0, kind = "", x2 = 0, y2 = 0): void {
    if (this.count >= MAX_EVENTS) return;
    const e = this.items[this.count++];
    e.type = type;
    e.x = x;
    e.y = y;
    e.x2 = x2;
    e.y2 = y2;
    e.value = value;
    e.kind = kind;
  }

  clear(): void {
    this.count = 0;
  }
}
