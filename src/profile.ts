/** Saves progress in the browser. Storage can be blocked or full: the game then just forgets. */
import { parseProfile, type Profile } from './sim/meta.ts';

const KEY = 'voltswarm.profile';

export function loadProfile(): Profile {
  try {
    return parseProfile(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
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
