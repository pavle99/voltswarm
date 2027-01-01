/** The start screen and the screens opened from it. */
import { VERSION } from "../../release-notes.ts";
import { DEFAULT_SETTINGS, type Settings } from "../../settings.ts";
import { bossesOf } from "../../sim/bosses/fight.ts";
import type { Credit } from "../../sim/meta/credit.ts";
import { dailyKey, dailyModifiers } from "../../sim/meta/daily.ts";
import type { HistoryEntry } from "../../sim/meta/history.ts";
import { SHIPS, type Profile } from "../../sim/meta/meta.ts";
import { LOSS_CAP, MODIFIER_IDS, MODIFIERS, scoreMultiplier } from "../../sim/meta/modifiers.ts";
import type { ModifierId } from "../../sim/types.ts";
import { WEAPON_INFO } from "../../sim/upgrades/weapon-info.ts";
import { button, el, formatMultiplier, formatTime } from "../dom.ts";
import { BOSS_CARDS } from "../hud/announce.ts";
import { icon } from "../icons.ts";
import { chargeLabel, loadoutPicker, threatPicker, workshopPanel, type Equip } from "../meta.ts";
import { heading, scroller, section } from "../pieces.ts";
import type { Screen } from "../screen.ts";
import { pickedThreat, runLabel } from "../threat.ts";
import type { SavedRun, UiCallbacks } from "../types.ts";
import { achievementsPanel, creditNote } from "./achievements.ts";
import { helpPanel } from "./help.ts";
import { historyPanel } from "./history.ts";
import { newsLink, newsPanel } from "./news.ts";
import type { Toggles } from "./toggles.ts";

interface MenuState {
  profile: Profile | null;
  saved: SavedRun | null;
  history: HistoryEntry[];
  lastSettings: Settings;
  /** Goals credited from the saved profile, until the note is closed. */
  credit: Credit | null;
  /** The version whose notes were last seen; null if that was never kept. */
  seen: string | null;
}

function runKind({ daily, endless }: SavedRun): string {
  if (daily) return " daily";
  return endless ? " endless" : "";
}

export function createMenu(screen: Screen, toggles: Toggles, callbacks: UiCallbacks) {
  const state: MenuState = {
    profile: null,
    saved: null,
    history: [],
    lastSettings: DEFAULT_SETTINGS,
    credit: null,
    seen: VERSION,
  };
  // Start screen choices, remembered while the page is open.
  const chosen = new Set<ModifierId>();
  let seedText = "";

  function continueButton(): HTMLButtonElement {
    const { time, level, stage, threat } = state.saved!;
    // Only worth the room when it isn't the plain first stage.
    const where = stage === "grid" && !threat ? "" : ` · ${runLabel(stage, threat)}`;
    const b = button(
      "vs-button vs-primary",
      () => callbacks.onContinue(),
      `Continue${runKind(state.saved!)} · ${formatTime(time)} · Lv ${level}${where}`,
    );
    b.dataset.choice = "continue";
    return b;
  }

  function workshopButton(): HTMLButtonElement {
    const b = button("vs-button vs-workshop-button", showWorkshop, "Workshop", chargeLabel(state.profile!.charge));
    b.dataset.choice = "workshop";
    return b;
  }

  /** Starting a new run replaces the saved one, so that takes a second press. */
  function discardGuard(b: HTMLButtonElement, start: () => void): () => void {
    let confirmed = false;
    return () => {
      if (state.saved && !confirmed) {
        confirmed = true;
        b.textContent = "Discard saved run?";
        return;
      }
      start();
    };
  }

  function dailyButton(): HTMLButtonElement {
    const day = dailyKey(new Date());
    const mods = dailyModifiers(day).map((id) => MODIFIERS[id].name);
    const { daily } = state.profile!;
    const best = daily.day === day ? `best ${daily.score.toLocaleString("en-US")}` : "not played today";
    let press = (): void => {};
    const b = button(
      "vs-button vs-daily-button",
      () => press(),
      "Daily run",
      el("small", "", `${mods.join(", ") || "No modifiers"} · ${best}`),
    );
    press = discardGuard(b, () => callbacks.onDaily());
    b.dataset.choice = "daily";
    b.title = `${day} (UTC). Same seed and loadout for everyone: The Grid, Threat 0, Spark, Arc, The Core, no Workshop ranks.`;
    return b;
  }

  function showAchievements(): void {
    screen.open("achievements", achievementsPanel(state.profile!, showMenu));
    screen.focusChoice("back");
  }

  function showHistory(): void {
    screen.open("history", historyPanel(state.history, showMenu));
    screen.focusChoice("back");
  }

  function workshop(): HTMLElement {
    return workshopPanel(state.profile!, {
      onBuy: (id) => callbacks.onBuy(id),
      onSell: (id) => callbacks.onSell(id),
      onRefund: () => callbacks.onRefund(),
      onUnmaster: (weapon) => callbacks.onUnmaster(weapon),
      onRefundMastery: () => callbacks.onRefundMastery(),
      onMaster: (weapon) => callbacks.onMaster(weapon),
      onBack: showMenu,
    });
  }

  function showWorkshop(): void {
    screen.open("workshop", workshop());
    screen.focusChoice("back");
  }

  function showMenu(): void {
    screen.open("start", startPanel(state.lastSettings));
    // Continue, when there is one.
    screen.focusChoice("continue", "start");
  }

  function showSetup(): void {
    screen.open("setup", setupPanel());
    screen.focusChoice("start");
  }

  function showHelp(): void {
    screen.open("help", helpPanel(backButton()));
    screen.focusChoice("back");
  }

  function showNews(): void {
    const { panel, reveal } = newsPanel(state.seen, backButton());
    screen.open("news", panel);
    reveal();
    screen.focusChoice("back");
    state.seen = VERSION;
    callbacks.onSeeNews();
  }

  const selectedModifiers = (): ModifierId[] => MODIFIER_IDS.filter((id) => chosen.has(id));

  /** Starts a run with what Run setup holds. */
  function startButton(label: string, className: string): { b: HTMLButtonElement; begin: () => void } {
    let begin = (): void => {};
    const b = button(className, () => begin(), label);
    begin = discardGuard(b, () => callbacks.onStart(seedText.trim(), selectedModifiers()));
    b.dataset.choice = "start";
    return { b, begin };
  }

  /** The score multiplier of the current picks. */
  function totalOutput(): { output: HTMLOutputElement; refresh: () => void } {
    const output = el("output", "vs-total");
    const threat = pickedThreat(state.profile!);
    const refresh = (): void => {
      output.textContent = formatMultiplier(scoreMultiplier(selectedModifiers(), threat));
      output.classList.toggle("vs-boosted", chosen.size > 0 || threat > 0);
    };
    refresh();
    return { output, refresh };
  }

  function menuButton(label: string, choice: string, onClick: () => void): HTMLButtonElement {
    const b = button("vs-button", onClick, label);
    b.dataset.choice = choice;
    return b;
  }

  function backButton(): HTMLButtonElement {
    return menuButton("Back", "back", showMenu);
  }

  /** One line saying what New run will start. */
  function setupSummary(): HTMLElement {
    const { stage, ship, weapon, boss } = state.profile!;
    const threat = pickedThreat(state.profile!);
    const bosses = bossesOf({ stage, boss, threat }).map((kind) => BOSS_CARDS[kind].name);
    const picks = [
      runLabel(stage, threat),
      SHIPS[ship].name,
      WEAPON_INFO[weapon].name,
      // The other stages bring their own.
      ...(stage === "grid" ? [bosses.join(" + ")] : []),
      ...selectedModifiers().map((id) => MODIFIERS[id].name),
      ...(seedText.trim() ? [`Seed ${seedText.trim()}`] : []),
    ];
    return el(
      "p",
      "vs-picks",
      el("span", "", picks.join(" · ")),
      el("span", "vs-total-wrap", el("span", "", "Score"), totalOutput().output),
    );
  }

  function creditNotes(): HTMLElement[] {
    if (!state.credit) return [];
    const note = creditNote(state.credit, () => {
      state.credit = null;
      note.remove();
      screen.focusChoice("continue", "start");
    });
    return [note];
  }

  function startPanel(settings: Settings): HTMLElement {
    const { saved } = state;
    const primary = saved ? "vs-button vs-start" : "vs-button vs-primary vs-start";
    const start = startButton(saved ? "New run" : "Start", primary);
    return el(
      "div",
      "vs-start-screen",
      el(
        "header",
        "vs-hero",
        heading("h1", "Voltswarm", "vs-logo"),
        el("p", "vs-goal", "Survive, grow, and destroy the boss that arrives at 9:00. At 10:00 the arena overloads."),
      ),
      el("div", "vs-row vs-launch", ...(saved ? [continueButton()] : []), start.b),
      setupSummary(),
      ...creditNotes(),
      el(
        "div",
        "vs-row",
        menuButton("Run setup", "setup", showSetup),
        dailyButton(),
        workshopButton(),
        menuButton("Achievements", "achievements", showAchievements),
        menuButton("History", "history", showHistory),
        menuButton("How to play", "help", showHelp),
      ),
      toggles.build(settings),
      newsLink(state.seen, showNews),
    );
  }

  function seedInput(begin: () => void): HTMLInputElement {
    const seed = el("input", "vs-seed");
    seed.type = "text";
    seed.placeholder = "random";
    seed.maxLength = 32;
    seed.spellcheck = false;
    seed.autocomplete = "off";
    seed.value = seedText;
    seed.dataset.choice = "seed";
    seed.addEventListener("input", () => (seedText = seed.value));
    seed.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter" && !e.repeat) begin();
      else if (e.key === "Escape") seed.blur();
    });
    return seed;
  }

  function modifierCards(onToggle: () => void): HTMLElement {
    const cards = el("div", "vs-mods");
    for (const id of MODIFIER_IDS) {
      const info = MODIFIERS[id];
      const card = button(
        "vs-mod",
        () => {
          if (!chosen.delete(id)) chosen.add(id);
          card.setAttribute("aria-pressed", String(chosen.has(id)));
          onToggle();
        },
        icon(id),
        el("span", "vs-mod-name", info.name),
        el("span", "vs-mod-bonus", `×${info.factor}`),
        el("span", "vs-mod-text", info.description),
      );
      card.dataset.choice = `mod-${id}`;
      card.setAttribute("aria-pressed", String(chosen.has(id)));
      cards.append(card);
    }
    return cards;
  }

  function setupPanel(): HTMLElement {
    const start = startButton("Start", state.saved ? "vs-button vs-start" : "vs-button vs-primary vs-start");
    const total = totalOutput();
    const seed = seedInput(start.begin);
    const onEquip = (equip: Equip): void => callbacks.onEquip(equip);
    const limit = el("p", "vs-muted vs-hint", `A lost run is paid at ${formatMultiplier(LOSS_CAP)} at most.`);
    const refresh = (): void => {
      total.refresh();
      limit.hidden = scoreMultiplier(selectedModifiers(), pickedThreat(state.profile!)) <= LOSS_CAP;
    };
    refresh();

    return el(
      "div",
      "vs-panel vs-menu vs-setup",
      heading("h2", "Run setup"),
      scroller(
        el(
          "div",
          "vs-columns",
          section("Loadout", loadoutPicker(state.profile!, onEquip)),
          section("Threat: tougher enemies, higher score", threatPicker(state.profile!, onEquip)),
        ),
        section("Modifiers: harder run, higher score", modifierCards(refresh)),
      ),
      limit,
      el(
        "div",
        "vs-row vs-launch",
        backButton(),
        el("label", "vs-seed-row", el("span", "", "Seed"), seed),
        start.b,
        el("div", "vs-total-wrap", el("span", "", "Score"), total.output),
      ),
    );
  }

  /** The screens that show the profile, and how each is drawn again. */
  const redrawn = new Map<string, () => HTMLElement>([
    ["start", () => startPanel(state.lastSettings)],
    ["setup", setupPanel],
    ["workshop", workshop],
  ]);

  return {
    state,
    show: showMenu,
    /** Draws the screen on show again, if it shows the profile. */
    redraw(): void {
      const panel = redrawn.get(screen.mode());
      if (panel) screen.redraw(panel());
    },
  };
}
