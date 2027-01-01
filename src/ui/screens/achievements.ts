/** The Achievements screen, and the start screen's note on goals credited from a saved profile. */
import {
  ACHIEVEMENT_GROUPS,
  ACHIEVEMENT_IDS,
  ACHIEVEMENTS,
  type AchievementGroup,
  type AchievementId,
  type Progress,
  rewardFor,
} from "../../sim/meta/achievements.ts";
import type { Credit } from "../../sim/meta/credit.ts";
import type { Profile } from "../../sim/meta/meta.ts";
import { START_WEAPONS } from "../../sim/meta/start-weapons.ts";
import { MOD_INFO } from "../../sim/mods/info.ts";
import { WEAPON_INFO } from "../../sim/upgrades/weapon-info.ts";
import { button, el, formatTime } from "../dom.ts";
import { number } from "../meta.ts";
import { heading, scroller } from "../pieces.ts";

const PROGRESS_TEXT: Record<Progress["unit"], (value: number, goal: number) => string> = {
  seconds: (value, goal) => `Best ${formatTime(value)} of ${formatTime(goal)}`,
  // Rounded up, so a time just over the limit never reads as within it.
  fight: (value, goal) => `Fastest ${Math.ceil(value)} s, needs ${goal} s`,
  threat: (value, goal) => `Best win: Threat ${value} of ${goal}`,
  weapons: (value, goal) => `${value} of ${goal} weapons`,
};

function bar(value: number, goal: number): HTMLElement {
  const fill = el("i", "");
  fill.style.width = `${Math.min(100, (100 * value) / goal)}%`;
  return el("span", "vs-goal-bar", fill);
}

/** How far along an open goal is, and for the armory which weapons are left. */
function progressLines(profile: Profile, progress: Progress): HTMLElement[] {
  const { value, goal, unit } = progress;
  const filled = unit === "fight" ? bar(goal, value) : bar(value, goal);
  const lines = [filled, el("small", "", PROGRESS_TEXT[unit](value, goal))];
  if (unit === "weapons" && value > 0) {
    const left = START_WEAPONS.filter((id) => !profile.weaponWins.includes(id)).map((id) => WEAPON_INFO[id].name);
    lines.push(el("small", "", `Left: ${left.join(", ")}`));
  }
  return lines;
}

/** The weapon mod a goal opens, if it opens one. */
function modLine(id: AchievementId, done: boolean): string {
  const { opens } = ACHIEVEMENTS[id];
  if (!opens) return "";
  return `${done ? "Opened" : "Opens"} the ${MOD_INFO[opens].name} mod`;
}

/** Where a goal came from, or how far along it is. */
function goalNotes(profile: Profile, id: AchievementId, done: boolean): HTMLElement[] {
  if (profile.credited.includes(id)) return [el("small", "", "Credited from your records")];
  const progress = done ? null : ACHIEVEMENTS[id].progress?.(profile);
  return progress ? progressLines(profile, progress) : [];
}

function goalCard(profile: Profile, id: AchievementId): HTMLElement {
  const { name, description, reward } = ACHIEVEMENTS[id];
  const done = profile.achievements.includes(id);
  const mod = modLine(id, done);
  const card = el(
    "li",
    done ? "vs-goal-card vs-done" : "vs-goal-card",
    el("b", "", `${done ? "✓" : "○"} ${name}`),
    el("span", "vs-goal-reward", `+${reward}`),
    el("p", "", description),
    ...(mod ? [el("small", "vs-goal-mod", mod)] : []),
    ...goalNotes(profile, id, done),
  );
  const says = `${name}, ${done ? "done" : "open"}. ${description} ${reward} Charge`;
  card.setAttribute("aria-label", mod ? `${says}. ${mod}` : says);
  return card;
}

function groupSection(profile: Profile, group: AchievementGroup): HTMLElement {
  const ids = ACHIEVEMENT_IDS.filter((id) => ACHIEVEMENTS[id].group === group);
  const earned = ids.filter((id) => profile.achievements.includes(id)).length;
  return el(
    "section",
    "vs-goal-group",
    el("h3", "", `${ACHIEVEMENT_GROUPS[group]} · ${earned}/${ids.length}`),
    el("ul", "vs-goal-grid", ...ids.map((id) => goalCard(profile, id))),
  );
}

export function achievementsPanel(profile: Profile, onBack: () => void): HTMLElement {
  const back = button("vs-button vs-primary", onBack, "Back");
  back.dataset.choice = "back";
  const count = `${profile.achievements.length} of ${ACHIEVEMENT_IDS.length} earned`;
  const charge = `${number(rewardFor(profile.achievements))} of ${number(rewardFor(ACHIEVEMENT_IDS))} Charge`;
  const groups = Object.keys(ACHIEVEMENT_GROUPS) as AchievementGroup[];
  return el(
    "div",
    "vs-panel vs-menu vs-achievements",
    heading("h2", "Achievements"),
    el("p", "vs-muted", `${count} · ${charge}`),
    scroller(...groups.map((group) => groupSection(profile, group))),
    back,
  );
}

export function creditNote({ achieved, earned, bounty }: Credit, onClose: () => void): HTMLElement {
  const close = button("vs-toggle", onClose, "OK");
  close.dataset.choice = "credit-ok";
  return el(
    "div",
    "vs-credit",
    el("b", "", `+${number(earned)} Charge for what you had already done`),
    el(
      "p",
      "",
      [...achieved.map((id) => ACHIEVEMENTS[id].name), ...(bounty ? [`Bounties for past wins (+${bounty})`] : [])].join(
        " · ",
      ),
    ),
    close,
  );
}
