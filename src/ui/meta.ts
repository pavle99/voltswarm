/** Screens and pieces for progress kept between runs: loadout picker, Workshop, run payout. */
import { bossesOf } from "../sim/bosses/fight.ts";
import { LUCK_BRINGS } from "../sim/luck.ts";
import { type AchievementId, ACHIEVEMENTS, threatWon } from "../sim/meta/achievements.ts";
import { bountyDue } from "../sim/meta/bounty.ts";
import {
  BOSSES,
  canUseBoss,
  canUseShip,
  canUseStage,
  canUseWeapon,
  openThreat,
  rankGate,
  rankOpen,
  SHIPS,
  STAGE_IDS,
  STAGES,
  UNLOCK_IDS,
  UNLOCKS,
  UPGRADE_IDS,
  UPGRADES,
  upgradeCost,
  type BossId,
  type Profile,
  type RunResult,
  type ShipId,
  type UpgradeId,
} from "../sim/meta/meta.ts";
import { winPoints } from "../sim/meta/modifiers.ts";
import { START_WEAPONS, startUnlock, type StartWeapon } from "../sim/meta/start-weapons.ts";
import { MAX_THREAT, THREAT_MULTIPLIERS, THREATS } from "../sim/meta/threat.ts";
import { MOD_INFO } from "../sim/mods/info.ts";
import { TRAITS } from "../sim/traits/traits.ts";
import type { StageId, WeaponId } from "../sim/types.ts";
import { WEAPON_INFO } from "../sim/upgrades/weapon-info.ts";
import { pips } from "./build.ts";
import { button, el, formatMultiplier, formatTime } from "./dom.ts";
import { BOSS_CARDS } from "./hud/announce.ts";
import { icon } from "./icons.ts";
import { lettering } from "./lettering.ts";
import { statGrid } from "./pieces.ts";
import { masteryTab } from "./screens/mastery.ts";
import { tabbed } from "./screens/tabs.ts";
import { pickedThreat } from "./threat.ts";

export interface Equip {
  ship?: ShipId;
  weapon?: StartWeapon;
  boss?: BossId;
  stage?: StageId;
  threat?: number;
}

export const number = (n: number): string => n.toLocaleString("en-US");

/** One line of the loadout: its name, the options side by side, and a note under them. */
function optionRow(title: string, options: HTMLElement[], className = "", ...note: HTMLElement[]): HTMLElement {
  const cards = el("div", `vs-options ${className}`.trim(), ...options);
  return el("div", "vs-choices", el("span", "vs-choices-title", title), cards, ...note);
}

interface Option<T extends string> {
  title: string;
  id: T;
  selected: T;
  open: boolean;
  onPick: (id: T) => void;
}

function optionButton<T extends string>(option: Option<T>, ...children: (Node | string)[]): HTMLButtonElement {
  const { title, id, selected, open, onPick } = option;
  const b = button("vs-choice", () => onPick(id), ...children);
  b.disabled = !open;
  b.dataset.choice = `${title}-${id}`;
  b.setAttribute("aria-pressed", String(id === selected));
  return b;
}

/** A ship's trait, by name, then in a sentence. */
function traitLine({ name, description }: { name: string; description: string }): HTMLElement {
  return el("small", "vs-trait", el("strong", "", `${name}. `), description);
}

function choices<T extends string>(
  title: string,
  ids: readonly T[],
  selected: T,
  usable: (id: T) => boolean,
  text: (id: T) => { name: string; description: string; how: string; trait?: { name: string; description: string } },
  onPick: (id: T) => void,
): HTMLElement {
  const cards = ids.map((id) => {
    const info = text(id);
    const open = usable(id);
    return optionButton(
      { title, id, selected, open, onPick },
      el("b", "", info.name),
      el("small", "", open ? info.description : `Locked: ${info.how}`),
      ...(open && info.trait ? [traitLine(info.trait)] : []),
    );
  });
  return optionRow(title, cards);
}

/** Too many weapons for a card each: a tile each, and the picked one's text under them. */
function weaponPicker(profile: Profile, onEquip: (equip: Equip) => void): HTMLElement {
  const describe = (id: StartWeapon): string => WEAPON_INFO[id].describe(1, 1);
  const tiles = START_WEAPONS.map((id) => {
    const open = canUseWeapon(profile, id);
    const { name } = WEAPON_INFO[id];
    const tile = optionButton(
      { title: "Weapon", id, selected: profile.weapon, open, onPick: (weapon) => onEquip({ weapon }) },
      icon(open ? id : "lock"),
      el("b", "", name),
    );
    tile.title = open || id === "arc" ? describe(id) : `Locked: ${UNLOCKS[startUnlock(id)].how}`;
    tile.setAttribute("aria-label", `${name}. ${tile.title}`);
    return tile;
  });
  const note = el("div", "vs-choices-note", el("p", "", describe(profile.weapon)));
  if (tiles.some((tile) => tile.disabled)) {
    note.append(el("p", "vs-muted", "A locked weapon opens once you take it to level 5 in a run."));
  }
  return optionRow("Weapon", tiles, "vs-tiles", note);
}

function bossPicker(profile: Profile, onEquip: (equip: Equip) => void): HTMLElement {
  const both = bossesOf({ ...profile, threat: pickedThreat(profile) }).map((kind) => BOSS_CARDS[kind].name);
  if (both.length > 1) {
    return optionRow("Boss", [el("p", "vs-choices-fixed", `${both.join(" and ")} arrive together.`)]);
  }
  // The other stages bring their own boss. The line stays, so nothing moves when the stage changes.
  if (profile.stage !== "grid") {
    return optionRow("Boss", [el("p", "vs-choices-fixed", `${STAGES[profile.stage].name} has its own boss.`)]);
  }
  return choices(
    "Boss",
    Object.keys(BOSSES) as BossId[],
    profile.boss,
    (id) => canUseBoss(profile, id),
    (id) => ({ ...BOSSES[id], how: id === "core" ? "" : UNLOCKS[id].how }),
    (boss) => onEquip({ boss }),
  );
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

/** Why the levels above the stage's own wins are open, and how to open the next. */
function threatNotes(profile: Profile): string[] {
  const { stage } = profile;
  const open = openThreat(profile, stage);
  const notes: string[] = [];
  if (open > profile.threats[stage]) {
    notes.push(`Open up to Threat ${open} from your Threat ${threatWon(profile)} win on another stage.`);
  }
  if (open < MAX_THREAT) {
    const goal = open ? `Win at Threat ${open}` : "Win a run";
    // A win elsewhere opens one level less, so it takes one two levels up.
    const elsewhere = open + 2;
    const other = elsewhere <= MAX_THREAT && STAGE_IDS.some((id) => id !== stage && canUseStage(profile, id));
    const or = other ? `, or at Threat ${elsewhere} on another stage,` : "";
    notes.push(`${goal} on ${STAGES[stage].name}${or} to open Threat ${open + 1}.`);
  }
  return notes;
}

/** What a first win with the picked weapon at this level would pay on top. */
function bountyNote(profile: Profile, level: number): HTMLElement {
  const name = WEAPON_INFO[profile.weapon].name;
  const due = bountyDue(profile.bounties, profile.weapon, level);
  if (due) return el("p", "vs-bounty", `Bounty: a first win with ${name} here pays +${number(due)} Charge.`);
  const paid = profile.bounties[profile.weapon] ?? 0;
  const why = level ? `Bounties with ${name} are paid up to Threat ${paid}.` : "Threat 0 has no bounty.";
  return el("p", "vs-muted", why);
}

/** What the picked level does, and what is open. */
function threatDetail(profile: Profile, level: number): HTMLElement {
  const detail = el("div", "vs-threat-detail");
  if (level) {
    const pays = `${formatMultiplier(THREAT_MULTIPLIERS[level])} score and Charge. A win adds ${number(winPoints(level))} points.`;
    detail.append(threatList(level), el("p", "", pays));
  } else detail.append(el("p", "", "The unchanged game."));
  detail.append(bountyNote(profile, level));
  detail.append(...threatNotes(profile).map((note) => el("p", "vs-muted", note)));
  return detail;
}

export function threatPicker(profile: Profile, onEquip: (equip: Equip) => void): HTMLElement {
  const open = openThreat(profile, profile.stage);
  const level = pickedThreat(profile);
  const levels = el("div", "vs-options vs-levels");
  for (let n = 0; n <= MAX_THREAT; n++) levels.append(levelButton(n, open, level, onEquip));
  return el("div", "vs-threat", levels, threatDetail(profile, level));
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
      (id) => ({ ...SHIPS[id], how: id === "spark" ? "" : UNLOCKS[id].how, trait: TRAITS[id] }),
      (ship) => onEquip({ ship }),
    ),
    weaponPicker(profile, onEquip),
    bossPicker(profile, onEquip),
  );
}

export function chargeLabel(amount: number): HTMLElement {
  return el("span", "vs-charge", icon("overcharge"), `${number(amount)} Charge`);
}

interface WorkshopCallbacks {
  onBuy(id: UpgradeId): void;
  onSell(id: UpgradeId): void;
  onRefund(): void;
  onMaster(weapon: WeaponId): void;
  onUnmaster(weapon: WeaponId): void;
  onRefundMastery(): void;
  onBack(): void;
}

function buyButton(profile: Profile, id: UpgradeId, onBuy: () => void): HTMLButtonElement {
  const info = UPGRADES[id];
  const rank = profile.ranks[id];
  const maxed = rank >= info.max;
  const locked = !maxed && !rankOpen(profile, id, rank);
  const cost = upgradeCost(id, rank);
  let label = `Buy · ${cost}`;
  let about = `Buy ${info.name} for ${cost} Charge`;
  if (maxed) {
    label = "Maxed";
    about = `${info.name} maxed`;
  } else if (locked) {
    label = "Locked";
    about = `${info.name} rank ${rank + 1}: win at Threat ${rankGate(id, rank)} to open`;
  }
  const buy = button("vs-button vs-buy", onBuy, label);
  buy.disabled = maxed || locked || profile.charge < cost;
  buy.dataset.choice = `buy-${id}`;
  buy.setAttribute("aria-label", about);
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

/** What that many ranks add up to, such as +15%, -7% or +2. */
function gain(id: UpgradeId, ranks: number): string {
  const { step, unit } = UPGRADES[id];
  const total = step * ranks;
  return `${total > 0 ? "+" : ""}${total || 0}${unit}`;
}

const perRank = (id: UpgradeId): string => `${gain(id, 1)} ${UPGRADES[id].effect}`;

/** The two lines of a card. Each has to fit its line, or the cards stop being the same height. */
function upgradeLines(id: UpgradeId, rank: number): HTMLElement[] {
  return [el("span", "", perRank(id)), el("span", "", "Now ", el("strong", "", gain(id, rank)))];
}

const ordinal = (n: number): string => `${n}th`;

/** Which ranks are still locked, and the wins that open them. */
function lockedRanks(profile: Profile, id: UpgradeId): number[] {
  return Array.from({ length: UPGRADES[id].max }, (_, rank) => rank).filter((rank) => !rankOpen(profile, id, rank));
}

/** One line on every card, empty on most, so all of them stay the same height. */
function lockLine(id: UpgradeId, locked: readonly number[]): HTMLElement {
  const [first, ...rest] = locked;
  let text = "\u00a0";
  if (first !== undefined) {
    const more = rest.map((rank) => `, ${ordinal(rank + 1)} at ${rankGate(id, rank)}`).join("");
    text = `${ordinal(first + 1)} at Threat ${rankGate(id, first)}${more}`;
  }
  const line = el("small", "vs-lock", ...(first === undefined ? [] : [icon("lock")]), text);
  if (first !== undefined) {
    line.title = locked.map((rank) => `Rank ${rank + 1}: win at Threat ${rankGate(id, rank)}`).join(". ");
  }
  return line;
}

function rankPips(rank: number, max: number, locked: readonly number[]): HTMLElement {
  const row = pips(rank, max);
  for (const at of locked) row.children[at]?.classList.add("vs-locked");
  return row;
}

function upgradeRow(profile: Profile, id: UpgradeId, callbacks: WorkshopCallbacks): HTMLElement {
  const info = UPGRADES[id];
  const rank = profile.ranks[id];
  const buy = buyButton(profile, id, () => callbacks.onBuy(id));
  const sell = sellButton(profile, id, () => callbacks.onSell(id));
  const text = el("div", "vs-effect", ...upgradeLines(id, rank));
  const locked = lockedRanks(profile, id);
  return el(
    "div",
    "vs-upgrade",
    el("b", "", info.name),
    text,
    rankPips(rank, info.max, locked),
    lockLine(id, locked),
    el("div", "vs-trade", buy, sell),
  );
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
  const refund = button("vs-button", () => callbacks.onRefund(), "Refund upgrades");
  refund.disabled = !spent;
  const refundRanks = button("vs-button", () => callbacks.onRefundMastery(), "Refund mastery");
  refundRanks.disabled = !Object.values(profile.mastery.ranks).some((rank) => rank > 0);
  const back = button("vs-button vs-primary", () => callbacks.onBack(), "Back");
  back.dataset.choice = "back";
  const upgrades = el(
    "div",
    "vs-workshop-upgrades",
    el("p", "vs-muted", "Each run pays 1 Charge per 1,000 score. Score made in endless pays less."),
    el(
      "p",
      "vs-muted",
      "Wins at higher Threat levels pay more, and the first with each starting weapon pays a bounty.",
    ),
    el("p", "vs-muted", `Luck brings ${LUCK_BRINGS}.`),
    grid,
    el(
      "div",
      "vs-columns",
      el("section", "vs-section", el("h3", "", "Records"), stats),
      el("section", "vs-section", el("h3", "", "Unlocks"), unlocks),
    ),
  );
  const panel = el("div", "vs-panel vs-menu vs-workshop", title, chargeLabel(profile.charge));
  const mastery = masteryTab(profile, callbacks);
  tabbed(
    panel,
    [
      ["Upgrades", upgrades],
      ["Mastery", mastery],
    ],
    "workshop",
    // Each tab has its own refund.
    (index) => {
      refund.hidden = index !== 0;
      refundRanks.hidden = index !== 1;
    },
  );
  panel.append(el("div", "vs-row", back, refund, refundRanks));
  return panel;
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

/** A line for each goal just reached. */
export const achievementNews = (ids: readonly AchievementId[]): string[] =>
  ids.flatMap((id) => {
    const { name, reward, opens } = ACHIEVEMENTS[id];
    const line = `Achievement: ${name} (+${reward})`;
    return opens ? [line, `New weapon mod: ${MOD_INFO[opens].name}`] : [line];
  });

/** Charge earned, unlocks, achievements and records, for the run summary. */
export function payout(result: RunResult, cheated: boolean, threatOpened: string[]): HTMLElement {
  if (cheated) return el("p", "vs-muted", "Debug tools used: this run earns no Charge or records.");
  const news = [
    ...threatOpened,
    ...result.unlocked.map((id) => `Unlocked: ${UNLOCKS[id].name}`),
    ...achievementNews(result.achieved),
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
