import { spawnStress } from "../sim/enemies/spawner.ts";
/** Keyboard shortcuts, and what happens when the page is left. */
import { spawnTestPickups } from "../sim/loot/pickups.ts";
import { nextSpeed } from "../speed.ts";
import type { Game } from "./game.ts";
import type { Meter } from "./meter.ts";

const STRESS_COUNT = 2000;

type Action = (game: Game, meter: Meter) => void;

const togglePause: Action = (game) => game.setPaused(game.screen === "run");

const SHORTCUTS = new Map<string, Action>([
  ["Escape", togglePause],
  ["KeyP", togglePause],
  ["KeyF", (game) => game.setSpeed(nextSpeed(game.speed))],
  ["KeyM", (game) => game.toggleMute()],
  ["KeyK", (game) => game.toggle("shake")],
  ["KeyN", (game) => game.toggle("numbers")],
  ["KeyH", (game) => game.toggle("bars")],
  ["KeyT", (game) => game.toggle("damage")],
  ["KeyG", (game) => game.toggle("buildIcons")],
  ["KeyL", (game) => game.toggle("flash")],
]);

const toggleOverlay = (game: Game, meter: Meter): void => meter.toggle(game.ui);

/** Function keys the browser would otherwise act on. */
const DEBUG_KEYS = new Map<string, Action>([
  ["F3", toggleOverlay],
  [
    "F4",
    (game) => {
      if (game.screen === "run") spawnStress(game.world, STRESS_COUNT);
    },
  ],
  [
    "F6",
    (game) => {
      if (game.screen === "run") spawnTestPickups(game.world);
    },
  ],
]);

/** A held key, or a press a screen has used: one that closed on it must not pause the run behind it. */
const spent = (e: KeyboardEvent): boolean => e.repeat || e.defaultPrevented;

function onKey(e: KeyboardEvent, game: Game, meter: Meter): void {
  if (spent(e)) return;
  SHORTCUTS.get(e.code)?.(game, meter);
  const debugKey = DEBUG_KEYS.get(e.code);
  if (!debugKey) return;
  e.preventDefault();
  debugKey(game, meter);
}

export function bindControls(game: Game, meter: Meter): void {
  window.addEventListener("keydown", (e) => onKey(e, game, meter));
  // Don't let a run carry on in a tab nobody is looking at.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return;
    game.setPaused(true);
    game.persist();
  });
  window.addEventListener("pagehide", () => game.persist());
}
