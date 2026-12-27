/** The weapons a run can start with, in the order Run setup shows them. All but Arc have to be unlocked. */
export const START_WEAPONS = ["arc", "orbit", "pulse", "lance", "wake", "mines", "drones", "harpoon"] as const;
export type StartWeapon = (typeof START_WEAPONS)[number];

type LockedStart = Exclude<StartWeapon, "arc">;
/** Lance's start has an id of its own: the unlock "lance" is the one that puts it in the cards. */
export type StartUnlockId = Exclude<LockedStart, "lance"> | "lance-start";

/** The unlock that opens a weapon as a start. */
export const startUnlock = (weapon: LockedStart): StartUnlockId => (weapon === "lance" ? "lance-start" : weapon);
