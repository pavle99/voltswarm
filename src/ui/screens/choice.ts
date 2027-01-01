/** The level-up and chest screens: picking a card, rerolling, banishing and locking. */
import type { Offer, World } from "../../sim/types.ts";
import { isBoon } from "../../sim/upgrades/boon-info.ts";
import { cacheForms } from "../../sim/upgrades/cache.ts";
import { shrineAdds } from "../../sim/upgrades/mythic-offer.ts";
import { SLOTS, slotsUsed } from "../../sim/upgrades/slots.ts";
import { canBanish, canLock, waitingCount } from "../../sim/upgrades/upgrades.ts";
import { arrowStep, button, el } from "../dom.ts";
import { heading } from "../pieces.ts";
import type { Screen } from "../screen.ts";
import type { Charges, UiCallbacks } from "../types.ts";
import { cachePanel } from "./cache.ts";
import { offerCard, selectCard } from "./cards.ts";

/** Level-up ignores input this long, so a held key or stray click can't pick. */
const PICK_DELAY_MS = 300;

const CONFIRM_KEYS = new Set(["Space", "Enter", "NumpadEnter"]);

const HINTS = {
  take: "Click a card, press its number, or use ← → and Space",
  banish: "Pick the upgrade to remove from this run",
  banishBoon: "Pick the upgrade no later Overdrive should offer. You keep what it gave you",
  lock: "Pick a card to keep for later, or a locked one to release it",
};

/** A choice of Mythics, mods or endless upgrades never holds other cards. */
type Sort = "level" | "mythic" | "mod" | "boon";

function sortOf(offers: readonly Offer[]): Sort {
  if (offers.some(isBoon)) return "boon";
  const kind = offers[0]?.kind;
  return kind === "mythic" || kind === "mod" ? kind : "level";
}

const WRAP: Record<Sort, string> = {
  level: "vs-levelup-wrap",
  mythic: "vs-levelup-wrap vs-mythic-choice",
  mod: "vs-levelup-wrap vs-mod-choice",
  boon: "vs-levelup-wrap vs-boon-choice",
};

function mythicHint(world: World | null): string {
  const slot = world ? slotsUsed(world, "mythic") + 1 : 1;
  const shrine = world && shrineAdds(world) ? ". One slot is for a shrine" : "";
  return `Mythic ${slot} of ${SLOTS.mythic} for this run${shrine}`;
}

/** What stands above the cards. */
function levelUpHead(offers: readonly Offer[], world: World | null): HTMLElement[] {
  if (sortOf(offers) === "level") return [heading("h2", "Level up")];
  if (sortOf(offers) === "boon") {
    const often = world?.endless ? "every level" : "every third level";
    const aside = world?.held.length ? ". Cards you locked before wait for a normal level-up" : "";
    const hint = `With everything built, ${often} is a choice. A card locked here waits for the next one${aside}`;
    return [heading("h2", "Overdrive"), el("p", "vs-boon-slot", hint)];
  }
  if (sortOf(offers) === "mod") {
    return [heading("h2", "Weapon mod"), el("p", "vs-mod-slot", "Change how a weapon behaves. Two to a weapon")];
  }
  const [title, hint] = world?.rebirth
    ? ["Phoenix Core saved you", "It burned out. Choose a Mythic in its place"]
    : ["Choose a Mythic", mythicHint(world)];
  return [heading("h2", title), el("p", "vs-mythic-slot", hint)];
}

/** With level-ups opened by the player: how many this one and those behind it come to. */
function leftNote(world: World | null): HTMLElement[] {
  return world?.queue.hold ? [el("p", "vs-left", `${waitingCount(world)} left to choose`)] : [];
}

type Tool = "banish" | "lock";

/** An evolution or a locked card stays through a reroll. */
const stays = (offer: Offer): boolean => !!offer.locked || offer.kind === "evolution";

const healOnly = (offers: readonly Offer[]): boolean => offers[0]?.kind === "heal";

/** Space or Enter on a card or on nothing; other buttons (Reroll, Collect) handle these keys themselves. */
function takesCard(e: KeyboardEvent, at: number): boolean {
  return CONFIRM_KEYS.has(e.code) && !(at < 0 && e.target instanceof HTMLButtonElement);
}

/** `enterDelay` is how long Space and Enter are ignored on a fresh screen. */
export function createChoices(screen: Screen, callbacks: UiCallbacks, latest: () => World | null, enterDelay: number) {
  let offerCount = 0;
  let picked = false;
  /** What clicking a card does instead of taking it. */
  let tool: Tool | null = null;
  let charges: Charges = { rerolls: 0, banishes: 0, locks: 0 };
  let offered: Offer[] = [];
  /** How many forms of an evolution the open cache asks to choose from. */
  let forms = 0;

  const settled = (): boolean => screen.age() >= PICK_DELAY_MS;
  const idle = (): boolean => screen.mode() === "levelup" && !picked;
  const anyLocked = (): boolean => offered.some((o) => o.locked);

  /** Whether the tool does anything to this card. */
  const works: Record<Tool, (offer: Offer) => boolean> = {
    banish: (offer) => {
      const world = latest();
      return world !== null && canBanish(world, offer);
    },
    lock: canLock,
  };

  const usable = {
    // A Repair card is all there is: a reroll would be refused, after the screen had stopped listening.
    reroll: (): boolean => charges.rerolls > 0 && !healOnly(offered) && !offered.every(stays),
    banish: (): boolean => charges.banishes > 0 && offered.some(works.banish),
    lock: (): boolean => offered.some(canLock) && (charges.locks > 0 || anyLocked()),
  };

  /** Takes one of the forms on screen, or the whole cache when it shows none. */
  function claim(form?: number): void {
    if (screen.mode() !== "chest" || picked || !settled()) return;
    const open = forms > 0;
    if (open && (form === undefined || form >= forms)) return;
    picked = true;
    callbacks.onClaim(open ? form : undefined);
  }

  const take = {
    take(index: number): void {
      picked = true;
      callbacks.onChoose(index);
    },
    // A card the tool would be wasted on does nothing.
    banish(index: number): void {
      if (!works.banish(offered[index])) return;
      picked = true;
      callbacks.onBanish(index);
    },
    lock(index: number): void {
      if (!canLock(offered[index])) return;
      callbacks.onLock(index);
      setTool(null);
    },
  };

  const accepts = (index: number): boolean => idle() && index < offerCount && settled();

  function pick(index: number): void {
    if (screen.mode() === "chest") claim(index);
    else if (accepts(index)) take[tool ?? "take"](index);
  }

  function reroll(): void {
    if (idle() && usable.reroll() && settled()) {
      picked = true;
      callbacks.onReroll();
    }
  }

  function later(): void {
    if (idle() && latest()?.queue.hold && settled()) {
      picked = true;
      callbacks.onLater();
    }
  }

  function paintTool(): void {
    const wrap = screen.overlay.querySelector(".vs-levelup-wrap");
    wrap?.classList.toggle("vs-banishing", tool === "banish");
    wrap?.classList.toggle("vs-locking", tool === "lock");
    screen.overlay.querySelectorAll(".vs-card").forEach((card, i) => {
      card.classList.toggle("vs-off", tool !== null && !works[tool](offered[i]));
      card.classList.toggle("vs-locked", !!offered[i].locked);
    });
  }

  function paintHint(): void {
    const hint = screen.overlay.querySelector(".vs-hint");
    if (!hint) return;
    hint.textContent = HINTS[tool === "banish" && sortOf(offered) === "boon" ? "banishBoon" : (tool ?? "take")];
  }

  function setTool(next: Tool | null): void {
    if (screen.mode() !== "levelup" || (next && !usable[next]())) return;
    tool = next;
    paintTool();
    paintHint();
    refreshTools();
  }

  const toggleTool = (next: Tool): void => setTool(tool === next ? null : next);

  function refreshTool(name: keyof typeof usable, count: number): void {
    const b = screen.overlay.querySelector<HTMLButtonElement>(`.vs-tool-${name}`);
    if (!b) return;
    b.disabled = !usable[name]();
    b.setAttribute("aria-pressed", String(tool === name));
    b.querySelector("b")!.textContent = String(count);
    // Out of charges, which looks different from having nothing here to use one on.
    const spent = count === 0 && b.disabled;
    b.classList.toggle("vs-spent", spent);
    b.querySelector<HTMLElement>(".vs-spent-note")!.hidden = !spent;
  }

  function refreshTools(): void {
    refreshTool("reroll", charges.rerolls);
    refreshTool("banish", charges.banishes);
    refreshTool("lock", charges.locks);
  }

  function chargeButtons(): HTMLElement[] {
    if (healOnly(offered)) return [];
    const make = (name: string, label: string, key: string, onClick: () => void) =>
      button(
        `vs-toggle vs-tool-${name}`,
        onClick,
        el("span", "", label),
        el("b"),
        el("span", "vs-spent-note", "used up"),
        el("kbd", "", key),
      );
    return [
      make("reroll", "Reroll", "R", reroll),
      make("banish", "Banish", "B", () => toggleTool("banish")),
      ...(sortOf(offered) === "level" || sortOf(offered) === "boon"
        ? [make("lock", "Lock", "C", () => toggleTool("lock"))]
        : []),
    ];
  }

  /** The buttons under the cards, if there are any. */
  function tools(): HTMLElement[] {
    const buttons = chargeButtons();
    if (latest()?.queue.hold)
      buttons.push(button("vs-toggle vs-later", later, el("span", "", "Later"), el("kbd", "", "Esc")));
    return buttons.length > 0 ? [el("div", "vs-row", ...buttons)] : [];
  }

  const cardFor = (offer: Offer, index: number): HTMLButtonElement => offerCard(latest(), offer, index, pick);

  const canSwap = (cards: number, offers: number): boolean =>
    screen.mode() === "levelup" && tool === "banish" && cards === offers;

  /** The cards on screen, so that only the ones that change are redrawn. */
  function swapCards(offers: Offer[]): boolean {
    const cards = screen.overlay.querySelectorAll(".vs-card");
    if (!canSwap(cards.length, offers.length) || sortOf(offers) !== sortOf(offered)) return false;
    offers.forEach((offer, i) => {
      if (offer !== offered[i]) cards[i].replaceWith(cardFor(offer, i));
    });
    return true;
  }

  function openLevelUp(offers: Offer[]): void {
    offered = offers;
    tool = null;
    offerCount = offers.length;
    picked = false;
    const cards = el("div", "vs-cards", ...offers.map(cardFor));
    screen.open(
      "levelup",
      el(
        "div",
        WRAP[sortOf(offers)],
        ...levelUpHead(offers, latest()),
        ...leftNote(latest()),
        cards,
        el("p", "vs-hint", HINTS.take),
        ...tools(),
      ),
    );
    refreshTools();
    selectCard(cards.querySelector<HTMLElement>(".vs-card") ?? undefined);
  }

  function showLevelUp(offers: Offer[], left: Charges): void {
    charges = left;
    // After a banish, the two cards that stayed shouldn't move.
    if (swapCards(offers)) {
      offered = offers;
      picked = false;
      setTool(null);
      return;
    }
    openLevelUp(offers);
  }

  function showChest(reward: Offer[]): void {
    picked = false;
    forms = cacheForms(reward).length;
    const { panel, selected } = cachePanel(latest(), reward, claim);
    screen.open("chest", panel);
    selectCard(selected);
  }

  /** A held key is one press, and a dash tapped as the cards appear must not pick one. */
  const early = (e: KeyboardEvent): boolean => e.repeat || screen.age() < enterDelay;

  function confirmKey(e: KeyboardEvent, cards: HTMLButtonElement[], at: number): boolean {
    if (!takesCard(e, at)) return false;
    e.preventDefault();
    if (early(e)) return true;
    if (at < 0) selectCard(cards[0]);
    else pick(at);
    return true;
  }

  /** Arrows move between the cards, Space and Enter take the selected one. */
  function cardKeys(e: KeyboardEvent): boolean {
    const cards = Array.from(screen.overlay.querySelectorAll<HTMLButtonElement>(".vs-card"));
    const at = cards.indexOf(e.target as HTMLButtonElement);
    const step = arrowStep(e.code);
    if (step) {
      e.preventDefault();
      const next = cards.at(at < 0 ? 0 : (at + step) % cards.length);
      selectCard(next);
      next?.scrollIntoView({ block: "nearest" });
      return true;
    }
    return confirmKey(e, cards, at);
  }

  const toolKeys = new Map<string, () => void>([
    ["KeyR", reroll],
    ["KeyB", () => toggleTool("banish")],
    ["KeyC", () => toggleTool("lock")],
  ]);

  /** Escape leaves Banish or Lock first, and only then the screen. */
  function escape(e: KeyboardEvent): void {
    // Spoken for, so it doesn't pause the run as the screen closes.
    e.preventDefault();
    if (tool) setTool(null);
    else later();
  }

  function levelUpKey(e: KeyboardEvent): void {
    const match = /^(?:Digit|Numpad)([1234])$/.exec(e.code);
    if (e.code === "Escape") return escape(e);
    if (!match) return toolKeys.get(e.code)?.();
    e.preventDefault();
    pick(Number(match[1]) - 1);
  }

  function chestKey(e: KeyboardEvent): void {
    // Enter goes to the selected card or the focused Collect button.
    const digit = /^(?:Digit|Numpad)([123])$/.exec(e.code);
    if (digit) pick(Number(digit[1]) - 1);
  }

  return { showLevelUp, showChest, cardKeys, levelUpKey, chestKey };
}
