import { EVOLUTION_PASSIVE, EVOLUTIONS, PATHS } from '../sim/evolutions.ts';
import { MODIFIERS } from '../sim/modifiers.ts';
import { MYTHIC_IDS, MYTHIC_INFO } from '../sim/mythics.ts';
/** The build and modifier chips shared by the HUD, pause and summary screens. */
import { RARITIES } from '../sim/rarity.ts';
import { hpMultiplier } from '../sim/stats.ts';
import type { DamageSource, ModifierId, MythicId, PassiveId, Rarity, WeaponId, World } from '../sim/types.ts';
import { PASSIVE_INFO, WEAPON_INFO } from '../sim/upgrades.ts';
import { arcStats } from '../sim/weapons/arc.ts';
import { lanceStats } from '../sim/weapons/lance.ts';
import { orbitStats } from '../sim/weapons/orbit.ts';
import { pulseStats } from '../sim/weapons/pulse.ts';
import { el } from './dom.ts';
import { icon } from './icons.ts';
import { weaponProgress } from './progress.ts';

const WEAPON_IDS = Object.keys(WEAPON_INFO) as WeaponId[];
const PASSIVE_IDS = Object.keys(PASSIVE_INFO) as PassiveId[];

/** `level - 1` filled pips plus the new one when `next`, out of `max`. */
export function pips(level: number, max: number, next = false): HTMLElement {
  const row = el('span', 'vs-pips');
  row.setAttribute('role', 'img');
  row.setAttribute('aria-label', `Level ${level} of ${max}`);
  for (let i = 1; i <= max; i++) {
    row.append(el('i', i < level || (i === level && !next) ? 'vs-on' : i === level ? 'vs-next' : ''));
  }
  return row;
}

type Numbers = Record<string, number>;

const WEAPON_NUMBERS: Record<WeaponId, (level: number) => Numbers> = {
  arc: arcStats,
  orbit: orbitStats,
  lance: lanceStats,
  pulse: pulseStats,
};

/** How each weapon number reads, as a gain over the level before. */
const GAIN: Record<string, (n: number) => string> = {
  damage: (n) => `+${n} dmg`,
  targets: (n) => `+${n} targets`,
  blades: (n) => `+${n} blade`,
  radius: (n) => `+${n} reach`,
  width: (n) => `+${n} width`,
  cooldown: () => 'faster',
};

function weaponGain(id: WeaponId, level: number, rarity: Rarity | null): string {
  const now = WEAPON_NUMBERS[id](level);
  const before = WEAPON_NUMBERS[id](level - 1);
  const gains = Object.keys(now)
    .filter((key) => GAIN[key] && Math.abs(now[key] - before[key]) > 0.001)
    .map((key) => GAIN[key](now[key] - before[key]));
  const bonus = rarity ? RARITIES[rarity].weapon : 0;
  if (bonus) gains.push(`+${Math.round(bonus * 100)}% bonus`);
  return gains.join(' · ');
}

/** What a passive is worth at a summed rarity multiplier. */
function passiveGain(world: World, id: PassiveId, power: number, levels: number): string {
  const percent = (n: number) => `+${Math.round(n)}%`;
  const text: Record<PassiveId, () => string> = {
    thrusters: () => `${percent(8 * power)} move speed`,
    plating: () => `+${Math.round(20 * power * hpMultiplier(world.loadout, world.rules))} max HP`,
    magnet: () => `${percent(40 * power)} pickup radius`,
    capacitor: () => `${percent(100 * (1 - 0.92 ** power))} faster recharge`,
    overcharge: () => `${percent(12 * power)} damage`,
    targeting: () => `${percent(8 * power)} crit chance`,
    breaker: () => `${percent(30 * power)} crit damage`,
    splitter: () => `+${levels} projectiles`,
  };
  return text[id]();
}

/** One line per possible level, so every card has the same shape. */
function levelRows(maxLevel: number, level: number, rows: (at: number) => [Rarity | null, string, string]): Node {
  const list = el('ol', 'vs-ranks');
  for (let at = 1; at <= 5; at++) {
    if (at > maxLevel) {
      list.append(el('li', 'vs-rank-none'));
      continue;
    }
    const [rarity, label, gain] = rows(at);
    const state = at > level ? 'vs-rank-next' : rarity ? `vs-r-${rarity}` : 'vs-rank-plain';
    // One span a gain, so a column can stack them.
    const gains = el('span', 'vs-gains', ...gain.split(' · ').map((part) => el('span', '', part)));
    list.append(el('li', state, el('b', '', String(at)), el('span', 'vs-rank-rarity', label), gains));
  }
  return list;
}

const rarityName = (rarity: Rarity | null): string => (rarity ? RARITIES[rarity].name : '');

const ORDER: Rarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];

function cardHead(iconId: Parameters<typeof icon>[0], name: string, tag: string): Node {
  return el('div', 'vs-item-head', icon(iconId), el('b', '', name), el('span', 'vs-item-tag', tag));
}

/** An owned weapon, passive or mythic: what it does, and what each level gave. */
export function itemCard(world: World, id: WeaponId | PassiveId | MythicId): HTMLElement {
  if (id in MYTHIC_INFO) {
    const { name, description } = MYTHIC_INFO[id as MythicId];
    return el('div', 'vs-item vs-r-mythic', cardHead(id, name, 'Mythic'), el('p', 'vs-item-text', description));
  }
  const history = world.history[id as WeaponId | PassiveId] ?? [];
  const best = history.reduce<Rarity>((top, r) => (r && ORDER.indexOf(r) > ORDER.indexOf(top) ? r : top), 'common');
  const weapon = world.weapons.find((w) => w.id === id);
  if (weapon) {
    const info = WEAPON_INFO[weapon.id];
    const form = weapon.evolved ? EVOLUTIONS[weapon.evolved] : null;
    const card = el(
      'div',
      `vs-item vs-item-weapon vs-r-${best}`,
      cardHead(
        weapon.evolved ?? weapon.id,
        form ? form.name : info.name,
        form ? 'Evolved' : `Lv ${weapon.level}/${info.maxLevel}`,
      ),
      el('p', 'vs-item-text', form ? form.description : info.describe(1, 1)),
    );
    if (!form) {
      const now = WEAPON_NUMBERS[weapon.id](weapon.level);
      const stats = [`${Math.round(now.damage * weapon.boost)} dmg`];
      if (now.targets) stats.push(`${now.targets} targets`);
      if (now.blades) stats.push(`${now.blades} blades`);
      if (now.cooldown) stats.push(`every ${now.cooldown.toFixed(2)}s`);
      card.append(el('p', 'vs-item-total', stats.join(' · ')));
    }
    card.append(
      levelRows(info.maxLevel, weapon.level, (at) => {
        const rarity = history[at - 1] ?? null;
        return [
          rarity,
          at === 1 && !rarity ? 'Start' : rarityName(rarity),
          at === 1 ? 'New weapon' : weaponGain(weapon.id, at, rarity),
        ];
      }),
    );
    if (!form) {
      const partner = EVOLUTION_PASSIVE[weapon.id];
      const owned = !!world.passives[partner];
      const paths = PATHS[weapon.id].map((path) => EVOLUTIONS[path].name).join(' or ');
      card.append(
        el(
          'p',
          owned ? 'vs-item-evolve vs-met' : 'vs-item-evolve',
          `${owned ? '✓' : '○'} Lv ${info.maxLevel} + ${PASSIVE_INFO[partner].name} → choose ${paths}`,
        ),
      );
    }
    return card;
  }
  const passive = id as PassiveId;
  const info = PASSIVE_INFO[passive];
  const level = world.passives[passive] ?? 0;
  return el(
    'div',
    `vs-item vs-r-${best}`,
    cardHead(passive, info.name, `Lv ${level}/${info.maxLevel}`),
    el('p', 'vs-item-total', passiveGain(world, passive, world.power[passive] ?? level, level)),
    levelRows(info.maxLevel, level, (at) => {
      const rarity = history[at - 1] ?? null;
      const mult = rarity ? RARITIES[rarity].passive : 1;
      // The card's total names the stat, so a row only needs the number.
      return [rarity, rarityName(rarity), passiveGain(world, passive, mult, 1).split(' ', 1)[0]];
    }),
  );
}

const cardGrid = (world: World, kind: string, ids: (WeaponId | PassiveId | MythicId)[]) =>
  el('ul', `vs-build-details ${kind}`, ...ids.map((id) => el('li', '', itemCard(world, id))));

/** A full-width card for each weapon. */
export function weaponDetails(world: World): HTMLElement {
  return cardGrid(
    world,
    'vs-build-weapons',
    world.weapons.map((w) => w.id),
  );
}

/** Passives and Mythics, side by side. */
export function upgradeDetails(world: World): HTMLElement {
  const ids = [...PASSIVE_IDS.filter((id) => world.passives[id]), ...world.mythics];
  return ids.length ? cardGrid(world, 'vs-build-rest', ids) : el('p', 'vs-muted', 'No upgrades yet.');
}

const tip = (world: World, id: WeaponId | PassiveId | MythicId): HTMLElement =>
  el('div', 'vs-tip', itemCard(world, id));

/** One icon in the HUD; its name and the rest are in the hover card. */
function hudTile(world: World, id: WeaponId | PassiveId | MythicId, className: string, label: string): HTMLElement {
  const tile = el('li', className, tip(world, id));
  tile.setAttribute('aria-label', label);
  return tile;
}

/** The HUD's build as icons: weapons, then passives and mythics. */
export function hudBuild(world: World): HTMLElement[] {
  const weapons = el('ul', 'vs-hud-weapons');
  for (const w of world.weapons) {
    const { state, name, level, max, note } = weaponProgress(world, w);
    const tile = hudTile(world, w.id, `vs-hud-weapon vs-weapon vs-state-${state}`, `${name}, level ${level}. ${note}`);
    tile.prepend(
      icon(w.evolved ?? w.id),
      ...(state === 'evolved' ? [] : [pips(level, max)]),
      ...(state === 'evolved' ? [el('b', '', '★')] : state === 'ready' ? [el('b', '', '●')] : []),
    );
    weapons.append(tile);
  }

  const items = el('ul', 'vs-hud-items');
  for (const id of PASSIVE_IDS) {
    const level = world.passives[id];
    if (!level) continue;
    const { name, maxLevel } = PASSIVE_INFO[id];
    const tile = hudTile(world, id, 'vs-hud-item vs-passive', `${name}, level ${level} of ${maxLevel}`);
    tile.prepend(icon(id), el('b', '', level < maxLevel ? String(level) : '✓'));
    items.append(tile);
  }
  for (const id of world.mythics) {
    const tile = hudTile(world, id, 'vs-hud-item vs-mythic', MYTHIC_INFO[id].name);
    tile.prepend(icon(id));
    items.append(tile);
  }
  return [weapons, items];
}

export function buildList(world: World): HTMLElement {
  const list = el('ul', 'vs-build');
  const add = (kind: 'weapon' | 'passive', id: WeaponId | PassiveId, level: number) => {
    const info = kind === 'weapon' ? WEAPON_INFO[id as WeaponId] : PASSIVE_INFO[id as PassiveId];
    list.append(
      el(
        'li',
        `vs-chip vs-${kind}`,
        icon(id),
        el('span', 'vs-chip-body', el('span', 'vs-chip-name', info.name), pips(level, info.maxLevel)),
      ),
    );
  };
  for (const w of world.weapons) {
    if (!w.evolved) {
      add('weapon', w.id, w.level);
      continue;
    }
    const { id, name } = EVOLUTIONS[w.evolved];
    list.append(el('li', 'vs-chip vs-evolved', icon(id), el('span', 'vs-chip-name', name)));
  }
  for (const id of PASSIVE_IDS) {
    const level = world.passives[id];
    if (level) add('passive', id, level);
  }
  for (const id of world.mythics) {
    list.append(el('li', 'vs-chip vs-mythic', icon(id), el('span', 'vs-chip-name', MYTHIC_INFO[id].name)));
  }
  return list;
}

/** Numeric fingerprint of the build, so the HUD can detect changes without allocating. */
export function buildKey(world: World): number {
  let key = 0;
  for (const id of WEAPON_IDS) {
    let level = 0;
    // Evolved weapons count past the top level.
    for (const w of world.weapons) if (w.id === id) level = w.level + (w.evolved ? 8 : 0);
    key = key * 16 + level;
  }
  for (const id of PASSIVE_IDS) key = key * 16 + (world.passives[id] ?? 0);
  let owned = 0;
  MYTHIC_IDS.forEach((id, i) => (owned |= world.mythics.includes(id) ? 1 << i : 0));
  return key * 32 + owned;
}

/** Every recipe the run can reach, and how far along it is. */
export function recipeList(world: World): HTMLElement {
  const list = el('ul', 'vs-recipes');
  for (const id of WEAPON_IDS) {
    if (id === 'lance' && !world.loadout.lance) continue;
    const passive = EVOLUTION_PASSIVE[id];
    const weapon = world.weapons.find((w) => w.id === id);
    const max = WEAPON_INFO[id].maxLevel;
    const taken = weapon?.evolved;
    const level = weapon?.level ?? 0;
    const owned = (world.passives[passive] ?? 0) > 0;
    const need = (met: boolean, text: string) =>
      el('span', met ? 'vs-need vs-met' : 'vs-need', `${met ? '✓' : '○'} ${text}`);
    const form = (path: (typeof PATHS)[WeaponId][number]) => {
      const { name, description } = EVOLUTIONS[path];
      const state = !taken ? '' : taken === path ? ' vs-taken' : ' vs-passed';
      return el('div', `vs-form${state}`, icon(path), el('b', '', name), el('p', '', description));
    };
    list.append(
      el(
        'li',
        '',
        el(
          'div',
          'vs-recipe-head',
          el('b', '', WEAPON_INFO[id].name),
          ...(taken
            ? [el('span', 'vs-need vs-met', '★ Evolved')]
            : [
                need(level >= max, `Lv ${max}${level && level < max ? ` (now ${level})` : ''}`),
                need(owned, PASSIVE_INFO[passive].name),
                el('span', 'vs-recipe-pick', 'then choose one'),
              ]),
        ),
        el('div', 'vs-forms', ...PATHS[id].map(form)),
      ),
    );
  }
  return list;
}

/** Chips for the active modifiers. `explain` says what each does, on hover or written out. */
export function modifierList(modifiers: readonly ModifierId[], explain?: 'hover' | 'text'): HTMLElement {
  const list = el('ul', explain === 'text' ? 'vs-mod-lines' : 'vs-mods-active');
  list.setAttribute('aria-label', 'Active modifiers');
  for (const id of modifiers) {
    const { name, description, bonus } = MODIFIERS[id];
    const effect = `${description} +${Math.round(bonus * 100)}% score.`;
    const chip = el('li', 'vs-chip vs-mod-chip', icon(id), name);
    if (explain === 'hover') chip.append(el('div', 'vs-tip', effect));
    list.append(explain === 'text' ? el('li', '', chip.firstChild!, el('b', '', name), el('span', '', effect)) : chip);
  }
  return list;
}

const SOURCE_NAMES: Partial<Record<DamageSource, string>> = { bomb: 'Overload', dash: 'Dash' };

function sourceName(world: World, id: DamageSource): string {
  const evolved = world.weapons.find((w) => w.id === id && w.evolved);
  if (evolved?.evolved) return EVOLUTIONS[evolved.evolved].name;
  return WEAPON_INFO[id as WeaponId]?.name ?? MYTHIC_INFO[id as keyof typeof MYTHIC_INFO]?.name ?? SOURCE_NAMES[id]!;
}

/** Damage dealt by each source, biggest first, each bar measured against the biggest. */
export function damageList(world: World): HTMLElement {
  const rows = (Object.entries(world.damageBy) as [DamageSource, number][])
    .filter(([, v]) => v > 0)
    .toSorted((a, b) => b[1] - a[1]);
  const total = rows.reduce((sum, [, v]) => sum + v, 0);
  const list = el('ul', 'vs-damage');
  for (const [id, value] of rows) {
    const bar = el('i');
    bar.style.transform = `scaleX(${value / rows[0][1]})`;
    list.append(
      el(
        'li',
        '',
        el('span', '', sourceName(world, id)),
        el('span', 'vs-damage-bar', bar),
        el(
          'span',
          'vs-damage-value',
          `${Math.round(value).toLocaleString('en-US')} · ${Math.round((100 * value) / total)}%`,
        ),
      ),
    );
  }
  return list;
}
