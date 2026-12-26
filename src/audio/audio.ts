/** All game audio, synthesized with the Web Audio API. */
import type { Settings, VolumeKind } from "../settings.ts";
import type { EventQueue, GameEvent } from "../sim/events.ts";
import { Combo, VoiceLimiter } from "./limiter.ts";
import { Music } from "./music.ts";
import { playSfx, SFX, SFX_RULES, type SfxId } from "./sfx.ts";

export interface GameAudio {
  /** Call from a user gesture; creates/resumes the AudioContext. Safe to call repeatedly. */
  unlock(): void;
  /** Plays effects for the events queued this frame (does not clear the queue). */
  handle(events: EventQueue): void;
  /** Plays a sound that no sim event stands for. */
  play(id: SfxId): void;
  /** Restarts the loop from the top. */
  startMusic(): void;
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

const DASH: Readonly<Record<string, SfxId>> = { spark: SFX.dash, wisp: SFX.blink, bastion: SFX.leap };

const COLLECT: Readonly<Record<string, SfxId>> = {
  heal: SFX.collectHeal,
  magnet: SFX.collectMagnet,
  surge: SFX.collectSurge,
  bomb: SFX.collectBomb,
  stasis: SFX.collectStasis,
};

function soundFor(e: GameEvent): SfxId | -1 {
  switch (e.type) {
    case "fire":
      if (e.kind === "arc") return SFX.fireArc;
      if (e.kind === "orbit") return SFX.fireOrbit;
      if (e.kind === "pulse") return SFX.firePulse;
      if (e.kind === "lance") return SFX.fireLance;
      if (e.kind === "nova") return SFX.land;
      if (e.kind === "railcharge") return SFX.fuse;
      if (e.kind === "railgun") return SFX.cleave;
      return -1;
    case "siteGone":
    case "muster":
    case "beam":
    case "blast": // the kills it causes are heard
    case "arc": // one segment of a chain; the 'fire' event already made the sound
      return -1;
    case "hit":
    case "block":
      return SFX.hit;
    case "kill":
      return SFX.kill;
    case "bossShield":
      return SFX.bossPhase;
    case "revive":
      return SFX.collectBomb;
    case "dash":
      return DASH[e.kind] ?? -1;
    case "elite":
      return SFX.bossWindup;
    case "eliteDown":
      return SFX.drop;
    case "chest":
    case "evolve":
      return SFX.levelup;
    case "collect":
      return COLLECT[e.kind] ?? -1;
    default:
      return SFX[e.type];
  }
}

export function createAudio(initial: Pick<Settings, "muted" | VolumeKind>): GameAudio {
  const limiter = new VoiceLimiter(SFX_RULES, MAX_VOICES, 8, 3);
  const combo = new Combo(0.35, Infinity);
  let ctx: AudioContext | null = null;
  let output: GainNode | null = null;
  let sfxBus: GainNode | null = null;
  let musicBus: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let music: Music | null = null;
  let muted = initial.muted;
  const volume: Record<VolumeKind, number> = { music: initial.music, sfx: initial.sfx };
  let paused = false;
  let musicWanted = false;
  let intensity = 0;

  function create(): void {
    ctx = new AudioContext();

    // buses -> compressor -> output (volume and mute) -> speakers
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 6;
    compressor.ratio.value = 12;
    compressor.attack.value = 0.002;
    compressor.release.value = 0.2;
    output = ctx.createGain();
    output.gain.value = muted ? 0 : VOLUME;
    compressor.connect(output);
    output.connect(ctx.destination);
    sfxBus = ctx.createGain();
    sfxBus.gain.value = SFX_GAIN * gainFor(volume.sfx);
    sfxBus.connect(compressor);
    musicBus = ctx.createGain();
    musicBus.gain.value = gainFor(volume.music);
    musicBus.connect(compressor);

    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    music = new Music(ctx, musicBus, noiseBuffer);
    music.intensity = intensity;
    if (musicWanted) music.start();
    if (paused) void ctx.suspend();
  }

  return {
    get muted() {
      return muted;
    },

    unlock() {
      if (!ctx) create();
      if (!paused && ctx!.state === "suspended") void ctx!.resume();
    },

    handle(events) {
      if (!ctx || !sfxBus || !noiseBuffer || paused || muted) return;
      const now = ctx.currentTime;
      for (let i = 0; i < events.count; i++) {
        const e = events.items[i];
        const id = soundFor(e);
        if (id === -1) continue;
        // The streak counts every gem, including ones too close together to sound.
        const step = id === SFX.pickup ? combo.next(now) : 0;
        if (!limiter.tryPlay(id, now)) continue;
        const heavy = e.kind === "bulwark" || e.kind === "boss";
        playSfx(ctx, sfxBus, noiseBuffer, id, step, heavy);
      }
    },

    play(id) {
      if (!ctx || !sfxBus || !noiseBuffer || paused || muted) return;
      if (limiter.tryPlay(id, ctx.currentTime)) playSfx(ctx, sfxBus, noiseBuffer, id, 0, false);
    },

    startMusic() {
      musicWanted = true;
      music?.start();
    },

    stopMusic() {
      musicWanted = false;
      music?.stop();
    },

    setIntensity(value) {
      intensity = Math.min(1, Math.max(0, value || 0));
      if (music) music.intensity = intensity;
    },

    setPaused(value) {
      paused = value;
      if (!ctx) return;
      void (value ? ctx.suspend() : ctx.resume());
    },

    setVolume(kind, value) {
      volume[kind] = value;
      const bus = kind === "music" ? musicBus : sfxBus;
      const gain = gainFor(value) * (kind === "sfx" ? SFX_GAIN : 1);
      if (ctx && bus) bus.gain.setTargetAtTime(gain, ctx.currentTime, 0.02);
    },

    toggleMute() {
      muted = !muted;
      if (ctx && output) output.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, 0.02);
      return muted;
    },
  };
}
