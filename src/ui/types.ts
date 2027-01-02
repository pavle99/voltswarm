/** What the UI asks of the game, and what the game hands to the UI. */
import type { Settings, VolumeKind } from "../settings.ts";
import type { Credit } from "../sim/meta/credit.ts";
import type { EndlessResult } from "../sim/meta/endless.ts";
import type { HistoryEntry } from "../sim/meta/history.ts";
import type { Profile, RunResult, UpgradeId } from "../sim/meta/meta.ts";
import type { ModifierPick } from "../sim/meta/rules.ts";
import type { Offer, StageId, WeaponId, World } from "../sim/types.ts";
import type { Equip } from "./meta.ts";

export interface UiCallbacks {
  /** seed may be '' meaning random. */
  onStart(seed: string, modifiers: ModifierPick[]): void;
  onResume(): void;
  /** '' = new random seed. Keeps the current modifiers. */
  onRestart(seed: string): void;
  /** On from a won run, into endless. */
  onKeepGoing(): void;
  /** Start today's daily run. */
  onDaily(): void;
  /** Resume the run saved from an earlier visit or from Save & quit. */
  onContinue(): void;
  /** From pause or summary back to the start screen. */
  onMenu(): void;
  onChoose(index: number): void;
  /** Takes what the open chest holds, or the form at `pick` if it shows an evolution. */
  onClaim(pick?: number): void;
  onReroll(): void;
  onBanish(index: number): void;
  onLock(index: number): void;
  /** Asks for the level-ups that wait. */
  onOpenWaiting(): void;
  /** Closes the open choice, keeping it for later. */
  onLater(): void;
  onBuy(id: UpgradeId): void;
  onSell(id: UpgradeId): void;
  onRefund(): void;
  onUnmaster(weapon: WeaponId): void;
  onRefundMastery(): void;
  onMaster(weapon: WeaponId): void;
  onEquip(equip: Equip): void;
  onCycleSpeed(): void;
  onToggleShake(): void;
  onToggleFlash(): void;
  onToggleMute(): void;
  onToggleNumbers(): void;
  onToggleBars(): void;
  onToggleDamage(): void;
  onToggleBuild(): void;
  onToggleSlowOnLow(): void;
  onToggleHold(): void;
  onTogglePick(): void;
  onVolume(kind: VolumeKind, value: number): void;
  onToggleStats(open: boolean): void;
  /** What's new was opened. */
  onSeeNews(): void;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Charges {
  rerolls: number;
  banishes: number;
  locks: number;
}

/** What the start screen says about the unfinished run. */
export interface SavedRun {
  time: number;
  level: number;
  daily: boolean;
  stage: StageId;
  threat: number;
  /** Won already, and being played on. */
  endless: boolean;
}

export interface Ui {
  /** The unfinished run the start screen offers to continue. */
  setSaved(run: SavedRun | null): void;
  /** The finished runs the History screen lists, newest first. */
  setHistory(history: HistoryEntry[]): void;
  /** Goals the saved profile already proved, to be told on the start screen. */
  setCredit(credit: Credit): void;
  /** The version whose notes were last seen; null if that was never kept. */
  setSeenVersion(version: string | null): void;
  showStart(settings: Settings, profile: Profile): void;
  /** Whether the HUD may pulse, as the Flashing setting says. */
  setFlashing(on: boolean): void;
  /** Whether the HUD has the damage panel. */
  setDamagePanel(on: boolean): void;
  /** Whether the HUD shows the build's icons. */
  setBuildIcons(on: boolean): void;
  /** Redraws the start screen or Workshop after the profile changed. */
  setProfile(profile: Profile): void;
  /** Calling again refreshes toggle labels. */
  showPause(settings: Settings, world: World): void;
  /** charges is read again after a lock, so pass the live object. */
  showLevelUp(offers: Offer[], charges: Charges): void;
  /** The forms of an evolution to choose from if the chest holds one, and then the upgrades it gives. */
  showChest(reward: Offer[]): void;
  /** world.status is 'won' or 'lost'. */
  showSummary(world: World, result: RunResult): void;
  /** The end of the endless part of a won run. */
  showEndless(world: World, result: EndlessResult): void;
  /** Hides overlays, keeps the HUD. */
  hide(): void;
  /**
   * Called every frame: only touches the DOM when values change. `dt` is the real seconds since the last
   * one, 0 while the run stands still; `ship` is where the ship is from the middle of the window, in pixels.
   */
  updateHud(world: World, dt: number, ship: Point): void;
  /** `dropped` when the game slowed down by itself: the button then draws the eye. */
  setSpeed(speed: number, dropped?: boolean): void;
  setDebug(text: string | null): void;
}
