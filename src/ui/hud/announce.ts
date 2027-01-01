/** The boss warning and name card. Above the arena, under every menu, and clear of the ship. */
import "./announce.css";
import type { BossKind } from "../../sim/bosses/fight.ts";
import { BOSSES } from "../../sim/meta/meta.ts";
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
  /** Two bosses arrived: the card sits lower, clear of what is under their two health bars. */
  pair?: boolean;
}

/** Shown when a won run goes on. */
export const ENDLESS_CARD: BossCard = { name: "Endless", title: "Hold on as long as you can" };

export const REAVER_CARD: BossCard = { name: "The Reaver", title: "Hunter of the swarm" };

/** In the order of their health bars. */
export const BOSS_CARDS: Record<BossKind, BossCard> = {
  sunderer: { name: "The Sunderer", title: "Breaker of the Rift" },
  turbine: { name: "The Turbine", title: "Engine of the Foundry" },
  core: { name: BOSSES.core.name, title: "Heart of the Grid" },
  matriarch: { name: BOSSES.matriarch.name, title: "Mother of the swarm" },
};

/** One card for whoever arrived, both names on it if two did. */
export function arrivalCard(kinds: readonly BossKind[]): BossCard {
  if (kinds.length === 1) return BOSS_CARDS[kinds[0]];
  return { name: kinds.map((kind) => BOSS_CARDS[kind].name).join(" + "), title: "Destroy them both", pair: true };
}

/** Its partner fell, and it fights on. */
export const rageCard = (kind: BossKind): BossCard => ({ name: BOSS_CARDS[kind].name, title: "Alone and enraged" });

export function createAnnouncer(root: HTMLElement) {
  const coming = el("span");
  const warning = el("div", "vs-warning", el("b", "", "Warning"), coming);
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
    /** `bosses` is how many are on their way. */
    warn(show: boolean, flash: boolean, bosses = 1): void {
      coming.textContent = bosses > 1 ? "Two bosses are coming" : "Something big is coming";
      warning.hidden = !show;
      warning.classList.toggle("vs-steady", !flash);
    },
    arrive(boss: BossCard): void {
      const elite = boss.color !== undefined;
      // An elite is the smaller news: the boss warning and a boss's card stay.
      if (elite && left > 0 && !card.classList.contains("vs-elitecard")) return;
      if (!elite) warning.hidden = true;
      card.classList.toggle("vs-elitecard", elite);
      card.classList.toggle("vs-paircard", boss.pair === true);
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
