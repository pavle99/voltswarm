/** Saves progress in the browser. Storage can be blocked or full: the game then just forgets. */
import { parseSettings, type Settings } from "./settings.ts";
import { parseProfile, type Profile } from "./sim/meta/meta.ts";
import { restoreRun, serializeRun } from "./sim/meta/save.ts";
import type { World } from "./sim/types.ts";

const KEY = "voltswarm.profile";

export function loadProfile(): Profile {
  try {
    return parseProfile(JSON.parse(localStorage.getItem(KEY) ?? "null"));
  } catch {
    return parseProfile(null);
  }
}

export function saveProfile(profile: Profile): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(profile));
  } catch {
    // Nothing to do: the profile stays in memory for this visit.
  }
}

const SETTINGS_KEY = "voltswarm.settings";

export function loadSettings(): Settings {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null"));
  } catch {
    return parseSettings(null);
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // They then last for this visit only.
  }
}

const RUN_KEY = "voltswarm.run";

/** The run left unfinished, if any. */
export function loadRun(): World | null {
  try {
    const text = localStorage.getItem(RUN_KEY);
    return text ? restoreRun(text) : null;
  } catch {
    return null;
  }
}

export function saveRun(world: World): void {
  try {
    localStorage.setItem(RUN_KEY, serializeRun(world));
  } catch {
    // Better no save than a stale one that would undo progress.
    clearRun();
  }
}

export function clearRun(): void {
  try {
    localStorage.removeItem(RUN_KEY);
  } catch {
    // Storage is blocked, so there is nothing saved either.
  }
}
