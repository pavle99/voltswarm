/** The build and modifier chips shared by the HUD, pause and summary screens. */
import { MODIFIERS } from '../sim/modifiers.ts';
import { MYTHIC_IDS, MYTHIC_INFO } from '../sim/mythics.ts';
import type { DamageSource, ModifierId, PassiveId, WeaponId, World } from '../sim/types.ts';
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
    for (const w of world.weapons) if (w.id === id) level = w.level;
    key = key * 16 + level;
  }
  for (const id of PASSIVE_IDS) key = key * 16 + (world.passives[id] ?? 0);
  let owned = 0;
  MYTHIC_IDS.forEach((id, i) => (owned |= world.mythics.includes(id) ? 1 << i : 0));
  return key * 32 + owned;
}

export function modifierList(modifiers: readonly ModifierId[]): HTMLElement {
  const list = el('ul', 'vs-mods-active');
  list.setAttribute('aria-label', 'Active modifiers');
  for (const id of modifiers) list.append(el('li', 'vs-chip vs-mod-chip', icon(id), MODIFIERS[id].name));
  return list;
}

const SOURCE_NAMES: Partial<Record<DamageSource, string>> = { bomb: 'Overload', dash: 'Dash' };

function sourceName(id: DamageSource): string {
  return WEAPON_INFO[id as WeaponId]?.name ?? MYTHIC_INFO[id as keyof typeof MYTHIC_INFO]?.name ?? SOURCE_NAMES[id]!;
}

/** Damage dealt by each source, biggest first, each bar measured against the biggest. */
export function damageList(world: World): HTMLElement {
  const rows = (Object.entries(world.damageBy) as [DamageSource, number][]).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const total = rows.reduce((sum, [, v]) => sum + v, 0);
  const list = el('ul', 'vs-damage');
  for (const [id, value] of rows) {
    const bar = el('i');
    bar.style.transform = `scaleX(${value / rows[0]![1]})`;
    list.append(
      el(
        'li',
        '',
        el('span', '', sourceName(id)),
        el('span', 'vs-damage-bar', bar),
        el('span', 'vs-damage-value', `${Math.round(value).toLocaleString('en-US')} · ${Math.round((100 * value) / total)}%`),
      ),
    );
  }
  return list;
}
