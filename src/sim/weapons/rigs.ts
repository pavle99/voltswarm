/** The state of every weapon's third form and signature mod, one part each. */
import { createArcRig, type ArcRig } from "./arc-rig.ts";
import { createDronesRig, type DronesRig } from "./drones-rig.ts";
import { createHarpoonRig, type HarpoonRig } from "./harpoon-rig.ts";
import { createLanceRig, type LanceRig } from "./lance-rig.ts";
import { createMinesRig, type MinesRig } from "./mines-rig.ts";
import { createOrbitRig, type OrbitRig } from "./orbit-rig.ts";
import { createPulseRig, type PulseRig } from "./pulse-rig.ts";
import { createWakeRig, type WakeRig } from "./wake-rig.ts";

export interface Rigs {
  arc: ArcRig;
  orbit: OrbitRig;
  pulse: PulseRig;
  lance: LanceRig;
  wake: WakeRig;
  mines: MinesRig;
  drones: DronesRig;
  harpoon: HarpoonRig;
}

export const createRigs = (): Rigs => ({
  arc: createArcRig(),
  orbit: createOrbitRig(),
  pulse: createPulseRig(),
  lance: createLanceRig(),
  wake: createWakeRig(),
  mines: createMinesRig(),
  drones: createDronesRig(),
  harpoon: createHarpoonRig(),
});
