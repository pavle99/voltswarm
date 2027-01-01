import type { GameAudio } from "../audio/audio.ts";
import { SFX } from "../audio/sfx-rules.ts";
import { HealthWatch, HIT_STOP, HitStop, PhaseWatch, warningDue } from "../feel.ts";
import { AFFIX_HEX } from "../render/renderer/palette.ts";
import type { Renderer } from "../render/renderer/renderer.ts";
import type { Settings } from "../settings.ts";
import { arrivals } from "../sim/bosses/fight.ts";
import { type Affix, AFFIX_INFO, affixesOf } from "../sim/enemies/affix-info.ts";
import type { World } from "../sim/types.ts";
import { arrivalCard, type BossCard, type createAnnouncer, rageCard, REAVER_CARD } from "../ui/hud/announce.ts";

type Announcer = ReturnType<typeof createAnnouncer>;

/** The card for the elites among this tick's events, if any arrived. */
export function eliteCard(world: World): BossCard | null {
  const elites: Affix[][] = [];
  for (let i = 0; i < world.events.count; i++) {
    const { type, value } = world.events.items[i];
    const types = type === "elite" ? affixesOf(value) : [];
    if (types.length > 0) elites.push(types);
  }
  if (elites.length === 0) return null;
  const types = elites.flat();
  const name = elites.map((own) => own.map((a) => AFFIX_INFO[a].name).join(" + ")).join(" & ");
  const color = `#${AFFIX_HEX[types[0]].toString(16).padStart(6, "0")}`;
  const hint = types.map((a) => AFFIX_INFO[a].attack).join(" · ");
  return { title: elites.length > 1 ? "Elites" : "Elite", name, color, hint };
}

/** Hit stop, the boss warning, its name card and its half-health beat. */
export class Beats {
  readonly hitStop = new HitStop();
  private readonly phases = new PhaseWatch();
  readonly health = new HealthWatch();
  private warned = false;

  private readonly renderer: Renderer;
  private readonly audio: GameAudio;
  private readonly settings: Settings;
  readonly announcer: Announcer;

  constructor(renderer: Renderer, audio: GameAudio, settings: Settings, announcer: Announcer) {
    this.renderer = renderer;
    this.audio = audio;
    this.settings = settings;
    this.announcer = announcer;
  }

  reset(): void {
    this.hitStop.reset();
    this.health.reset();
    this.announcer.clear();
    this.warned = false;
  }

  /** Read before events are cleared. `running` is whether a run is on screen, unpaused. */
  play(world: World, running: boolean, frameDt: number): void {
    // Impact effects like shake, so the same setting turns the freeze off.
    this.hitStop.tick(frameDt);
    if (!running) return;
    if (this.settings.shake) this.hitStop.observe(world.events);
    this.arrivals(world);
    this.rage(world);
    this.warning(world);
    this.halfHealth(world);
  }

  private arrivals(world: World): void {
    let bosses = false;
    for (let i = 0; i < world.events.count; i++) {
      const { type, kind } = world.events.items[i];
      if (type === "bossSpawn") bosses = true;
      else if (type === "miniSpawn") this.announcer.arrive(REAVER_CARD);
      // On top of the ordinary kill, which also plays.
      else if (type === "kill" && kind === "reaver") this.audio.play(SFX.reaverDown);
    }
    if (bosses && world.bosses.length > 0) {
      this.announcer.arrive(arrivalCard(world.bosses.map((b) => b.fight.kind)));
      this.audio.play(SFX.bossEnter);
    }
    this.elites(world);
  }

  /** Names the types of whatever elite just arrived, both elites if two did. */
  private elites(world: World): void {
    const card = eliteCard(world);
    if (card) this.announcer.arrive(card);
  }

  private warning(world: World): void {
    const warning = warningDue(world);
    if (warning === this.warned) return;
    this.warned = warning;
    this.announcer.warn(warning, this.settings.flash, arrivals(world).length);
    if (warning) this.audio.play(SFX.bossWarning);
  }

  /** One of two fell: the other says so. Its sound comes with the event. */
  private rage(world: World): void {
    for (let i = 0; i < world.events.count; i++) {
      const boss = world.events.items[i].type === "bossRage" && world.bosses[0];
      if (!boss) continue;
      this.announcer.arrive(rageCard(boss.fight.kind));
      this.renderer.enraged(world, boss);
    }
  }

  private halfHealth(world: World): void {
    const boss = this.phases.crossed(world);
    if (boss && world.status === "playing") {
      this.renderer.enraged(world, boss);
      this.audio.play(SFX.bossPhase);
      if (this.settings.shake) this.hitStop.request(HIT_STOP.enrage, true);
    }
  }
}
