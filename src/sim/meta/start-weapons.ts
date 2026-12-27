/** The weapons a run can start with, in the order Run setup shows them. All but Arc have to be unlocked. */
export const START_WEAPONS = ["arc", "orbit", "pulse", "lance", "wake", "mines", "drones", "harpoon"] as const;
export type StartWeapon = (typeof START_WEAPONS)[number];
