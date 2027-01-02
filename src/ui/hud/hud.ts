import type { BossKind } from "../../sim/bosses/fight.ts";
import { STASIS_SECONDS, SURGE_SECONDS } from "../../sim/constants.ts";
import { PICKUP_INFO } from "../../sim/loot/pickup-info.ts";
import type { World } from "../../sim/types.ts";
import { boonsKey, modsKey, passivesKey, weaponsKey } from "../build-key.ts";
import { modifierList } from "../build.ts";
import { DamageWindow } from "../damage-window.ts";
import { button, el, formatTime } from "../dom.ts";
import { icon } from "../icons.ts";
import { refreshMythics } from "../item-cards.ts";
import { lettering, setLettering } from "../lettering.ts";
import { threatList } from "../meta.ts";
import { runLabel } from "../threat.ts";
import type { Point } from "../types.ts";
import { amplifyNote } from "./amplify-note.ts";
import { BOSS_CARDS } from "./announce.ts";
import { refreshDamage } from "./damage-line.ts";
import { damagePanel } from "./damage-panel.ts";
import { hudBuild } from "./hud-build.ts";
import { miniBossHud } from "./miniboss.ts";
import { waitingBadge } from "./waiting.ts";

function bar(className: string) {
  const fill = el("div", "vs-fill");
  const label = el("span", "vs-bar-label");
  return { root: el("div", `vs-bar ${className}`, fill, label), fill, label };
}

function scale(fill: HTMLElement, thousandths: number): void {
  fill.style.transform = `scaleX(${thousandths / 1000})`;
}

function permille(value: number, max: number): number {
  return max > 0 ? Math.round(Math.min(Math.max(value / max, 0), 1) * 1000) : 0;
}

/** Fills a bar, or hides it when negative. */
function showFill(root: HTMLElement, fill: HTMLElement, thousandths: number): void {
  root.hidden = thousandths < 0;
  if (thousandths >= 0) scale(fill, thousandths);
}

/** Tells whether a value differs from the last one, so the DOM is only written on change. */
function latch<T>(initial: T): (next: T) => boolean {
  let shown = initial;
  return (next) => {
    if (next === shown) return false;
    shown = next;
    return true;
  };
}

/** Countdown bar for a timed pickup effect. */
function buff(kind: "surge" | "stasis", max: number) {
  const { root, fill, label } = bar(`vs-buff vs-pickup-${kind}`);
  const time = el("span", "vs-buff-time");
  label.append(icon(kind), PICKUP_INFO[kind].name, time);
  root.hidden = true;
  const fillChanged = latch(-1);
  const secondsChanged = latch(-1);
  return {
    root,
    update(left: number): void {
      const nextFill = left > 0 ? permille(left, max) : -1;
      if (fillChanged(nextFill)) showFill(root, fill, nextFill);
      const nextSeconds = Math.ceil(left);
      if (secondsChanged(nextSeconds)) time.textContent = `${nextSeconds}s`;
    },
  };
}

const SIDE: Record<string, string> = { "1,0": "east", "-1,0": "west", "0,1": "south", "0,-1": "north" };

/** Warning for an announced swarm event, shown until it arrives. */
function swarmBanner() {
  const title = el("b");
  const detail = el("span");
  const root = el("div", "vs-swarm", title, detail);
  root.setAttribute("role", "status");
  root.hidden = true;
  let shown = 0;
  return {
    root,
    update({ strikeAt, kind, dirX, dirY }: World["swarm"]): void {
      if (strikeAt === shown) return;
      shown = strikeAt;
      root.hidden = strikeAt === 0;
      if (root.hidden) return;
      const side = SIDE[`${dirX},${dirY}`];
      title.textContent = SWARM_NAMES[kind];
      detail.textContent = kind === "ring" ? `Break out to the ${side}` : `From the ${side}`;
    },
  };
}

const SWARM_NAMES: Record<World["swarm"]["kind"], string> = {
  ring: "Closing ring",
  wall: "Swarm wall",
  rush: "Dart rush",
};

/** Countdown for a chosen onslaught, in the swarm banner's clothes. */
function onslaughtBanner() {
  const detail = el("span");
  const root = el("div", "vs-swarm", el("b", "", "Onslaught"), detail);
  root.hidden = true;
  let shown = 0;
  return {
    root,
    update({ items, count }: World["sites"]): void {
      let left = 0;
      for (let i = 0; i < count; i++) left = Math.max(left, Math.ceil(items[i].timer));
      if (left === shown) return;
      shown = left;
      root.hidden = left === 0;
      detail.textContent = `Survive ${left}s`;
    },
  };
}

/** Chips for what the run was started with. */
function runChips({ modifiers, loadout: { stage, threat } }: World): HTMLElement {
  const chips = modifierList(modifiers, "hover");
  if (stage === "grid" && !threat) return chips;
  const chip = el("li", "vs-chip vs-threat-chip", runLabel(stage, threat));
  if (threat) chip.append(el("div", "vs-tip", threatList(threat)));
  chips.append(chip);
  return chips;
}

/** How often a second the live numbers are refreshed on an open hover card. */
const LIVE_RATE = 4;

/** The health bar of one kind of boss, shown while it is on the field. */
function bossBar(kind: BossKind) {
  const { root, fill, label } = bar("vs-boss");
  label.textContent = BOSS_CARDS[kind].name.toUpperCase();
  root.hidden = true;
  const fillChanged = latch(-1);
  const shieldChanged = latch(false);
  return {
    root,
    update(world: World): void {
      const boss = world.bosses.find((b) => b.fight.kind === kind && !b.dead);
      const nextFill = boss ? permille(boss.hp, boss.maxHp) : -1;
      if (fillChanged(nextFill)) showFill(root, fill, nextFill);
      const shielded = boss !== undefined && boss.fight.guard.shield > 0;
      if (shieldChanged(shielded)) root.classList.toggle("vs-shielded", shielded);
    },
  };
}

export function createHud(onCycleSpeed: () => void, onOpenWaiting: () => void) {
  const xp = bar("vs-xp");
  const bosses = (Object.keys(BOSS_CARDS) as BossKind[]).map(bossBar);
  const surge = buff("surge", SURGE_SECONDS);
  const stasis = buff("stasis", STASIS_SECONDS);
  const swarm = swarmBanner();
  const onslaught = onslaughtBanner();
  const reaver = miniBossHud();
  const amplify = amplifyNote();
  const clock = lettering("00:00");
  const endless = el("span", "vs-endless", "Endless");
  endless.hidden = true;
  const timer = el("div", "vs-timer", clock, endless);
  const killValue = el("b");
  const kills = el("div", "vs-kills", el("span", "", "Kills"), killValue);
  const speed = button("vs-speed", () => {
    onCycleSpeed();
    // Otherwise Enter or Space would press it again later.
    speed.blur();
  });
  speed.title = "Game speed (F)";
  const setSpeed = (value: number, dropped = false): void => {
    speed.replaceChildren(el("b", "", `${value}×`), el("kbd", "", "F"));
    speed.classList.toggle("vs-fast", value > 1);
    speed.classList.toggle("vs-dropped", dropped);
  };
  setSpeed(1);
  const waiting = waitingBadge(onOpenWaiting);
  const build = el("div", "vs-hud-build");
  const mods = el("div", "vs-hud-mods");
  const rates = new DamageWindow();
  const damage = damagePanel(rates);
  const root = el(
    "div",
    "vs-hud",
    timer,
    kills,
    // After the clock, to be drawn over its shade. No z-index: that would put it over the screens.
    xp.root,
    speed,
    el(
      "div",
      "vs-hud-center",
      ...bosses.map((b) => b.root),
      reaver.bar,
      surge.root,
      stasis.root,
      swarm.root,
      onslaught.root,
      reaver.banner,
    ),
    amplify.root,
    // Before the build, whose hover cards go over it.
    el("div", "vs-hud-left", damage.root, waiting.root),
    build,
    mods,
  );
  root.hidden = true;

  // Last values written to the DOM.
  const worldChanged = latch<World | null>(null);
  const levelChanged = latch(-1);
  const xpChanged = latch(-1);
  const secondsChanged = latch(-1);
  const killsChanged = latch(-1);
  const endlessChanged = latch(false);
  const weaponsChanged = latch(-1);
  const passivesChanged = latch(-1);
  const liveChanged = latch(-1);
  const modsChanged = latch(-1);
  const boonsChanged = latch(-1);

  let latest: World | null = null;

  function updateRun(world: World): void {
    mods.replaceChildren(runChips(world));
  }

  function updateXp({ level, xp: gained, xpToNext }: World["player"]): void {
    if (levelChanged(level)) xp.label.textContent = `LV ${level}`;
    const nextXp = permille(gained, xpToNext);
    if (xpChanged(nextXp)) scale(xp.fill, nextXp);
  }

  function updateCounters(world: World): void {
    const seconds = Math.floor(world.time);
    if (secondsChanged(seconds)) setLettering(clock, formatTime(seconds));
    const inEndless = world.endless !== null;
    if (endlessChanged(inEndless)) endless.hidden = !inEndless;
    if (killsChanged(world.kills)) killValue.textContent = String(world.kills);
  }

  function buildChanged(world: World): boolean {
    // All of them every time: each remembers what it saw last.
    const weapons = weaponsChanged(weaponsKey(world));
    const fitted = modsChanged(modsKey(world));
    const chosen = boonsChanged(boonsKey(world));
    return passivesChanged(passivesKey(world)) || weapons || fitted || chosen;
  }

  function refreshCards(world: World): void {
    refreshMythics(build, world);
    refreshDamage(build, world, rates);
  }

  function updateLive(world: World): void {
    if (liveChanged(Math.floor(world.time * LIVE_RATE)) && build.matches(":hover, :focus-within")) refreshCards(world);
  }

  // A card opened while the run stands still has missed every refresh since it was built.
  for (const opening of ["pointerover", "focusin"])
    build.addEventListener(opening, () => latest && refreshCards(latest));

  function update(world: World, dt: number, ship: Point): void {
    latest = world;
    rates.track(world);
    const fresh = worldChanged(world);
    if (fresh) updateRun(world);
    // Two runs can hold the same build and still differ on the cards.
    if (buildChanged(world) || fresh) {
      build.replaceChildren(...hudBuild(world));
      refreshCards(world);
    }
    updateLive(world);
    updateXp(world.player);
    updateCounters(world);
    for (const boss of bosses) boss.update(world);

    surge.update(world.buffs.surge);
    stasis.update(world.buffs.stasis);
    swarm.update(world.swarm);
    onslaught.update(world.sites);
    reaver.update(world);
    amplify.update(world, dt, ship);
    damage.update(world, dt);
    waiting.update(world);
  }

  const setFlashing = (on: boolean): void => waiting.setFlashing(on);
  const setDamagePanel = (on: boolean): void => damage.setOn(on);
  const setBuildIcons = (on: boolean): void => {
    build.hidden = !on;
  };
  return { root, update, setSpeed, setFlashing, setDamagePanel, setBuildIcons };
}
