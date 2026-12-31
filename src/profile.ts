/** Saves progress in the browser. Storage can be blocked or full: the game then just forgets. */
import { VERSION } from "./release-notes.ts";
import { parseSettings, type Settings } from "./settings.ts";
import { parseHistory, type HistoryEntry } from "./sim/meta/history.ts";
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

const HISTORY_KEY = "voltswarm.history";

/** Finished runs, newest first. Kept apart from the profile, so trouble here can't harm it. */
export function loadHistory(): HistoryEntry[] {
  try {
    return parseHistory(JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "null"));
  } catch {
    return [];
  }
}

export function saveHistory(history: HistoryEntry[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    // The run is then missing from the history, and nothing else.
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

const SEEN_KEY = "voltswarm.seen";

/**
 * The version whose notes were last seen, or null for someone who played before this was kept. A new player has
 * missed nothing, so they start at the current one. Ask before anything else is saved.
 */
export function loadSeenVersion(): string | null {
  try {
    const seen = localStorage.getItem(SEEN_KEY);
    if (seen !== null) return seen;
    if ([KEY, SETTINGS_KEY, RUN_KEY].some((key) => localStorage.getItem(key) !== null)) return null;
  } catch {
    // Storage is blocked: better no dot than one that comes back every visit.
    return VERSION;
  }
  saveSeenVersion();
  return VERSION;
}

/** The notes have been seen up to the current version. */
export function saveSeenVersion(): void {
  try {
    localStorage.setItem(SEEN_KEY, VERSION);
  } catch {
    // They then show as unread again next visit.
  }
}
