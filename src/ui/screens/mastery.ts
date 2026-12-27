/** The Workshop's Mastery tab: a card per weapon with its three ranks. */
import {
  MASTERY_COSTS,
  MASTERY_MAX,
  masteryMet,
  masteryNeed,
  READY_RANK,
  SIGNATURE_RANK,
  THIRD_RANK,
} from "../../sim/meta/mastery.ts";
import type { Profile } from "../../sim/meta/meta.ts";
import { START_WEAPONS } from "../../sim/meta/start-weapons.ts";
import { MOD_INFO, SIGNATURE_MODS } from "../../sim/mods/info.ts";
import type { WeaponId } from "../../sim/types.ts";
import { EVOLUTIONS, THIRD } from "../../sim/upgrades/evolutions.ts";
import { WEAPON_INFO } from "../../sim/upgrades/weapon-info.ts";
import { pips } from "../build.ts";
import { button, el } from "../dom.ts";
import { icon, type IconName } from "../icons.ts";

interface Rank {
  name: string;
  art: IconName;
  /** In full, for the hover text. */
  about: string;
  /** What it does, for the card of a rank that is next to be bought. */
  blurb: string;
}

function rankInfo(weapon: WeaponId, rank: number): Rank {
  if (rank === SIGNATURE_RANK) {
    const mod = SIGNATURE_MODS[weapon];
    const { name, description } = MOD_INFO[mod];
    const about = `A mod only this weapon gets. ${description}`;
    return { name: `${name} mod`, art: mod, about, blurb: `New mod: ${description}` };
  }
  if (rank === READY_RANK) {
    const about = "When this weapon evolves, choose a mod for it at once, if it has room for one.";
    return { name: "Ready-made", art: "copy", about, blurb: "Evolving it gives a mod choice at once." };
  }
  const form = THIRD[weapon];
  const { name, description } = EVOLUTIONS[form];
  return { name: `${name} form`, art: form, about: `A third evolution to choose. ${description}`, blurb: description };
}

/** What a rank not yet bought asks for, and how far the profile is. */
function needLine(profile: Profile, weapon: WeaponId, rank: number): string {
  const { have, need } = masteryNeed(profile, weapon, rank);
  const { name, maxLevel } = WEAPON_INFO[weapon];
  if (rank === SIGNATURE_RANK) return have ? `${name} has reached Lv ${maxLevel}` : `Take ${name} to Lv ${maxLevel}`;
  const wins = need === 1 ? "Win with it evolved" : `Win ${need}× with it evolved`;
  return `${wins} · ${have}/${need}`;
}

function rankState(profile: Profile, weapon: WeaponId, rank: number): "owned" | "met" | "unmet" {
  if ((profile.mastery.ranks[weapon] ?? 0) >= rank) return "owned";
  return masteryMet(profile, weapon, rank) ? "met" : "unmet";
}

function rankRow(profile: Profile, weapon: WeaponId, rank: number): HTMLElement {
  const state = rankState(profile, weapon, rank);
  const { name, art, about } = rankInfo(weapon, rank);
  const note = state === "owned" ? "✓ Owned" : needLine(profile, weapon, rank);
  const row = el("li", `vs-tier vs-tier-${state}`, icon(art), el("b", "", name), el("small", "", note));
  row.title = about;
  return row;
}

/** What buying the next rank would open, so it can be read without hovering. */
function nextLine(weapon: WeaponId, rank: number): HTMLElement {
  return el("p", "vs-next-rank", rank >= MASTERY_MAX ? "Every rank is yours." : rankInfo(weapon, rank + 1).blurb);
}

function buyLabel(rank: number): string {
  if (rank >= MASTERY_MAX) return "Mastered";
  return `Buy · ${MASTERY_COSTS[rank]}`;
}

function buyButton(profile: Profile, weapon: WeaponId, onMaster: (weapon: WeaponId) => void): HTMLButtonElement {
  const rank = profile.mastery.ranks[weapon] ?? 0;
  const buy = button("vs-button vs-buy", () => onMaster(weapon), buyLabel(rank));
  buy.disabled = rank >= MASTERY_MAX || profile.charge < MASTERY_COSTS[rank] || !masteryMet(profile, weapon, rank + 1);
  buy.dataset.choice = `master-${weapon}`;
  const { name } = WEAPON_INFO[weapon];
  buy.setAttribute("aria-label", `${name} mastery: ${buyLabel(rank)}`);
  return buy;
}

function card(profile: Profile, weapon: WeaponId, onMaster: (weapon: WeaponId) => void): HTMLElement {
  const ranks = [SIGNATURE_RANK, READY_RANK, THIRD_RANK];
  const owned = profile.mastery.ranks[weapon] ?? 0;
  return el(
    "div",
    "vs-mastery",
    el("div", "vs-mastery-head", icon(weapon), el("b", "", WEAPON_INFO[weapon].name), pips(owned, MASTERY_MAX)),
    el("ol", "vs-tiers", ...ranks.map((rank) => rankRow(profile, weapon, rank))),
    nextLine(weapon, owned),
    buyButton(profile, weapon, onMaster),
  );
}

export function masteryTab(profile: Profile, onMaster: (weapon: WeaponId) => void): HTMLElement {
  return el(
    "div",
    "vs-mastery-tab",
    el("p", "vs-muted", "Ranks add choices, not damage. Bought in order and kept. The daily run has none."),
    el("div", "vs-mastery-grid", ...START_WEAPONS.map((id) => card(profile, id, onMaster))),
  );
}
