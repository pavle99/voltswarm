/** What is kept about level-ups that wait for the player to open them. */
export interface QueueState {
  /** `Input.hold` as of the last tick. */
  hold: boolean;
  /** The player opened what was waiting, and hasn't reached the end of it. */
  opening: boolean;
  /** A dealt choice was closed: `offers` and `held` wait to be opened again as they are. */
  shelved: boolean;
  /** One of those is for a level, and stays so if a Phoenix rises in the meantime. */
  keptLevel: boolean;
}

export interface QueueInput {
  /** Level-ups wait for the player to open them, as the setting says. */
  hold?: boolean;
  /** True on the one tick a request to open them is delivered. */
  open?: boolean;
}
