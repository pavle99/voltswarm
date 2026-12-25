/** Plays one whole run without graphics. */
import type { Loadout } from '../../src/sim/meta.ts';
import { step } from '../../src/sim/step.ts';
import type { DamageSource, EvolutionId, Input, ModifierId, World } from '../../src/sim/types.ts';
import { chooseUpgrade, claimChest } from '../../src/sim/upgrades.ts';
import { createWorld } from '../../src/sim/world.ts';
import { type BotOptions, chooseCard, steer, THINK_EVERY } from './bot.ts';

export interface RunSpec extends BotOptions {
  seed: string;
  loadout: Loadout;
  modifiers: readonly ModifierId[];
}

/** won; died before the boss; died to it; ran out of time; or the sim broke. */
export type Outcome = 'won' | 'died' | 'boss' | 'timeout' | 'crash';

export interface RunReport {
  seed: string;
  outcome: Outcome;
  time: number;
  kills: number;
  level: number;
  forms: EvolutionId[];
  damage: Partial<Record<DamageSource, number>>;
  error?: string;
}

/** Longer than any run can last, so a stuck one is reported instead of hanging. */
const TICK_LIMIT = 700 * 60;

function outcomeOf(world: World): Outcome {
  if (world.status === 'won') return 'won';
  if (world.status !== 'lost') return 'crash';
  if (world.player.hp > 0) return 'timeout';
  return world.bossSpawned ? 'boss' : 'died';
}

/** Takes whatever screen is open. */
function resolve(world: World, spec: RunSpec): void {
  if (world.status === 'levelup') chooseUpgrade(world, chooseCard(world, world.offers, spec));
  else claimChest(world, chooseCard(world, world.reward, spec));
}

export function playRun(spec: RunSpec): RunReport {
  let world: World | null = null;
  let error: string | undefined;
  try {
    world = createWorld(spec.seed, spec.modifiers, spec.loadout);
    let input: Input = { x: 0, y: 0 };
    for (let i = 0; i < TICK_LIMIT && world.status !== 'won' && world.status !== 'lost'; i++) {
      if (world.status !== 'playing') {
        resolve(world, spec);
        continue;
      }
      if (world.tick % THINK_EVERY === 0) input = steer(world, spec);
      step(world, input);
      // A press is delivered once.
      input.dash = false;
      world.events.clear();
      if (!Number.isFinite(world.player.hp) || !Number.isFinite(world.player.x)) throw new Error('player state is NaN');
    }
    if (world.status !== 'won' && world.status !== 'lost') error = `still ${world.status} at the tick limit`;
  } catch (e) {
    error = e instanceof Error ? (e.stack ?? e.message) : String(e);
  }
  return {
    seed: spec.seed,
    outcome: error || !world ? 'crash' : outcomeOf(world),
    time: world?.time ?? 0,
    kills: world?.kills ?? 0,
    level: world?.player.level ?? 0,
    forms: world?.weapons.flatMap((w) => (w.evolved ? [w.evolved] : [])) ?? [],
    damage: world?.damageBy ?? {},
    error,
  };
}
