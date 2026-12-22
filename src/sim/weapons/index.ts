import { DT } from '../constants.ts';
import type { World, WeaponId, WeaponState } from '../types.ts';
import { updateArc } from './arc.ts';

const UPDATE: Partial<Record<WeaponId, (world: World, weapon: WeaponState) => void>> = {
  arc: updateArc,
};

export function updateWeapons(world: World): void {
  for (const weapon of world.weapons) {
    weapon.timer -= DT;
    UPDATE[weapon.id]?.(world, weapon);
  }
}
