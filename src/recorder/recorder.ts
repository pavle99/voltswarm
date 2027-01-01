/**
 * Watches the game and turns what happens into lines, one JSON object each (see README.md here).
 * It only ever reads the world.
 */
import { VERSION } from "../release-notes.ts";
import type { BossKind } from "../sim/bosses/fight.ts";
import { overloadAt } from "../sim/endless.ts";
import { affixesOf } from "../sim/enemies/affix-info.ts";
import type { EventType, GameEvent } from "../sim/events.ts";
import type { World } from "../sim/types.ts";
import { picksSince } from "../sim/upgrades/auto-pick.ts";
import type { GivenKey } from "../sim/upgrades/quiet.ts";
import { waitingCount } from "../sim/upgrades/upgrades.ts";
import { build, header, offerList, runKey, sample, summary } from "./snapshot.ts";

export type Screen = "start" | "run" | "paused" | "over";

/** What the recorder looks at. Game has this shape. */
export interface Watched {
  screen: Screen;
  world: World;
  speed: number;
}

export interface Sink {
  write(file: string, line: string): void;
  /** The file of the run last recorded under this browser, to carry on in. */
  recall(): { key: string; file: string } | null;
  remember(key: string, file: string): void;
}

/** Events worth a line, and what their `kind` says. */
const LOGGED: Partial<Record<EventType, string>> = {
  evolve: "evolution",
  mythic: "mythic",
  elite: "enemy",
  eliteDown: "",
  swarm: "swarm",
  revive: "",
  site: "site",
  siteStart: "site",
  siteDone: "site",
  siteGone: "site",
  miniWindup: "attack",
};

const kindsOut = (world: World): BossKind[] => world.bosses.map((b) => b.fight.kind);

interface Tracked {
  world: World;
  file: string;
  /** Events of the queue already read. */
  seen: number;
  nextSample: number;
  hp: number;
  status: World["status"];
  /** Whether level-ups wait to be opened. */
  hold: boolean;
  /** Whether endless level-ups are taken for the player. */
  pick: boolean;
  /** How many had been when last looked at. */
  picked: number;
  mini: World["miniBoss"]["status"];
  bossSpawned: boolean;
  /** The bosses on the field. */
  out: BossKind[];
  bosses: number;
  endless: boolean;
  cheated: boolean;
  /** What had been given without a screen when last looked at. */
  given: World["given"];
  lastHurt: string;
  /** Clock time the open pause or choice began, in milliseconds. */
  pausedAt: number | null;
  choosingAt: number | null;
}

const isChoice = (status: World["status"]): boolean => status === "levelup" || status === "chest";

const two = (n: number): string => String(n).padStart(2, "0");

/** The time on this computer's clock with its offset from UTC, as 2026-12-27T12:24:37.604+01:00. */
function localIso(ms: number): string {
  const ahead = -new Date(ms).getTimezoneOffset();
  const clock = new Date(ms + ahead * 60_000).toISOString().slice(0, -1);
  const offset = `${two(Math.floor(Math.abs(ahead) / 60))}:${two(Math.abs(ahead) % 60)}`;
  return `${clock}${ahead < 0 ? "-" : "+"}${offset}`;
}

/** The date and time of a localIso(), as a file name takes them. */
const stamp = (at: string): string => at.slice(0, 19).replace("T", "_").replaceAll(":", "-");

export class RunRecorder {
  private run: Tracked | null = null;
  private readonly sink: Sink;
  private readonly commit: string;
  private readonly now: () => number;

  constructor(sink: Sink, commit: string, now: () => number = Date.now) {
    this.sink = sink;
    this.commit = commit;
    this.now = now;
  }

  /** Call often: after every tick and around every frame. */
  observe(game: Watched): void {
    if (game.screen === "start") return this.leave();
    if (this.run?.world !== game.world) this.begin(game.world);
    const run = this.run!;
    this.readEvents(run);
    this.watchSetting(run);
    this.watchStatus(run);
    this.watchGiven(run);
    this.watchPicked(run);
    this.watchPause(run, game.screen === "paused");
    this.watchReaver(run);
    this.watchField(run);
    this.watchEndless(run);
    this.watchClock(run, game.speed);
  }

  /** The event queue has been emptied. */
  cleared(): void {
    if (this.run) this.run.seen = 0;
  }

  /** A line about the run on screen, stamped with its time. */
  log(e: string, data: object = {}): void {
    const { run } = this;
    if (run) this.sink.write(run.file, JSON.stringify({ t: Math.round(run.world.time * 100) / 100, e, ...data }));
  }

  /** Real seconds the open choice has been up; the next one starts counting from now. */
  decided(): number {
    const { run } = this;
    if (!run || run.choosingAt === null) return 0;
    const seconds = this.since(run.choosingAt);
    run.choosingAt = this.now();
    return seconds;
  }

  /** The page is being left: says so, with a pause still open. */
  unload(): void {
    const { run } = this;
    if (!run) return;
    if (run.pausedAt !== null) this.log("pause", { seconds: this.since(run.pausedAt), open: true });
    this.log("unload");
    run.pausedAt = null;
  }

  private since(at: number): number {
    return Math.round((this.now() - at) / 100) / 10;
  }

  private leave(): void {
    const { run } = this;
    if (!run) return;
    if (run.pausedAt !== null) this.log("pause", { seconds: this.since(run.pausedAt) });
    if (run.status !== "won" && run.status !== "lost") this.log("quit");
    this.run = null;
  }

  private begin(world: World): void {
    this.leave();
    const key = runKey(world);
    const last = this.sink.recall();
    const resumed = world.tick > 0 && last?.key === key;
    const at = localIso(this.now());
    const file = resumed ? last.file : `${stamp(at)}_${world.seed.replaceAll(/[^\w-]/g, "")}.jsonl`;
    this.sink.remember(key, file);
    this.run = {
      world,
      file,
      seen: 0,
      nextSample: Math.ceil(world.time),
      hp: world.player.hp,
      status: "playing",
      hold: world.queue.hold,
      pick: world.queue.pick,
      picked: world.picked.total,
      mini: world.miniBoss.status,
      bossSpawned: world.bossSpawned,
      out: kindsOut(world),
      bosses: world.endless?.bosses ?? 0,
      endless: world.endless !== null,
      cheated: false,
      given: { ...world.given },
      lastHurt: "",
      pausedAt: null,
      choosingAt: null,
    };
    const setting = { holdLevels: world.queue.hold, pickLevels: world.queue.pick };
    if (resumed) this.log("resume", { at, version: VERSION, commit: this.commit, ...setting });
    // A run first seen part way through was started before it could be recorded.
    else {
      const about = { v: 1, at, version: VERSION, commit: this.commit, midway: world.tick > 0 };
      this.log("run", { ...about, ...setting, ...header(world) });
    }
    if (world.tick > 0) this.log("build", build(world));
  }

  private readEvents(run: Tracked): void {
    const { events, player } = run.world;
    let hurt = false;
    for (; run.seen < events.count; run.seen++) {
      const event = events.items[run.seen];
      if (event.type === "hurt") {
        hurt = true;
        this.hurt(run, event.value, event.kind);
      } else this.event(event);
    }
    // A full queue drops events: health lost is never left out.
    if (!hurt && player.hp < run.hp) this.hurt(run, run.hp - player.hp, "unknown");
    run.hp = player.hp;
  }

  private hurt(run: Tracked, damage: number, source: string): void {
    run.lastHurt = source;
    const { hp, shield } = run.world.player;
    this.log("hurt", { source, damage: Math.round(damage), hp: Math.round(hp), shield: Math.round(shield) });
  }

  private event({ type, kind, value }: GameEvent): void {
    const field = LOGGED[type];
    const [affix, affix2] = type === "elite" || type === "eliteDown" ? affixesOf(value) : [];
    // "mythic" is the line of a choice; this is one arriving, by a choice or a shrine.
    const name = type === "mythic" ? "mythicGained" : type;
    if (field !== undefined)
      this.log(name, { ...(field && { [field]: kind }), ...(affix && { affix }), ...(affix2 && { affix2 }) });
  }

  private watchSetting(run: Tracked): void {
    const { hold, pick } = run.world.queue;
    if (hold !== run.hold) this.log("holdLevels", { on: hold });
    if (pick !== run.pick) this.log("pickLevels", { on: pick });
    run.hold = hold;
    run.pick = pick;
  }

  /** Level-ups taken for the player, as the lines of their own choices but marked `automatic`. */
  private watchPicked(run: Tracked): void {
    const { picked } = run.world;
    for (const { level, offers, pick } of picksSince(picked, run.picked)) {
      this.log("levelup", { level, offers: offerList(offers), pick: pick.id, automatic: true });
    }
    run.picked = picked.total;
  }

  /** Amplifies and Repairs no screen showed: a line each from levels and mods, and one for the caches. */
  private watchGiven(run: Tracked): void {
    const cache: object[] = [];
    for (const [key, total] of Object.entries(run.world.given) as [GivenKey, number][]) {
      const times = total - (run.given[key] ?? 0);
      if (times <= 0) continue;
      run.given[key] = total;
      const [from, id, rarity] = key.split(":");
      if (from === "quiet") this.log("amplify", { weapon: id, rarity, times });
      else {
        const kind = id === "heal" ? "heal" : "amplify";
        cache.push(...Array.from({ length: times }, () => ({ kind, id, rarity })));
      }
    }
    if (cache.length > 0) this.log("cache", { offers: cache, automatic: true });
  }

  private watchStatus(run: Tracked): void {
    const { status } = run.world;
    if (status === run.status) return;
    run.choosingAt = isChoice(status) ? (run.choosingAt ?? this.now()) : null;
    run.status = status;
    // With level-ups opened by the player, the cards coming up is them asking. Picks in a row count once.
    if (status === "levelup" && run.hold) this.log("open", { waiting: waitingCount(run.world) });
    if (status === "won" || status === "lost") this.end(run, status);
  }

  private end(run: Tracked, status: "won" | "lost"): void {
    const { world } = run;
    const timeout = status === "lost" && !world.endless && world.player.hp > 0 && world.time >= overloadAt(world);
    const outcome = timeout ? "timeout" : status;
    this.log("end", { outcome, lastHurt: run.lastHurt, ...summary(world) });
  }

  private watchPause(run: Tracked, paused: boolean): void {
    if (paused) run.pausedAt ??= this.now();
    else if (run.pausedAt !== null) {
      this.log("pause", { seconds: this.since(run.pausedAt) });
      run.pausedAt = null;
    }
  }

  private watchReaver(run: Tracked): void {
    const mini = run.world.miniBoss.status;
    if (mini !== run.mini) {
      // "done" after "here" means it left or was called off; after "beaten" it has only paid out.
      if (mini === "warned") this.log("reaverWarned");
      else if (mini === "here") this.log("reaverArrived");
      else if (mini === "beaten") this.log("reaverBeaten");
      else if (run.mini === "here") this.log("reaverLeft");
      run.mini = mini;
    }
  }

  private watchField(run: Tracked): void {
    const { world } = run;
    const out = kindsOut(world);
    if (world.bossSpawned && !run.bossSpawned) for (const boss of out) this.log("bossArrived", { boss });
    run.bossSpawned = world.bossSpawned;
    // One of two, that is: the last one is the "end" line.
    if (out.length > 0) for (const boss of run.out) if (!out.includes(boss)) this.log("bossDown", { boss });
    run.out = out;
  }

  private watchEndless(run: Tracked): void {
    const { world } = run;
    const bosses = world.endless?.bosses ?? 0;
    // The winning kill of a normal run is the "end" line.
    if (bosses > run.bosses) this.log("bossBeaten", { bosses });
    run.bosses = bosses;
    if (world.endless && !run.endless) this.log("endless");
    run.endless = world.endless !== null;
  }

  private watchClock(run: Tracked, speed: number): void {
    const { world } = run;
    if (!run.cheated && (world.cheated || world.godMode)) {
      run.cheated = true;
      this.log("cheat");
    }
    if (world.time < run.nextSample) return;
    this.log("sample", sample(world, speed));
    run.nextSample = Math.floor(world.time) + 1;
  }
}
