/** The boss warning and name card. Above the arena, under every menu, and clear of the ship. */
import "./announce.css";
import { BOSSES, type BossId } from "../../sim/meta/meta.ts";
import type { World } from "../../sim/types.ts";
import { el } from "../dom.ts";

/** Real seconds the name card stays up. */
const CARD_SECONDS = 2.6;

export interface BossCard {
  name: string;
  title: string;
  /** A smaller card in this colour, for an elite. */
  color?: string;
  /** A line under the name: what an elite is about to try. */
  hint?: string;
}

/** Shown when a won run goes on. */
export const ENDLESS_CARD: BossCard = { name: "Endless", title: "Hold on as long as you can" };

export const REAVER_CARD: BossCard = { name: "The Reaver", title: "Hunter of the swarm" };

const TITLES: Record<BossId, string> = { core: "Heart of the Grid", matriarch: "Mother of the swarm" };

export function bossCard(world: World): BossCard {
  if (world.loadout.stage === "rift") return { name: "The Sunderer", title: "Breaker of the Rift" };
  if (world.loadout.stage === "foundry") return { name: "The Turbine", title: "Engine of the Foundry" };
  return { name: BOSSES[world.loadout.boss].name, title: TITLES[world.loadout.boss] };
}

export function createAnnouncer(root: HTMLElement) {
  const warning = el("div", "vs-warning", el("b", "", "Warning"), el("span", "", "Something big is coming"));
  const name = el("b");
  const title = el("span");
  const hint = el("small");
  const card = el("div", "vs-bosscard", title, name, hint);
  card.setAttribute("role", "status");
  warning.setAttribute("role", "status");
  warning.hidden = true;
  card.hidden = true;
  // First, so that menus and overlays draw over it.
  root.prepend(warning, card);
  let left = 0;

  return {
    warn(show: boolean, flash: boolean): void {
      warning.hidden = !show;
      warning.classList.toggle("vs-steady", !flash);
    },
    arrive(boss: BossCard): void {
      const elite = boss.color !== undefined;
      // An elite is the smaller news: the boss warning and a boss's card stay.
      if (elite && left > 0 && !card.classList.contains("vs-elitecard")) return;
      if (!elite) warning.hidden = true;
      card.classList.toggle("vs-elitecard", elite);
      card.style.setProperty("--vs-elite", boss.color ?? "");
      name.textContent = boss.name;
      title.textContent = boss.title;
      hint.textContent = boss.hint ?? "";
      hint.hidden = !boss.hint;
      card.hidden = false;
      left = CARD_SECONDS;
    },
    /** Advances by real seconds; pass 0 while paused. */
    tick(dt: number): void {
      if (left <= 0) return;
      left -= dt;
      if (left <= 0) card.hidden = true;
    },
    clear(): void {
      left = 0;
      card.hidden = true;
      warning.hidden = true;
    },
  };
}
