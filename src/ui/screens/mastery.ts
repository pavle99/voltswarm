/** The Workshop's Mastery tab: a card per weapon with its four ranks. */
import {
  MASTERY_COSTS,
  MASTERY_MAX,
  masteryMet,
  masteryNeed,
  READY_RANK,
  SIGNATURE_RANK,
  SLOT_RANK,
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
}

function rankInfo(weapon: WeaponId, rank: number): Rank {
  if (rank === SIGNATURE_RANK) {
    const mod = SIGNATURE_MODS[weapon];
    const { name, description } = MOD_INFO[mod];
    const about = `A mod only this weapon gets. ${description}`;
    return { name: `${name} mod`, art: mod, about };
  }
  if (rank === READY_RANK) {
    const about = "When this weapon evolves, choose a mod for it at once, if it has room for one.";
    return { name: "Ready-made", art: "copy", about };
  }
  if (rank === SLOT_RANK) {
    return { name: "Third mod", art: "slot", about: "This weapon has room for a third mod." };
  }
  const form = THIRD[weapon];
  const { name, description } = EVOLUTIONS[form];
  return { name: `${name} form`, art: form, about: `A third evolution to choose. ${description}` };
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

/** Turns a tip the other way if the edge of the scrolled part would cut it off. */
function fitTip(row: HTMLElement, tip: HTMLElement): void {
  row.classList.remove("vs-tier-up", "vs-tier-down");
  const view = row.closest(".vs-scroll")?.getBoundingClientRect();
  if (!view) return;
  const { top, bottom } = tip.getBoundingClientRect();
  if (bottom > view.bottom) row.classList.add("vs-tier-up");
  else if (top < view.top) row.classList.add("vs-tier-down");
}

function rankRow(profile: Profile, weapon: WeaponId, rank: number): HTMLElement {
  const state = rankState(profile, weapon, rank);
  const { name, art, about } = rankInfo(weapon, rank);
  const note = state === "owned" ? "✓ Owned" : needLine(profile, weapon, rank);
  const row = el("li", `vs-tier vs-tier-${state}`, icon(art), el("b", "", name), el("small", "", note));
  const tip = el("span", "vs-tier-tip", about);
  tip.id = `vs-tier-${weapon}-${rank}`;
  tip.setAttribute("role", "tooltip");
  row.append(tip);
  // Reachable by keyboard and touch too.
  row.tabIndex = 0;
  row.setAttribute("aria-describedby", tip.id);
  row.addEventListener("pointerenter", () => fitTip(row, tip));
  row.addEventListener("focus", () => fitTip(row, tip));
  return row;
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

function sellButton(profile: Profile, weapon: WeaponId, onUnmaster: (weapon: WeaponId) => void): HTMLButtonElement {
  const rank = profile.mastery.ranks[weapon] ?? 0;
  const sell = button("vs-button vs-sell", () => onUnmaster(weapon), "↺");
  sell.disabled = !rank;
  sell.dataset.choice = `unmaster-${weapon}`;
  sell.title = rank ? `Refund one rank: +${MASTERY_COSTS[rank - 1]} Charge` : "Nothing to refund";
  sell.setAttribute("aria-label", `${WEAPON_INFO[weapon].name} mastery. ${sell.title}`);
  return sell;
}

interface MasteryCallbacks {
  onMaster(weapon: WeaponId): void;
  onUnmaster(weapon: WeaponId): void;
}

function card(profile: Profile, weapon: WeaponId, callbacks: MasteryCallbacks): HTMLElement {
  const ranks = [SIGNATURE_RANK, READY_RANK, THIRD_RANK, SLOT_RANK];
  const owned = profile.mastery.ranks[weapon] ?? 0;
  const buy = buyButton(profile, weapon, (id) => callbacks.onMaster(id));
  const sell = sellButton(profile, weapon, (id) => callbacks.onUnmaster(id));
  return el(
    "div",
    "vs-mastery",
    el("div", "vs-mastery-head", icon(weapon), el("b", "", WEAPON_INFO[weapon].name), pips(owned, MASTERY_MAX)),
    el("ol", "vs-tiers", ...ranks.map((rank) => rankRow(profile, weapon, rank))),
    el("div", "vs-trade", buy, sell),
  );
}

export function masteryTab(profile: Profile, callbacks: MasteryCallbacks): HTMLElement {
  return el(
    "div",
    "vs-mastery-tab",
    el(
      "p",
      "vs-muted",
      "Hover a rank to see what it does. Ranks add choices, not damage, and are bought in order. The daily run has none.",
    ),
    el("div", "vs-mastery-grid", ...START_WEAPONS.map((id) => card(profile, id, callbacks))),
  );
}
