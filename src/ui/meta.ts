/** Screens and pieces for progress kept between runs: loadout picker, Workshop, run payout. */
import { ACHIEVEMENT_IDS, ACHIEVEMENTS } from "../sim/meta/achievements.ts";
import {
  BOSSES,
  canUseBoss,
  canUseShip,
  canUseStage,
  canUseWeapon,
  SHIPS,
  STAGE_IDS,
  STAGES,
  START_WEAPONS,
  UNLOCK_IDS,
  UNLOCKS,
  UPGRADE_IDS,
  UPGRADES,
  upgradeCost,
  type BossId,
  type Profile,
  type RunResult,
  type ShipId,
  type StartWeapon,
  type UpgradeId,
} from "../sim/meta/meta.ts";
import { MAX_THREAT, THREAT_BONUS, THREATS } from "../sim/meta/threat.ts";
import type { StageId } from "../sim/types.ts";
import { LUCK_FOURTH } from "../sim/upgrades/mythic-offer.ts";
import { aboveCommon } from "../sim/upgrades/rarity.ts";
import { WEAPON_INFO } from "../sim/upgrades/weapon-info.ts";
import { pips } from "./build.ts";
import { button, el, formatMultiplier, formatTime } from "./dom.ts";
import { icon } from "./icons.ts";
import { lettering } from "./lettering.ts";
import { statGrid } from "./pieces.ts";
import { pickedThreat } from "./threat.ts";

export interface Equip {
  ship?: ShipId;
  weapon?: StartWeapon;
  boss?: BossId;
  stage?: StageId;
  threat?: number;
}

const number = (n: number): string => n.toLocaleString("en-US");

function choices<T extends string>(
  title: string,
  ids: readonly T[],
  selected: T,
  usable: (id: T) => boolean,
  text: (id: T) => { name: string; description: string; how: string },
  onPick: (id: T) => void,
): HTMLElement {
  const row = el("div", "vs-choices", el("span", "vs-choices-title", title));
  // More than one line's worth wraps in its own grid, beside the title.
  const cards = ids.length > 3 ? row.appendChild(el("div", "vs-choices-wrapped")) : row;
  for (const id of ids) {
    const info = text(id);
    const open = usable(id);
    const b = button(
      "vs-choice",
      () => onPick(id),
      el("b", "", info.name),
      el("small", "", open ? info.description : `Locked: ${info.how}`),
    );
    b.disabled = !open;
    b.dataset.choice = `${title}-${id}`;
    b.setAttribute("aria-pressed", String(id === selected));
    cards.append(b);
  }
  return row;
}

/** What a threat level adds: its own line and every one below it. */
export function threatList(level: number): HTMLElement {
  const list = el("ol", "vs-threat-list");
  for (const info of THREATS.slice(0, level)) list.append(el("li", "", el("b", "", info.name), ` ${info.description}`));
  return list;
}

function levelButton(n: number, open: number, level: number, onEquip: (equip: Equip) => void): HTMLButtonElement {
  const locked = n > open;
  const b = button("vs-choice", () => onEquip({ threat: n }), el("b", "", String(n)));
  b.disabled = locked;
  b.dataset.choice = `Threat-${n}`;
  b.setAttribute("aria-label", locked ? `Threat ${n}, locked` : `Threat ${n}`);
  b.setAttribute("aria-pressed", String(n === level));
  return b;
}

/** What the picked level does, and how to open the next. */
function threatDetail(stage: StageId, open: number, level: number): HTMLElement {
  const detail = el("div", "vs-threat-detail");
  if (level) {
    detail.append(
      threatList(level),
      el("p", "", `+${(level * THREAT_BONUS).toFixed(2)} to the score and Charge multiplier`),
    );
  } else detail.append(el("p", "", "The unchanged game."));
  if (open < MAX_THREAT) {
    const goal = open ? `Win at Threat ${open}` : "Win a run";
    detail.append(el("p", "vs-muted", `${goal} on ${STAGES[stage].name} to open Threat ${open + 1}.`));
  }
  return detail;
}

function threatPicker(profile: Profile, onEquip: (equip: Equip) => void): HTMLElement {
  const open = profile.threats[profile.stage];
  const level = pickedThreat(profile);
  const levels = el("div", "vs-levels");
  for (let n = 0; n <= MAX_THREAT; n++) levels.append(levelButton(n, open, level, onEquip));
  const detail = threatDetail(profile.stage, open, level);
  return el("div", "vs-choices", el("span", "vs-choices-title", "Threat"), levels, detail);
}

export function loadoutPicker(profile: Profile, onEquip: (equip: Equip) => void): HTMLElement {
  return el(
    "div",
    "vs-loadout",
    choices(
      "Stage",
      STAGE_IDS,
      profile.stage,
      (id) => canUseStage(profile, id),
      (id) => ({ ...STAGES[id], how: id === "grid" ? "" : UNLOCKS[id].how }),
      (stage) => onEquip({ stage }),
    ),
    choices(
      "Ship",
      Object.keys(SHIPS) as ShipId[],
      profile.ship,
      (id) => canUseShip(profile, id),
      (id) => ({ ...SHIPS[id], how: id === "spark" ? "" : UNLOCKS[id].how }),
      (ship) => onEquip({ ship }),
    ),
    choices(
      "Weapon",
      START_WEAPONS,
      profile.weapon,
      (id) => canUseWeapon(profile, id),
      (id) => ({
        name: WEAPON_INFO[id].name,
        description: WEAPON_INFO[id].describe(1, 1),
        how: id === "arc" ? "" : UNLOCKS[id].how,
      }),
      (weapon) => onEquip({ weapon }),
    ),
    // The other stages bring their own boss.
    ...(profile.stage === "grid"
      ? [
          choices(
            "Boss",
            Object.keys(BOSSES) as BossId[],
            profile.boss,
            (id) => canUseBoss(profile, id),
            (id) => ({ ...BOSSES[id], how: id === "core" ? "" : UNLOCKS[id].how }),
            (boss) => onEquip({ boss }),
          ),
        ]
      : []),
    threatPicker(profile, onEquip),
  );
}

export function chargeLabel(amount: number): HTMLElement {
  return el("span", "vs-charge", icon("overcharge"), `${number(amount)} Charge`);
}

interface WorkshopCallbacks {
  onBuy(id: UpgradeId): void;
  onSell(id: UpgradeId): void;
  onRefund(): void;
  onBack(): void;
}

function buyButton(profile: Profile, id: UpgradeId, onBuy: () => void): HTMLButtonElement {
  const info = UPGRADES[id];
  const rank = profile.ranks[id];
  const maxed = rank >= info.max;
  const cost = upgradeCost(id, rank);
  const buy = button("vs-button vs-buy", onBuy, maxed ? "Maxed" : `Buy · ${cost}`);
  buy.disabled = maxed || profile.charge < cost;
  buy.dataset.choice = `buy-${id}`;
  buy.setAttribute("aria-label", maxed ? `${info.name} maxed` : `Buy ${info.name} for ${cost} Charge`);
  return buy;
}

const refundTitle = (id: UpgradeId, rank: number): string =>
  rank ? `Refund one rank: +${upgradeCost(id, rank - 1)} Charge` : "Nothing to refund";

function sellButton(profile: Profile, id: UpgradeId, onSell: () => void): HTMLButtonElement {
  const rank = profile.ranks[id];
  const sell = button("vs-button vs-sell", onSell, "↺");
  sell.disabled = !rank;
  sell.dataset.choice = `sell-${id}`;
  sell.title = refundTitle(id, rank);
  sell.setAttribute("aria-label", `${UPGRADES[id].name}. ${sell.title}`);
  return sell;
}

function upgradeRow(profile: Profile, id: UpgradeId, callbacks: WorkshopCallbacks): HTMLElement {
  const info = UPGRADES[id];
  const rank = profile.ranks[id];
  const buy = buyButton(profile, id, () => callbacks.onBuy(id));
  const sell = sellButton(profile, id, () => callbacks.onSell(id));
  const text = el("span", "", info.description);
  // Luck changes odds nobody can see, so say where they stand.
  if (id === "luck") {
    text.append(
      el("small", "", `Above Common now: ${Math.round(100 * aboveCommon(rank))}%`),
      el("small", "", `Fourth Mythic now: ${Math.round(100 * LUCK_FOURTH * rank)}%`),
    );
  }
  return el("div", "vs-upgrade", el("b", "", info.name), text, pips(rank, info.max), el("div", "vs-trade", buy, sell));
}

const orDash = (value: number | null | undefined, format: (n: number) => string): string =>
  value ? format(value) : "-";

function recordList({ records }: Profile): HTMLElement {
  return statGrid([
    ["Runs / wins", `${number(records.runs)} / ${number(records.wins)}`],
    ["Best score", orDash(records.bestScore, number)],
    ["Fastest boss", orDash(records.fastestBoss, formatTime)],
    ["Top multiplier", orDash(records.topMultiplier, formatMultiplier)],
    ["Longest endless", orDash(records.longestEndless, formatTime)],
  ]);
}

function unlockList(profile: Profile): HTMLElement {
  const unlocks = el("ul", "vs-unlocks");
  for (const id of UNLOCK_IDS) {
    const done = profile.unlocked.includes(id);
    unlocks.append(
      el("li", done ? "vs-done" : "", el("b", "", `${done ? "✓" : "○"} ${UNLOCKS[id].name}`), ` ${UNLOCKS[id].how}`),
    );
  }
  return unlocks;
}

export function workshopPanel(profile: Profile, callbacks: WorkshopCallbacks): HTMLElement {
  const grid = el("div", "vs-upgrades", ...UPGRADE_IDS.map((id) => upgradeRow(profile, id, callbacks)));
  const stats = recordList(profile);
  const unlocks = unlockList(profile);

  const title = el("h2", "");
  title.append(lettering("Workshop"));
  const spent = UPGRADE_IDS.some((id) => profile.ranks[id] > 0);
  const refund = button("vs-button", () => callbacks.onRefund(), "Refund all");
  refund.disabled = !spent;
  const back = button("vs-button vs-primary", () => callbacks.onBack(), "Back");
  back.dataset.choice = "back";
  return el(
    "div",
    "vs-panel vs-menu vs-workshop",
    title,
    chargeLabel(profile.charge),
    el("p", "vs-muted", "Each run pays 1 Charge per 1,000 score. Score made in endless pays less."),
    grid,
    el(
      "div",
      "vs-columns",
      el("section", "vs-section", el("h3", "", "Records"), stats),
      el("section", "vs-section", el("h3", "", "Unlocks"), unlocks),
    ),
    el("div", "vs-row", back, refund),
  );
}

export function achievementsPanel(profile: Profile, onBack: () => void): HTMLElement {
  const list = el("ul", "vs-unlocks");
  for (const id of ACHIEVEMENT_IDS) {
    const info = ACHIEVEMENTS[id];
    const done = profile.achievements.includes(id);
    list.append(
      el(
        "li",
        done ? "vs-done" : "",
        el("b", "", `${done ? "✓" : "○"} ${info.name}`),
        ` ${info.description} +${info.reward} Charge`,
      ),
    );
  }
  const title = el("h2", "");
  title.append(lettering("Achievements"));
  const back = button("vs-button vs-primary", onBack, "Back");
  back.dataset.choice = "back";
  return el(
    "div",
    "vs-panel vs-menu",
    title,
    el("p", "vs-muted", `${profile.achievements.length} of ${ACHIEVEMENT_IDS.length} earned`),
    list,
    back,
  );
}

/** Charge earned, what there is to spend, and lines of good news. */
export function payoutBox(earned: number, charge: number, news: string[]): HTMLElement {
  const box = el(
    "div",
    "vs-payout",
    el("b", "", `+${number(earned)} Charge`),
    el("span", "vs-muted", `${number(charge)} to spend`),
  );
  if (news.length) box.append(el("ul", "vs-news", ...news.map((text) => el("li", "", text))));
  return box;
}

/** Charge earned, unlocks, achievements and records, for the run summary. */
export function payout(result: RunResult, cheated: boolean, threatOpened: number): HTMLElement {
  if (cheated) return el("p", "vs-muted", "Debug tools used: this run earns no Charge or records.");
  const news = [
    ...(threatOpened ? [`Threat ${threatOpened} unlocked`] : []),
    ...result.unlocked.map((id) => `Unlocked: ${UNLOCKS[id].name}`),
    ...result.achieved.map((id) => `Achievement: ${ACHIEVEMENTS[id].name} (+${ACHIEVEMENTS[id].reward})`),
    ...result.records.map(
      (key) =>
        ({
          bestScore: "New best score",
          fastestBoss: "Fastest boss kill",
          topMultiplier: "Highest multiplier won",
          dailyBest: "New daily best",
        })[key],
    ),
  ];
  return payoutBox(result.earned, result.profile.charge, news);
}
