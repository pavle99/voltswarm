/** What a cache shows: first the forms of a weapon that is ready to evolve, then the upgrades it gives. */
import type { EvolutionId, Offer, World } from "../../sim/types.ts";
import { cacheForms } from "../../sim/upgrades/cache.ts";
import { EVOLUTIONS } from "../../sim/upgrades/evolutions.ts";
import { WEAPON_INFO } from "../../sim/upgrades/weapon-info.ts";
import { button, el } from "../dom.ts";
import { heading } from "../pieces.ts";
import { offerCard } from "./cards.ts";

const METALS = ["bronze", "silver", "gold"];

/** The metal it had on the ground, however many upgrades are still inside. */
function metalOf(world: World | null, upgrades: number): string {
  const size = world?.chestSizes[0] || upgrades;
  return METALS[Math.min(Math.max(size, 1), METALS.length) - 1];
}

const wrap = (metal: string, ...children: HTMLElement[]): HTMLElement =>
  el("div", `vs-levelup-wrap vs-chest-wrap vs-chest-${metal}`, ...children);

function followNote(upgrades: number): string {
  if (upgrades === 0) return "";
  return upgrades === 1 ? ". Another upgrade follows" : `. ${upgrades} more upgrades follow`;
}

/** The screen and what is selected on it. `take` gets the form picked, or nothing for the whole cache. */
export function cachePanel(world: World | null, reward: readonly Offer[], take: (form?: number) => void) {
  const forms = cacheForms(reward);
  if (forms.length > 0) return formsPanel(world, forms, reward.length - forms.length, take);

  const metal = metalOf(world, reward.length);
  const cards = el("div", "vs-cards", ...reward.map((offer, i) => offerCard(world, offer, i, () => take(), reward)));
  // No number keys on these: there is nothing to choose between.
  cards.querySelectorAll(".vs-key").forEach((key) => key.remove());
  const several = reward.length > 1;
  const collect = button("vs-button vs-primary", () => take(), several ? "Collect all" : "Collect");
  const hint = el("p", "vs-hint", several ? `${reward.length} free upgrades` : "A free upgrade");
  return { panel: wrap(metal, heading("h2", `${metal} cache`), hint, cards, collect), selected: collect };
}

/** One thing to decide, so the rest of the cache waits and nothing here takes a form by itself. */
function formsPanel(world: World | null, forms: readonly Offer[], rest: number, take: (form: number) => void) {
  const metal = metalOf(world, rest + 1);
  const { weapon } = EVOLUTIONS[forms[0].id as EvolutionId];
  const cards = forms.map((offer, i) => offerCard(world, offer, i, take));
  const panel = wrap(
    metal,
    heading("h2", `${WEAPON_INFO[weapon].name} evolves`),
    el("p", "vs-chest-from", `From this ${metal} cache: choose one form${followNote(rest)}`),
    el("div", "vs-cards", ...cards),
    el("p", "vs-hint", "Click a card, press its number, or use ← → and Space"),
  );
  return { panel, selected: cards[0] };
}
