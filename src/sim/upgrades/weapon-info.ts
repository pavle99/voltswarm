import type { WeaponId } from "../types.ts";

export interface Info {
  name: string;
  maxLevel: number;
  /** Text for reaching `level`; `mult` is the rarity's passive multiplier. */
  describe(level: number, mult: number): string;
}

export const WEAPON_INFO: Record<WeaponId, Info> = {
  arc: {
    name: "Arc",
    maxLevel: 5,
    describe: (l) =>
      l === 1 ? "Lightning that jumps between nearby enemies." : "One more jump, more damage, fires faster.",
  },
  orbit: {
    name: "Orbit",
    maxLevel: 5,
    describe: (l) =>
      l === 1
        ? "Blades circle you and cut what they touch."
        : "Wider, harder-hitting blades; extra blade at even levels.",
  },
  lance: {
    name: "Lance",
    maxLevel: 5,
    describe: (l) => (l === 1 ? "A beam that pierces everything in a line." : "Wider, stronger, fires more often."),
  },
  pulse: {
    name: "Pulse",
    maxLevel: 5,
    describe: (l) => (l === 1 ? "A shockwave ring around you, strongest up close." : "Bigger, stronger rings."),
  },
  wake: {
    name: "Wake",
    maxLevel: 5,
    describe: (l) =>
      l === 1
        ? "You leave a burning trail, which circles you when you stop. Sparks jump from it to nearby enemies."
        : "The trail burns hotter, longer and wider, and throws another spark.",
  },
  mines: {
    name: "Mines",
    maxLevel: 5,
    describe: (l) =>
      l === 1
        ? "Drops mines behind you. Once armed, they crawl towards enemies and blow up."
        : "Bigger, stronger blasts, dropped more often; extra mine at even levels.",
  },
  drones: {
    name: "Drones",
    maxLevel: 5,
    describe: (l) =>
      l === 1
        ? "Small drones fly out, ram enemies of their own choosing and come back."
        : "Harder hits and longer flights; extra drone at odd levels.",
  },
  harpoon: {
    name: "Harpoon",
    maxLevel: 5,
    describe: (l) =>
      l === 1
        ? "Hooks the toughest enemy in reach and swings it through the others. Big ones hit harder."
        : "Hits harder, holds longer and fires more often.",
  },
};
