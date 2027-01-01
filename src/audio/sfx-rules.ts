import type { SoundRule } from "./limiter.ts";

/** Sound ids and their limits. No Web Audio here, so tests can load it in Node. */
export const SFX = {
  fireArc: 0,
  fireOrbit: 1,
  firePulse: 2,
  hit: 3,
  kill: 4,
  pickup: 5,
  hurt: 6,
  choose: 7,
  levelup: 8,
  bossSpawn: 9,
  bossWindup: 10,
  bossAttack: 11,
  death: 12,
  win: 13,
  drop: 14,
  collectHeal: 15,
  collectMagnet: 16,
  collectSurge: 17,
  collectBomb: 18,
  collectStasis: 19,
  fireLance: 20,
  crit: 21,
  dash: 22,
  blink: 23,
  leap: 24,
  land: 25,
  spit: 26,
  swarm: 27,
  warp: 28,
  fuse: 29,
  burst: 30,
  pull: 31,
  cleave: 32,
  collapse: 33,
  bossWarning: 34,
  bossEnter: 35,
  bossPhase: 36,
  site: 37,
  siteStart: 38,
  siteDone: 39,
  sizzle: 40,
  scorch: 41,
  mineDrop: 42,
  mineBlast: 43,
  droneLaunch: 44,
  droneBite: 45,
  harpoonThrow: 46,
  harpoonBite: 47,
  volley: 48,
  siegeFull: 49,
  shardBreak: 50,
  thread: 51,
  mythicOffer: 52,
  mythic: 53,
  charge: 54,
  discharge: 55,
  vent: 56,
  wire: 57,
  stoke: 58,
  arms: 59,
  reaverWarn: 60,
  reaverEnter: 61,
  reaverWindup: 62,
  reaverSaws: 63,
  reaverWire: 64,
  reaverLeap: 65,
  reaverSlam: 66,
  reaverDown: 67,
  reaverGone: 68,
  zap: 69,
  veilUp: 70,
  veilBreak: 71,
  quake: 72,
  magnetPulse: 73,
  decoy: 74,
  decoyBurst: 75,
} as const;

export type SfxId = (typeof SFX)[keyof typeof SFX];

// Indexed by SfxId.
export const SFX_RULES: readonly SoundRule[] = [
  { interval: 0.09, duration: 0.14, priority: 0 }, // fireArc
  { interval: 0.18, duration: 0.2, priority: 0 }, // fireOrbit
  { interval: 0.15, duration: 0.32, priority: 0 }, // firePulse
  { interval: 0.05, duration: 0.06, priority: 0 }, // hit
  { interval: 0.045, duration: 0.18, priority: 0 }, // kill
  { interval: 0.055, duration: 0.12, priority: 0 }, // pickup
  { interval: 0.18, duration: 0.28, priority: 1 }, // hurt
  { interval: 0.1, duration: 0.3, priority: 1 }, // choose
  { interval: 0.3, duration: 0.7, priority: 2 }, // levelup
  { interval: 1, duration: 1.6, priority: 2 }, // bossSpawn
  { interval: 0.3, duration: 0.7, priority: 2 }, // bossWindup
  { interval: 0.2, duration: 0.6, priority: 2 }, // bossAttack
  { interval: 1, duration: 1.6, priority: 2 }, // death
  { interval: 1, duration: 1.8, priority: 2 }, // win
  // Priority above 0 keeps these clear of the voices hits and kills can fill.
  { interval: 0.15, duration: 0.6, priority: 1 }, // drop
  { interval: 0.1, duration: 0.6, priority: 2 }, // collectHeal
  { interval: 0.1, duration: 0.7, priority: 2 }, // collectMagnet
  { interval: 0.1, duration: 0.7, priority: 2 }, // collectSurge
  { interval: 0.1, duration: 1.5, priority: 2 }, // collectBomb
  { interval: 0.1, duration: 1.3, priority: 2 }, // collectStasis
  { interval: 0.2, duration: 0.3, priority: 0 }, // fireLance
  { interval: 0.08, duration: 0.14, priority: 0 }, // crit
  { interval: 0.2, duration: 0.2, priority: 1 }, // dash
  { interval: 0.2, duration: 0.3, priority: 1 }, // blink
  { interval: 0.2, duration: 0.5, priority: 1 }, // leap
  { interval: 0.2, duration: 0.6, priority: 2 }, // land
  { interval: 0.12, duration: 0.2, priority: 0 }, // spit
  { interval: 1, duration: 1.2, priority: 2 }, // swarm
  { interval: 0.12, duration: 0.2, priority: 0 }, // warp
  { interval: 0.15, duration: 0.6, priority: 1 }, // fuse
  { interval: 0.1, duration: 0.4, priority: 1 }, // burst
  { interval: 0.4, duration: 1.2, priority: 1 }, // pull
  { interval: 0.2, duration: 0.6, priority: 2 }, // cleave
  { interval: 0.2, duration: 0.5, priority: 2 }, // collapse
  { interval: 1, duration: 1.4, priority: 2 }, // bossWarning
  { interval: 1, duration: 1.6, priority: 2 }, // bossEnter
  { interval: 1, duration: 1, priority: 2 }, // bossPhase
  { interval: 0.5, duration: 0.9, priority: 1 }, // site
  { interval: 0.5, duration: 0.7, priority: 1 }, // siteStart
  { interval: 0.2, duration: 0.9, priority: 2 }, // siteDone
  // The trail burns all the time, so it is only heard now and then.
  { interval: 0.35, duration: 0.22, priority: 0 }, // sizzle
  { interval: 0.25, duration: 0.25, priority: 0 }, // scorch
  { interval: 0.2, duration: 0.1, priority: 0 }, // mineDrop
  { interval: 0.12, duration: 0.24, priority: 0 }, // mineBlast
  { interval: 0.25, duration: 0.16, priority: 0 }, // droneLaunch
  { interval: 0.14, duration: 0.12, priority: 0 }, // droneBite
  { interval: 0.2, duration: 0.2, priority: 0 }, // harpoonThrow
  { interval: 0.15, duration: 0.24, priority: 0 }, // harpoonBite
  // A stream of gems fires bolts every tick, so only some are heard.
  { interval: 0.09, duration: 0.06, priority: 0 }, // volley
  { interval: 0.5, duration: 1.1, priority: 1 }, // siegeFull
  { interval: 0.1, duration: 0.25, priority: 0 }, // shardBreak
  { interval: 0.3, duration: 0.14, priority: 0 }, // thread
  { interval: 0.5, duration: 1.9, priority: 2 }, // mythicOffer
  { interval: 0.5, duration: 2.2, priority: 2 }, // mythic
  { interval: 1, duration: 1.9, priority: 1 }, // charge
  // One event for every plate, up to 50 in a tick: the interval lets one through.
  { interval: 0.1, duration: 0.3, priority: 1 }, // discharge
  { interval: 0.15, duration: 0.25, priority: 0 }, // vent
  { interval: 0.2, duration: 0.45, priority: 1 }, // wire
  { interval: 0.2, duration: 0.6, priority: 2 }, // stoke
  { interval: 1, duration: 1.4, priority: 2 }, // arms
  { interval: 1, duration: 1, priority: 2 }, // reaverWarn
  { interval: 1, duration: 1.3, priority: 2 }, // reaverEnter
  { interval: 0.2, duration: 0.6, priority: 2 }, // reaverWindup
  { interval: 0.2, duration: 0.9, priority: 2 }, // reaverSaws
  { interval: 0.3, duration: 1.1, priority: 2 }, // reaverWire
  { interval: 0.2, duration: 0.4, priority: 2 }, // reaverLeap
  { interval: 0.2, duration: 0.6, priority: 2 }, // reaverSlam
  { interval: 0.5, duration: 1.3, priority: 2 }, // reaverDown
  { interval: 0.5, duration: 0.9, priority: 2 }, // reaverGone
  { interval: 0.06, duration: 0.12, priority: 0 }, // zap
  { interval: 0.5, duration: 0.5, priority: 1 }, // veilUp
  { interval: 0.2, duration: 0.5, priority: 2 }, // veilBreak
  { interval: 0.3, duration: 0.6, priority: 1 }, // quake
  { interval: 0.3, duration: 0.45, priority: 1 }, // magnetPulse
  { interval: 0.2, duration: 0.4, priority: 1 }, // decoy
  { interval: 0.2, duration: 0.5, priority: 2 }, // decoyBurst
];

/** `step` is the pickup streak count; `heavy` marks a big enemy's death. */
