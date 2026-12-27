/** What wake's third form and signature mod have in flight. Plain data, so a saved run keeps it. */
export type WakeRig = Record<string, never>;

export const createWakeRig = (): WakeRig => ({});
