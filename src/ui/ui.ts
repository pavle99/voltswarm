import "./base.css";
import "./hud/hud.css";
import "./screens/menus.css";
import "./screens/buttons.css";
import "./screens/choice.css";
import "./screens/details.css";
import "./hud/tooltips.css";
import "./screens/pause.css";
import "./motion.css";
import "./hud/speed.css";
import "./hud/damage-panel.css";
import "./screens/workshop.css";
import "./screens/mastery.css";
import "./screens/stats.css";
import "./screens/achievements.css";
import "./screens/history.css";
import "./screens/news.css";
import type { RunResult } from "../sim/meta/meta.ts";
import type { World } from "../sim/types.ts";
import { el } from "./dom.ts";
import { createHud } from "./hud/hud.ts";
import { createScreen, type Mode } from "./screen.ts";
import { createChoices } from "./screens/choice.ts";
import { endlessPanel } from "./screens/endless.ts";
import { createMenu } from "./screens/menu.ts";
import { pausePanel } from "./screens/pause.ts";
import { createStatCard } from "./screens/statcard.ts";
import { summaryPanel } from "./screens/summary.ts";
import { createToggles } from "./screens/toggles.ts";
import { threatNews } from "./threat.ts";
import type { Ui, UiCallbacks } from "./types.ts";

/** Summary ignores Enter this long. */
const ENTER_DELAY_MS = 700;

const modified = (e: KeyboardEvent): boolean => e.ctrlKey || e.metaKey || e.altKey;

export function createUi(root: HTMLElement, callbacks: UiCallbacks): Ui {
  const hud = createHud(
    () => callbacks.onCycleSpeed(),
    () => callbacks.onOpenWaiting(),
  );
  let latest: World | null = null;
  const stats = createStatCard(() => screen.overArena());
  const screen = createScreen(hud.root, () => stats.refresh(latest));
  const { overlay } = screen;
  const debug = el("pre", "vs-debug");
  debug.hidden = true;
  root.replaceChildren(hud.root, overlay, stats.root, debug);
  let debugText: string | null = null;

  const toggles = createToggles(callbacks);
  const menu = createMenu(screen, toggles, callbacks);
  const choices = createChoices(screen, callbacks, () => latest, ENTER_DELAY_MS);

  // A click on the dimmed area closes a submenu. The press must start there too,
  // so a drag that ends outside the panel doesn't.
  let pressedOutside = false;
  overlay.addEventListener("pointerdown", (e) => (pressedOutside = e.target === overlay));
  overlay.addEventListener("click", (e) => {
    if (screen.closable() && pressedOutside && e.target === overlay) menu.show();
  });

  const choosing = (): boolean => screen.mode() === "levelup" || screen.mode() === "chest";

  /** Tab over the arena flips the stat card, and says whether it did. */
  function statsKey(e: KeyboardEvent): boolean {
    if (e.code !== "Tab" || e.shiftKey || !screen.overArena()) return false;
    e.preventDefault();
    callbacks.onToggleStats(stats.toggle());
    stats.refresh(latest);
    return true;
  }

  function submenuKey(e: KeyboardEvent): void {
    if (e.code === "Escape") menu.show();
  }

  function summaryKey(e: KeyboardEvent): void {
    // A focused button handles Enter itself.
    if (e.key !== "Enter" || e.target instanceof HTMLButtonElement) return;
    if (screen.age() < ENTER_DELAY_MS) return;
    e.preventDefault();
    callbacks.onRestart("");
  }

  const screenKeys: Partial<Record<Mode, (e: KeyboardEvent) => void>> = {
    levelup: choices.levelUpKey,
    chest: choices.chestKey,
    setup: submenuKey,
    help: submenuKey,
    workshop: submenuKey,
    achievements: submenuKey,
    history: submenuKey,
    news: submenuKey,
    summary: summaryKey,
  };

  /** Whether the cards, a held key or the stat card already dealt with this press. */
  const handled = (e: KeyboardEvent): boolean => (choosing() && choices.cardKeys(e)) || e.repeat || statsKey(e);

  window.addEventListener("keydown", (e) => {
    if (modified(e)) return;
    if (handled(e)) return;
    screenKeys[screen.mode()]?.(e);
  });

  return {
    setSaved(run) {
      menu.state.saved = run;
    },
    setHistory(history) {
      menu.state.history = history;
    },
    setCredit(credit) {
      menu.state.credit = credit;
    },
    setSeenVersion(version) {
      menu.state.seen = version;
    },

    showStart(settings, current) {
      menu.state.profile = current;
      menu.state.lastSettings = settings;
      stats.setOpen(settings.stats);
      if (screen.mode() === "start") toggles.refresh(settings);
      else if (!screen.closable()) menu.show();
    },

    setProfile(current) {
      menu.state.profile = current;
      menu.redraw();
    },

    showPause(settings, world) {
      if (screen.mode() === "pause") {
        toggles.refresh(settings);
        return;
      }
      const { panel, resume } = pausePanel(world, toggles.build(settings), callbacks);
      screen.open("pause", panel);
      resume.focus({ preventScroll: true });
    },

    showLevelUp: choices.showLevelUp,
    showChest: choices.showChest,

    showSummary(world, result: RunResult) {
      // The profile is still the one from before this run was paid out.
      const before = menu.state.profile;
      const opened = before ? threatNews(before, result.profile, world.loadout.stage) : [];
      menu.state.profile = result.profile;
      screen.open("summary", summaryPanel(world, result, opened, callbacks));
    },

    showEndless(world, result) {
      menu.state.profile = result.profile;
      screen.open("summary", endlessPanel(world, result, callbacks));
    },

    hide: () => screen.close(),

    updateHud(world, dt, ship) {
      hud.update(world, dt, ship);
      latest = world;
      stats.refresh(latest);
    },
    setSpeed: hud.setSpeed,
    setFlashing: hud.setFlashing,
    setDamagePanel: hud.setDamagePanel,
    setBuildIcons: hud.setBuildIcons,

    setDebug(text) {
      if (text === debugText) return;
      debugText = text;
      debug.hidden = text === null;
      debug.textContent = text ?? "";
    },
  };
}
