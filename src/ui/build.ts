/** The build and modifier chips shared by the HUD, pause and summary screens. */
import { MODIFIERS } from '../sim/modifiers.ts';
import type { ModifierId, PassiveId, WeaponId, World } from '../sim/types.ts';
import { PASSIVE_INFO, WEAPON_INFO } from '../sim/upgrades.ts';
import { el } from './dom.ts';
import { icon } from './icons.ts';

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
  for (const w of world.weapons) add('weapon', w.id, w.level);
  for (const id of PASSIVE_IDS) {
    const level = world.passives[id];
    if (level) add('passive', id, level);
  }
  return list;
}

/** Numeric fingerprint of the build, so the HUD can detect changes without allocating. */
export function buildKey(world: World): number {
  let key = 0;
  for (const id of WEAPON_IDS) {
    let level = 0;
    for (const w of world.weapons) if (w.id === id) level = w.level;
    key = key * 16 + level;
  }
  for (const id of PASSIVE_IDS) key = key * 16 + (world.passives[id] ?? 0);
  return key;
}

export function modifierList(modifiers: readonly ModifierId[]): HTMLElement {
  const list = el('ul', 'vs-mods-active');
  list.setAttribute('aria-label', 'Active modifiers');
  for (const id of modifiers) list.append(el('li', 'vs-chip vs-mod-chip', icon(id), MODIFIERS[id].name));
  return list;
}
