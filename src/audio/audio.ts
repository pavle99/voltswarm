/** All game audio, synthesized with the Web Audio API. */
import type { Settings, VolumeKind } from "../settings.ts";
import { breedOf } from "../sim/enemies/breeds.ts";
import type { EventQueue, EventType, GameEvent } from "../sim/events.ts";
import type { EnemyKind, StageId } from "../sim/types.ts";
import { Combo, VoiceLimiter } from "./limiter.ts";
import { Music } from "./music.ts";
import { SFX, SFX_RULES, type SfxId } from "./sfx-rules.ts";
import { playSfx } from "./sfx.ts";

export interface GameAudio {
  /** Call from a user gesture; creates/resumes the AudioContext. Safe to call repeatedly. */
  unlock(): void;
  /** Plays effects for the events queued this frame (does not clear the queue). */
  handle(events: EventQueue): void;
  /** Plays a sound that no sim event stands for. */
  play(id: SfxId): void;
  /** Restarts the loop from the top, in the stage's variation. */
  startMusic(stage: StageId): void;
  stopMusic(): void;
  /** 0..1, how intense the run is: the music adds layers as it rises. */
  setIntensity(value: number): void;
  /** Suspends or resumes everything. Events handled while paused are dropped. */
  setPaused(paused: boolean): void;
  /** 0..1. Mute still silences both. */
  setVolume(kind: VolumeKind, value: number): void;
  /** Returns the new muted state. */
  toggleMute(): boolean;
  readonly muted: boolean;
}

const VOLUME = 0.6;
const SFX_GAIN = 0.8;
/** Squared, so the lower half of a slider isn't still loud. */
const gainFor = (volume: number): number => volume * volume;
const MAX_VOICES = 24;

/** Sounds picked by the event's `kind`; a kind that is not listed is silent. */
type ByKind = Readonly<Record<string, SfxId>>;

const FIRE: ByKind = {
  arc: SFX.fireArc,
  orbit: SFX.fireOrbit,
  pulse: SFX.firePulse,
  lance: SFX.fireLance,
  nova: SFX.land,
  railcharge: SFX.fuse,
  railgun: SFX.cleave,
  wake: SFX.sizzle,
  afterburner: SFX.scorch,
  slipstream: SFX.scorch,
  mines: SFX.mineDrop,
  mineblast: SFX.mineBlast,
  drones: SFX.droneLaunch,
  dronebite: SFX.droneBite,
  harpoon: SFX.harpoonThrow,
  harpoonbite: SFX.harpoonBite,
  volley: SFX.volley,
  siege: SFX.siegeFull,
  // Mastery's third forms and signature mods.
  faraday: SFX.fireArc,
  faradayhit: SFX.zap,
  boomerang: SFX.fireOrbit,
  aftershock: SFX.firePulse,
  prism: SFX.fireLance,
  snare: SFX.burst,
  tripwire: SFX.wire,
  aegis: SFX.droneLaunch,
  aegisram: SFX.droneBite,
  wrecker: SFX.harpoonThrow,
  wreckerhit: SFX.harpoonBite,
  kegblast: SFX.mineBlast,
  payloadblast: SFX.mineBlast,
};

const DASH: ByKind = { spark: SFX.dash, wisp: SFX.blink, bastion: SFX.leap, mirage: SFX.dash };

const COLLECT: ByKind = {
  heal: SFX.collectHeal,
  magnet: SFX.collectMagnet,
  surge: SFX.collectSurge,
  bomb: SFX.collectBomb,
  stasis: SFX.collectStasis,
};

/** Chain Reaction and Phoenix Core stay silent: the kills they cause are heard. */
const BLAST: ByKind = { halo: SFX.shardBreak };

/** The rest are segments of a chain, whose 'fire' event already made the sound. */
const ARC: ByKind = { entangle: SFX.thread };

const REAVER_WINDUP: ByKind = {
  sawWindup: SFX.reaverWindup,
  nooseWindup: SFX.reaverWire,
  pounceWindup: SFX.reaverWindup,
};

const REAVER_STRIKE: ByKind = { saws: SFX.reaverSaws, pounce: SFX.reaverLeap, slam: SFX.reaverSlam };

/** -1 is silent. */
const EVENT_SOUNDS: Readonly<Record<EventType, SfxId | -1 | ByKind>> = {
  fire: FIRE,
  dash: DASH,
  collect: COLLECT,
  siteGone: -1,
  muster: -1,
  beam: -1,
  blast: BLAST,
  arc: ARC,
  hit: SFX.hit,
  block: SFX.hit,
  kill: SFX.kill,
  bossShield: SFX.bossPhase,
  bossRage: SFX.bossPhase,
  revive: SFX.collectBomb,
  elite: SFX.bossWindup,
  eliteDown: SFX.drop,
  unlock: -1,
  chest: SFX.levelup,
  evolve: SFX.levelup,
  mythicOffer: SFX.mythicOffer,
  modOffer: SFX.mythicOffer,
  boonOffer: SFX.mythicOffer,
  mythic: SFX.mythic,
  crit: SFX.crit,
  hurt: SFX.hurt,
  pickup: SFX.pickup,
  leech: -1,
  levelup: SFX.levelup,
  choose: SFX.choose,
  bossSpawn: SFX.bossSpawn,
  bossWindup: SFX.bossWindup,
  bossAttack: SFX.bossAttack,
  death: SFX.death,
  drop: SFX.drop,
  land: SFX.land,
  shockwave: SFX.magnetPulse,
  zap: SFX.zap,
  // Seen, not heard: they come too often.
  nearMiss: -1,
  veilUp: SFX.veilUp,
  veil: SFX.veilBreak,
  quake: SFX.quake,
  decoy: SFX.decoy,
  decoyBurst: SFX.decoyBurst,
  spit: SFX.spit,
  swarm: SFX.swarm,
  warp: SFX.warp,
  fuse: SFX.fuse,
  burst: SFX.burst,
  pull: SFX.pull,
  cleave: SFX.cleave,
  collapse: SFX.collapse,
  charge: SFX.charge,
  discharge: SFX.discharge,
  vent: SFX.vent,
  wire: SFX.wire,
  stoke: SFX.stoke,
  arms: SFX.arms,
  miniWarn: SFX.reaverWarn,
  miniSpawn: SFX.reaverEnter,
  miniWindup: REAVER_WINDUP,
  miniStrike: REAVER_STRIKE,
  miniGone: SFX.reaverGone,
  site: SFX.site,
  siteStart: SFX.siteStart,
  siteDone: SFX.siteDone,
  reactorReady: SFX.siteStart,
  reactorArm: SFX.fuse,
  reactorBlast: SFX.mineBlast,
  win: SFX.win,
};

function soundFor(e: GameEvent): SfxId | -1 {
  const sound = EVENT_SOUNDS[e.type];
  return typeof sound === "object" ? (sound[e.kind] ?? -1) : sound;
}

/** A big enemy, whose death sounds heavier. */
const isHeavy = (kind: string): boolean => {
  const breed = breedOf(kind as EnemyKind);
  return breed === "bulwark" || breed === "boss" || breed === "reaver";
};

/** The Web Audio nodes, which all come into being together. */
interface Graph {
  ctx: AudioContext;
  output: GainNode;
  sfxBus: GainNode;
  musicBus: GainNode;
  noiseBuffer: AudioBuffer;
  music: Music;
}

/** One second of white noise, shared by every noise burst. */
function whiteNoise(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

/** Buses -> compressor -> output (volume and mute) -> speakers. */
function buildGraph(muted: boolean, volume: Readonly<Record<VolumeKind, number>>): Graph {
  const ctx = new AudioContext();
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 6;
  compressor.ratio.value = 12;
  compressor.attack.value = 0.002;
  compressor.release.value = 0.2;
  const output = ctx.createGain();
  output.gain.value = muted ? 0 : VOLUME;
  compressor.connect(output);
  output.connect(ctx.destination);
  const sfxBus = ctx.createGain();
  sfxBus.gain.value = SFX_GAIN * gainFor(volume.sfx);
  sfxBus.connect(compressor);
  const musicBus = ctx.createGain();
  musicBus.gain.value = gainFor(volume.music);
  musicBus.connect(compressor);

  const noiseBuffer = whiteNoise(ctx);
  const music = new Music(ctx, musicBus, noiseBuffer);
  return { ctx, output, sfxBus, musicBus, noiseBuffer, music };
}

export function createAudio(initial: Pick<Settings, "muted" | VolumeKind>): GameAudio {
  const limiter = new VoiceLimiter(SFX_RULES, MAX_VOICES, 8, 3);
  const combo = new Combo(0.35, Infinity);
  let graph: Graph | null = null;
  let muted = initial.muted;
  const volume: Record<VolumeKind, number> = { music: initial.music, sfx: initial.sfx };
  let paused = false;
  let musicWanted = false;
  let stage: StageId = "grid";
  let intensity = 0;

  function create(): Graph {
    const built = buildGraph(muted, volume);
    built.music.intensity = intensity;
    if (musicWanted) built.music.start(stage);
    if (paused) void built.ctx.suspend();
    return built;
  }

  /** The nodes to play into, or null when nothing would be heard. */
  const audible = (): Graph | null => (paused || muted ? null : graph);

  function playEvent({ ctx, sfxBus, noiseBuffer }: Graph, e: GameEvent, now: number): void {
    const id = soundFor(e);
    if (id === -1) return;
    // The streak counts every gem, including ones too close together to sound.
    const step = id === SFX.pickup ? combo.next(now) : 0;
    if (!limiter.tryPlay(id, now)) return;
    playSfx(ctx, sfxBus, noiseBuffer, id, step, isHeavy(e.kind));
  }

  return {
    get muted() {
      return muted;
    },

    unlock() {
      if (!graph) graph = create();
      if (!paused && graph.ctx.state === "suspended") void graph.ctx.resume();
    },

    handle(events) {
      const g = audible();
      if (!g) return;
      const now = g.ctx.currentTime;
      for (let i = 0; i < events.count; i++) playEvent(g, events.items[i], now);
    },

    play(id) {
      const g = audible();
      if (g && limiter.tryPlay(id, g.ctx.currentTime)) playSfx(g.ctx, g.sfxBus, g.noiseBuffer, id, 0, false);
    },

    startMusic(next) {
      musicWanted = true;
      stage = next;
      graph?.music.start(stage);
    },

    stopMusic() {
      musicWanted = false;
      graph?.music.stop();
    },

    setIntensity(value) {
      intensity = Math.min(1, Math.max(0, value || 0));
      if (graph) graph.music.intensity = intensity;
    },

    setPaused(value) {
      paused = value;
      if (!graph) return;
      void (value ? graph.ctx.suspend() : graph.ctx.resume());
    },

    setVolume(kind, value) {
      volume[kind] = value;
      if (!graph) return;
      const [bus, scale] = kind === "music" ? [graph.musicBus, 1] : [graph.sfxBus, SFX_GAIN];
      bus.gain.setTargetAtTime(gainFor(value) * scale, graph.ctx.currentTime, 0.02);
    },

    toggleMute() {
      muted = !muted;
      graph?.output.gain.setTargetAtTime(muted ? 0 : VOLUME, graph.ctx.currentTime, 0.02);
      return muted;
    },
  };
}
