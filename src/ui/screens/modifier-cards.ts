/** The modifier cards of Run setup: a click switches one on or off, and the ranked ones carry their ranks. */
import { maxRank, MODIFIER_IDS, MODIFIERS, modifierInfo, pickOf, RANK_NUMERALS } from "../../sim/meta/modifiers.ts";
import type { ModifierId } from "../../sim/meta/rules.ts";
import { button, el, formatMultiplier } from "../dom.ts";
import { icon } from "../icons.ts";

/** The modifiers switched on, each with its rank. */
export type Chosen = Map<ModifierId, number>;

function rankButtons(id: ModifierId, choose: (rank: number) => void): HTMLButtonElement[] {
  return RANK_NUMERALS.slice(1, maxRank(id) + 1).map((numeral, i) => {
    const b = button("vs-mod-tier", () => choose(i + 1), numeral);
    b.setAttribute("aria-label", MODIFIERS[id].name + numeral);
    b.dataset.choice = `mod-${id}-${i + 1}`;
    return b;
  });
}

function modifierCard(id: ModifierId, chosen: Chosen, onChange: () => void): HTMLElement {
  const name = el("span", "vs-mod-name");
  const bonus = el("span", "vs-mod-bonus");
  const text = el("span", "vs-mod-text");
  const ranks = maxRank(id) > 1 ? rankButtons(id, (rank) => set(rank)) : [];
  const card = button("vs-mod", () => set(chosen.has(id) ? 0 : 1), icon(id), name, bonus, text);
  card.dataset.choice = `mod-${id}`;

  /** Shows the chosen rank, or the first while it is off. */
  const show = (): void => {
    const rank = chosen.get(id) ?? 0;
    const info = modifierInfo(pickOf(id, rank || 1));
    name.textContent = info.name;
    bonus.textContent = formatMultiplier(info.factor);
    text.textContent = info.description;
    card.setAttribute("aria-pressed", String(rank > 0));
    ranks.forEach((b, i) => b.setAttribute("aria-pressed", String(rank === i + 1)));
  };
  const set = (rank: number): void => {
    if (rank) chosen.set(id, rank);
    else chosen.delete(id);
    show();
    onChange();
  };
  show();

  if (!ranks.length) return card;
  const row = el("div", "vs-mod-tiers", el("span", "", "Rank"), ...ranks);
  return el("div", "vs-mod-ranked", card, row);
}

export function modifierCards(chosen: Chosen, onChange: () => void): HTMLElement {
  return el("div", "vs-mods", ...MODIFIER_IDS.map((id) => modifierCard(id, chosen, onChange)));
}
