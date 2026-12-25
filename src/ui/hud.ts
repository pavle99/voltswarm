import { STASIS_SECONDS, SURGE_SECONDS } from '../sim/constants.ts';
import { dashCooldown, DASHES } from '../sim/dash.ts';
import { BOSSES } from '../sim/meta.ts';
import { PICKUP_INFO } from '../sim/pickup-info.ts';
import type { World } from '../sim/types.ts';
import { buildKey, hudBuild, modifierList } from './build.ts';
import { button, el, formatTime } from './dom.ts';
import { icon } from './icons.ts';
import { lettering, setLettering } from './lettering.ts';
import { runLabel } from './threat.ts';

function bar(className: string) {
  const fill = el('div', 'vs-fill');
  const label = el('span', 'vs-bar-label');
  return { root: el('div', `vs-bar ${className}`, fill, label), fill, label };
}

function scale(fill: HTMLElement, thousandths: number): void {
  fill.style.transform = `scaleX(${thousandths / 1000})`;
}

function permille(value: number, max: number): number {
  return max > 0 ? Math.round(Math.min(Math.max(value / max, 0), 1) * 1000) : 0;
}

/** Countdown bar for a timed pickup effect. */
function buff(kind: 'surge' | 'stasis', max: number) {
  const { root, fill, label } = bar(`vs-buff vs-pickup-${kind}`);
  const time = el('span', 'vs-buff-time');
  label.append(icon(kind), PICKUP_INFO[kind].name, time);
  root.hidden = true;
  let shownFill = -1;
  let shownSeconds = -1;
  return {
    root,
    update(left: number): void {
      const nextFill = left > 0 ? permille(left, max) : -1;
      if (nextFill !== shownFill) {
        shownFill = nextFill;
        root.hidden = nextFill < 0;
        if (nextFill >= 0) scale(fill, nextFill);
      }
      const nextSeconds = Math.ceil(left);
      if (nextSeconds !== shownSeconds) {
        shownSeconds = nextSeconds;
        time.textContent = `${nextSeconds}s`;
      }
    },
  };
}

const SIDE: Record<string, string> = { '1,0': 'east', '-1,0': 'west', '0,1': 'south', '0,-1': 'north' };

/** Warning for an announced swarm event, shown until it arrives. */
function swarmBanner() {
  const title = el('b');
  const detail = el('span');
  const root = el('div', 'vs-swarm', title, detail);
  root.setAttribute('role', 'status');
  root.hidden = true;
  let shown = 0;
  return {
    root,
    update({ strikeAt, kind, dirX, dirY }: World['swarm']): void {
      if (strikeAt === shown) return;
      shown = strikeAt;
      root.hidden = strikeAt === 0;
      if (root.hidden) return;
      const side = SIDE[`${dirX},${dirY}`];
      title.textContent = SWARM_NAMES[kind];
      detail.textContent = kind === 'ring' ? `Break out to the ${side}` : `From the ${side}`;
    },
  };
}

const SWARM_NAMES: Record<World['swarm']['kind'], string> = {
  ring: 'Closing ring',
  wall: 'Swarm wall',
  rush: 'Dart rush',
};

/** Countdown for a chosen onslaught, in the swarm banner's clothes. */
function onslaughtBanner() {
  const detail = el('span');
  const root = el('div', 'vs-swarm', el('b', '', 'Onslaught'), detail);
  root.hidden = true;
  let shown = 0;
  return {
    root,
    update({ items, count }: World['sites']): void {
      let left = 0;
      for (let i = 0; i < count; i++) left = Math.max(left, Math.ceil(items[i].timer));
      if (left === shown) return;
      shown = left;
      root.hidden = left === 0;
      detail.textContent = `Survive ${left}s`;
    },
  };
}

export function createHud(onCycleSpeed: () => void) {
  const xp = bar('vs-xp');
  const hp = bar('vs-hp');
  const boss = bar('vs-boss');
  boss.label.textContent = 'BOSS';
  boss.root.hidden = true;
  const dash = bar('vs-dash');
  const dashName = el('span');
  dash.label.append(el('kbd', '', 'Space'), dashName);
  const surge = buff('surge', SURGE_SECONDS);
  const stasis = buff('stasis', STASIS_SECONDS);
  const swarm = swarmBanner();
  const onslaught = onslaughtBanner();
  const clock = lettering('00:00');
  const timer = el('div', 'vs-timer');
  timer.append(clock);
  const killValue = el('b');
  const kills = el('div', 'vs-kills', el('span', '', 'Kills'), killValue);
  const speed = button('vs-speed', () => {
    onCycleSpeed();
    // Otherwise Enter or Space would press it again later.
    speed.blur();
  });
  speed.title = 'Game speed (F)';
  const setSpeed = (value: number): void => {
    speed.replaceChildren(el('b', '', `${value}×`), el('kbd', '', 'F'));
    speed.classList.toggle('vs-fast', value > 1);
  };
  setSpeed(1);
  const build = el('div', 'vs-hud-build');
  const mods = el('div', 'vs-hud-mods');
  const root = el(
    'div',
    'vs-hud',
    xp.root,
    hp.root,
    dash.root,
    timer,
    kills,
    speed,
    el('div', 'vs-hud-center', boss.root, surge.root, stasis.root, swarm.root, onslaught.root),
    build,
    mods,
  );
  root.hidden = true;

  // Last values written to the DOM.
  let shownWorld: World | null = null;
  let level = -1;
  let xpFill = -1;
  let hpNow = -1;
  let hpMax = -1;
  let dashFill = -1;
  let seconds = -1;
  let killCount = -1;
  let bossFill = -1;
  let bossShielded = false;
  let weapons = -1;

  function update(world: World): void {
    if (world !== shownWorld) {
      shownWorld = world;
      const chips = modifierList(world.modifiers);
      const { stage, threat } = world.loadout;
      if (stage !== 'grid' || threat) chips.append(el('li', 'vs-chip vs-threat-chip', runLabel(stage, threat)));
      mods.replaceChildren(chips);
      // Only the first stage lets the boss be picked.
      boss.label.textContent = (stage === 'grid' ? BOSSES[world.loadout.boss].name : 'The Sunderer').toUpperCase();
      dashName.textContent = DASHES[world.loadout.ship].name;
    }

    const p = world.player;
    if (p.level !== level) {
      level = p.level;
      xp.label.textContent = `LV ${level}`;
    }
    const nextXp = permille(p.xp, p.xpToNext);
    if (nextXp !== xpFill) scale(xp.fill, (xpFill = nextXp));

    const nextHp = Math.max(Math.ceil(p.hp), 0);
    const nextMax = Math.round(p.maxHp);
    if (nextHp !== hpNow || nextMax !== hpMax) {
      hpNow = nextHp;
      hpMax = nextMax;
      hp.label.textContent = `HP ${hpNow} / ${hpMax}`;
      scale(hp.fill, permille(hpNow, hpMax));
      hp.root.classList.toggle('vs-low', hpNow < hpMax * 0.3);
    }

    const total = dashCooldown(world);
    const nextDash = permille(total - world.dash.cooldown, total);
    if (nextDash !== dashFill) {
      dashFill = nextDash;
      scale(dash.fill, dashFill);
      dash.root.classList.toggle('vs-ready', dashFill === 1000);
    }

    const nextSeconds = Math.floor(world.time);
    if (nextSeconds !== seconds) {
      seconds = nextSeconds;
      setLettering(clock, formatTime(seconds));
    }
    if (world.kills !== killCount) {
      killCount = world.kills;
      killValue.textContent = String(killCount);
    }

    const b = world.boss;
    const nextBoss = b && !b.dead ? permille(b.hp, b.maxHp) : -1;
    if (nextBoss !== bossFill) {
      bossFill = nextBoss;
      boss.root.hidden = bossFill < 0;
      if (bossFill >= 0) scale(boss.fill, bossFill);
    }
    const shielded = world.guard.shield > 0;
    if (shielded !== bossShielded) {
      bossShielded = shielded;
      boss.root.classList.toggle('vs-shielded', shielded);
    }

    surge.update(world.buffs.surge);
    stasis.update(world.buffs.stasis);
    swarm.update(world.swarm);
    onslaught.update(world.sites);

    const nextBuild = buildKey(world);
    if (nextBuild !== weapons) {
      weapons = nextBuild;
      build.replaceChildren(...hudBuild(world));
    }
  }

  return { root, update, setSpeed };
}
