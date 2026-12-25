/** The build and modifier chips shared by the HUD, pause and summary screens. */
import { EVOLUTION_PASSIVE, EVOLUTIONS, PATHS } from '../sim/evolutions.ts';
import { MODIFIERS } from '../sim/modifiers.ts';
import { MYTHIC_IDS, MYTHIC_INFO } from '../sim/mythics.ts';
import type { DamageSource, ModifierId, MythicId, PassiveId, WeaponId, World } from '../sim/types.ts';
import { PASSIVE_INFO, WEAPON_INFO } from '../sim/upgrades.ts';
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

/** What an owned weapon, passive or mythic does, for the HUD's hover card and the pause screen. */
export function itemDetail(world: World, id: WeaponId | PassiveId | MythicId): HTMLElement {
  const detail = el('div', 'vs-detail');
  const weapon = world.weapons.find((w) => w.id === id);
  if (weapon) {
    const info = WEAPON_INFO[weapon.id];
    const form = weapon.evolved ? EVOLUTIONS[weapon.evolved] : null;
    detail.append(el('p', '', el('b', '', form ? form.name : `${info.name} · Lv ${weapon.level}/${info.maxLevel}`)));
    detail.append(el('p', '', form ? form.description : info.describe(1, 1)));
    if (!form) {
      const passive = PASSIVE_INFO[EVOLUTION_PASSIVE[weapon.id]].name;
      detail.append(el('p', '', `Evolves at Lv ${info.maxLevel} with ${passive}, into one of:`));
      for (const path of PATHS[weapon.id]) {
        detail.append(el('p', '', `${EVOLUTIONS[path].name}: ${EVOLUTIONS[path].description}`));
      }
    }
  } else if (id in MYTHIC_INFO) {
    const { name, description } = MYTHIC_INFO[id as MythicId];
    detail.append(el('p', '', el('b', '', `${name} · Mythic`)), el('p', '', description));
  } else {
    const info = PASSIVE_INFO[id as PassiveId];
    const level = world.passives[id as PassiveId] ?? 0;
    detail.append(el('p', '', el('b', '', `${info.name} · Lv ${level}/${info.maxLevel}`)));
    detail.append(el('p', '', `A common level: ${info.describe(2, 1)}`));
  }
  return detail;
}

/** Everything owned, each with its explanation. */
export function buildDetails(world: World): HTMLElement {
  const owned = [
    ...world.weapons.map((w) => ({ id: w.id, icon: w.evolved ?? w.id })),
    ...PASSIVE_IDS.filter((id) => world.passives[id]).map((id) => ({ id, icon: id })),
    ...world.mythics.map((id) => ({ id, icon: id })),
  ];
  return el('ul', 'vs-build-details', ...owned.map((o) => el('li', '', icon(o.icon), itemDetail(world, o.id))));
}

const tip = (world: World, id: WeaponId | PassiveId | MythicId): HTMLElement =>
  el('div', 'vs-tip', itemDetail(world, id));

/** The HUD's build: each weapon with its way to evolving, then passives and mythics. */
export function hudBuild(world: World): HTMLElement[] {
  const weapons = el('ul', 'vs-hud-weapons');
  for (const w of world.weapons) {
    const { state, name, level, max, note } = weaponProgress(world, w);
    const head = el('span', 'vs-hud-head', el('span', 'vs-hud-name', name));
    head.append(el('b', '', state === 'evolved' ? '★' : `Lv ${level}/${max}`));
    weapons.append(
      el(
        'li',
        `vs-hud-weapon vs-weapon vs-state-${state}`,
        icon(w.evolved ?? w.id),
        el(
          'span',
          'vs-hud-body',
          head,
          ...(state === 'evolved' ? [] : [pips(level, max)]),
          el('span', 'vs-hud-note', note),
        ),
        tip(world, w.id),
      ),
    );
  }

  const items = el('ul', 'vs-hud-items');
  for (const id of PASSIVE_IDS) {
    const level = world.passives[id];
    if (!level) continue;
    const { name, maxLevel } = PASSIVE_INFO[id];
    items.append(
      el(
        'li',
        'vs-hud-item vs-passive',
        icon(id),
        el('span', 'vs-hud-name', name),
        el('b', '', `${level}/${maxLevel}`),
        tip(world, id),
      ),
    );
  }
  for (const id of world.mythics) {
    items.append(
      el('li', 'vs-hud-item vs-mythic', icon(id), el('span', 'vs-hud-name', MYTHIC_INFO[id].name), tip(world, id)),
    );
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
    const done = taken !== undefined;
    const paths = (taken ? [taken] : PATHS[id]).map((path) => EVOLUTIONS[path]);
    const part = (met: boolean, text: string) => el('span', met ? 'vs-met' : '', met ? `✓ ${text}` : text);
    list.append(
      el(
        'li',
        done ? 'vs-done' : '',
        icon(paths[0].id),
        el('b', '', paths.map((p) => p.name).join(' or ')),
        part(done || (weapon?.level ?? 0) >= max, `${WEAPON_INFO[id].name} Lv ${max}`),
        part(done || (world.passives[passive] ?? 0) > 0, PASSIVE_INFO[passive].name),
        el('small', '', paths.map((p) => (done ? p.description : `${p.name}: ${p.description}`)).join(' ')),
      ),
    );
  }
  return list;
}

export function modifierList(modifiers: readonly ModifierId[]): HTMLElement {
  const list = el('ul', 'vs-mods-active');
  list.setAttribute('aria-label', 'Active modifiers');
  for (const id of modifiers) list.append(el('li', 'vs-chip vs-mod-chip', icon(id), MODIFIERS[id].name));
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
