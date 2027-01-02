import type { GameAudio } from "../audio/audio.ts";
import { bossFight } from "../feel.ts";
import { createInput } from "../input.ts";
import {
  clearRun,
  loadHistory,
  loadProfile,
  loadRun,
  loadSeenVersion,
  saveHistory,
  saveProfile,
  saveRun,
  saveSettings,
} from "../profile.ts";
import type { Renderer } from "../render/renderer/renderer.ts";
import type { Settings } from "../settings.ts";
import { creditProfile } from "../sim/meta/credit.ts";
import { createDailyWorld, dailyKey } from "../sim/meta/daily.ts";
import { type EndlessResult, keepGoing, settleEndless } from "../sim/meta/endless.ts";
import { recordEndless, recordRun } from "../sim/meta/history.ts";
import { loadoutFor, settleRun, type Profile, type RunResult } from "../sim/meta/meta.ts";
import type { ModifierPick } from "../sim/meta/rules.ts";
import type { Offer, World } from "../sim/types.ts";
import { createWorld } from "../sim/world.ts";
import { createAnnouncer, ENDLESS_CARD } from "../ui/hud/announce.ts";
import type { Ui, UiCallbacks } from "../ui/types.ts";
import { createUi } from "../ui/ui.ts";
import { Beats } from "./beats.ts";

/** Seconds between autosaves, for crashes; leaving the page saves too. */
const AUTOSAVE_SECONDS = 5;
/** Real seconds a Phoenix's blast has the screen to itself before the cards cover it. */
const RISE_DELAY = 0.8;

/** Only picks the seed: everything after that comes from the seeded streams. */
const randomSeed = (): string => Math.random().toString(36).slice(2, 8);

const isOver = (world: World): boolean => world.status === "won" || world.status === "lost";

/** The session: which screen is up, the run on it, and everything that moves between them. */
export class Game {
  readonly input: ReturnType<typeof createInput>;
  readonly ui: Ui;
  readonly beats: Beats;
  profile: Profile;
  result: RunResult | null = null;
  /** The payout of the endless part, once that has ended. */
  endlessResult: EndlessResult | null = null;
  world: World;
  screen: "start" | "run" | "paused" | "over" = "start";
  shownOffers: Offer[] | null = null;
  overFor = 0;
  summaryShown = false;
  modifiers: readonly ModifierPick[] = [];
  private unsaved = 0;
  private risenFor = 0;
  /** Fast-forward right now. The one the player chose, kept across runs, is `settings.speed`. */
  speed: number;
  readonly renderer: Renderer;
  readonly audio: GameAudio;
  readonly settings: Settings;

  constructor(
    renderer: Renderer,
    audio: GameAudio,
    settings: Settings,
    uiEl: HTMLElement,
    callbacks: (game: Game) => UiCallbacks,
  ) {
    this.renderer = renderer;
    this.audio = audio;
    this.settings = settings;
    this.input = createInput(() => this.playing);
    this.profile = loadProfile();
    this.world = createWorld(randomSeed());
    this.speed = settings.speed;
    this.ui = createUi(uiEl, callbacks(this));
    // After createUi, which replaces everything in uiEl.
    this.beats = new Beats(renderer, audio, settings, createAnnouncer(uiEl));
    renderer.setOptions(settings);
    this.ui.setFlashing(settings.flash);
    this.ui.setDamagePanel(settings.damage);
    this.ui.setBuildIcons(settings.buildIcons);
    this.ui.setSpeed(this.speed);
    // Before creditPast, which can save a profile.
    this.ui.setSeenVersion(loadSeenVersion());
    this.creditPast();
    this.showStart();
  }

  /** Pays at once for goals the profile shows were reached before. */
  private creditPast(): void {
    const credit = creditProfile(this.profile, loadHistory());
    if (!credit.earned) return;
    this.profile = credit.profile;
    saveProfile(this.profile);
    this.ui.setCredit(credit);
  }

  /** A run is on screen and its clock is going. */
  get playing(): boolean {
    return this.screen === "run" && this.world.status === "playing";
  }

  /** Stores the run in progress. A finished one is dealt with when it is paid out. */
  persist(): void {
    if (this.screen !== "run" && this.screen !== "paused") return;
    if (isOver(this.world)) return;
    this.unsaved = 0;
    saveRun(this.world);
  }

  autosave(frameDt: number): void {
    if (!this.playing) return;
    this.unsaved += frameDt;
    if (this.unsaved >= AUTOSAVE_SECONDS) this.persist();
  }

  /** Puts `next` on screen as the run being played. */
  private enterRun(next: World): void {
    this.world = next;
    // A choice made before the first tick already follows the setting.
    next.queue.hold = this.settings.holdLevels;
    next.queue.pick = this.settings.pickLevels;
    this.renderer.reset();
    this.beats.reset();
    // Going on in the middle of a fight, after a reload say, must not throw the player in at full speed.
    this.useSpeed(bossFight(next) ? 1 : this.settings.speed);
    this.play();
  }

  /** From whatever screen was up to the arena. */
  private play(): void {
    this.result = null;
    this.endlessResult = null;
    this.screen = "run";
    this.shownOffers = null;
    this.overFor = 0;
    this.summaryShown = false;
    this.ui.hide();
    this.audio.unlock();
    this.audio.setPaused(false);
    this.audio.startMusic(this.world.loadout.stage);
  }

  /** On from a won run, which has been paid out: only what comes after is paid at the end. */
  keepGoing(): void {
    if (this.screen !== "over" || !keepGoing(this.world)) return;
    this.play();
    this.beats.announcer.arrive(ENDLESS_CARD);
    this.persist();
  }

  startRun(seed: string): void {
    this.enterRun(createWorld(seed.trim() || randomSeed(), this.modifiers, loadoutFor(this.profile)));
    this.persist();
  }

  startDaily(day = dailyKey(new Date())): void {
    this.enterRun(createDailyWorld(day));
    this.persist();
  }

  continueRun(): void {
    const run = loadRun();
    if (!run) {
      this.ui.setSaved(null);
      this.ui.setProfile(this.profile);
      return;
    }
    this.modifiers = run.modifiers;
    this.enterRun(run);
    // Paused, so the swarm doesn't pounce before the player is ready. A level-up is already a pause.
    if (run.status === "playing") this.setPaused(true);
  }

  /** The start screen, offering whatever run was left unfinished. */
  private showStart(): void {
    const run = loadRun();
    this.ui.setSaved(
      run && {
        time: run.time,
        level: run.player.level,
        daily: run.daily !== null,
        stage: run.loadout.stage,
        threat: run.loadout.threat,
        endless: run.endless !== null,
      },
    );
    this.ui.setHistory(loadHistory());
    this.ui.showStart(this.settings, this.profile);
  }

  toMenu(): void {
    this.persist();
    this.screen = "start";
    this.world = createWorld(randomSeed());
    this.shownOffers = null;
    this.renderer.reset();
    this.beats.reset();
    this.useSpeed(this.settings.speed);
    this.audio.setPaused(false);
    this.audio.stopMusic();
    this.showStart();
  }

  private canSetPaused(paused: boolean): boolean {
    return this.screen === (paused ? "run" : "paused") && this.world.status === "playing";
  }

  setPaused(paused: boolean): void {
    if (!this.canSetPaused(paused)) return;
    this.screen = paused ? "paused" : "run";
    this.audio.setPaused(paused);
    if (paused) this.ui.showPause(this.settings, this.world);
    else this.ui.hide();
    this.persist();
  }

  /** Back to the run, if the choice just made left no other one open. */
  closeChoice(): void {
    if (this.world.status !== "playing") return;
    this.shownOffers = null;
    this.ui.hide();
  }

  /** Puts up the level-up or chest that is waiting, or pays out a finished run. */
  openScreens(frameDt: number): void {
    const { status } = this.world;
    if (status === "levelup") {
      if (!this.rising(frameDt)) this.showLevelUp();
    } else if (status === "chest") this.showChest();
    else if (isOver(this.world)) this.payOut();
  }

  /** Whether the Phoenix's blast is still playing. Cards the player asked for don't wait for it. */
  private rising(frameDt: number): boolean {
    if (!this.world.rebirth || this.world.queue.opening || this.shownOffers) {
      this.risenFor = 0;
      return false;
    }
    this.risenFor += frameDt;
    return this.risenFor < RISE_DELAY;
  }

  private showLevelUp(): void {
    if (this.shownOffers === this.world.offers) return;
    this.shownOffers = this.world.offers;
    this.ui.showLevelUp(this.world.offers, this.world);
    this.persist();
  }

  private showChest(): void {
    if (this.shownOffers === this.world.reward) return;
    this.shownOffers = this.world.reward;
    this.ui.showChest(this.world.reward);
    this.persist();
  }

  private payOut(): void {
    this.screen = "over";
    clearRun();
    this.audio.stopMusic();
    // Paid and saved at once, so closing the tab on the summary loses nothing.
    if (this.world.endless) this.endlessResult = settleEndless(this.profile, this.world);
    else this.result = settleRun(this.profile, this.world);
    this.profile = (this.endlessResult ?? this.result!).profile;
    saveProfile(this.profile);
    this.remember();
  }

  /** Adds the run just paid out to the history. */
  private remember(): void {
    const history = loadHistory();
    saveHistory(
      this.endlessResult
        ? recordEndless(history, this.world, this.endlessResult)
        : recordRun(history, this.world, this.result!, Date.now()),
    );
  }

  updateProfile(next: Profile): void {
    this.profile = next;
    saveProfile(this.profile);
    this.ui.setProfile(this.profile);
  }

  /** The player's own choice, which later runs start at. */
  setSpeed(next: number): void {
    this.settings.speed = next;
    saveSettings(this.settings);
    this.useSpeed(next);
  }

  /** Back to 1x, as the Reaver or a boss arrives or health runs low. The player's choice stays saved. */
  slowDown(): void {
    if (this.speed > 1) this.useSpeed(1, true);
  }

  private useSpeed(next: number, dropped = false): void {
    this.speed = next;
    this.ui.setSpeed(next, dropped);
  }

  private applySettings(): void {
    saveSettings(this.settings);
    this.renderer.setOptions(this.settings);
    this.ui.setFlashing(this.settings.flash);
    this.ui.setDamagePanel(this.settings.damage);
    this.ui.setBuildIcons(this.settings.buildIcons);
    // At once, so the HUD behind the pause menu follows.
    this.world.queue.hold = this.settings.holdLevels;
    this.world.queue.pick = this.settings.pickLevels;
    if (this.screen === "start") this.ui.showStart(this.settings, this.profile);
    else if (this.screen === "paused") this.ui.showPause(this.settings, this.world);
  }

  toggle(
    key: "shake" | "flash" | "numbers" | "bars" | "damage" | "buildIcons" | "slowOnLow" | "holdLevels" | "pickLevels",
  ): void {
    this.settings[key] = !this.settings[key];
    this.applySettings();
  }

  toggleMute(): void {
    this.audio.unlock();
    this.settings.muted = this.audio.toggleMute();
    this.applySettings();
  }
}
