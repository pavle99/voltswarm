/** What drones's third form and signature mod have in flight. Plain data, so a saved run keeps it. */
export interface DronesRig {
  /** Seconds before each escort can catch another shot, by drone index. */
  catching: number[];
  /** Rams each escort has made since its last Payload burst. */
  rams: number[];
}

export const createDronesRig = (): DronesRig => ({ catching: [], rams: [] });
