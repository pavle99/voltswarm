/** Player preferences kept between visits. Pure, so it can be tested in Node. */
import { SPEEDS } from "./speed.ts";

export interface Settings {
  shake: boolean;
  flash: boolean;
  numbers: boolean;
  bars: boolean;
  muted: boolean;
  /** The damage panel in the HUD. */
  damage: boolean;
  /** The speed drops to 1× when a hit leaves the player low. */
  slowOnLow: boolean;
  /** The build's icons in the HUD. */
  buildIcons: boolean;
  /** The Tab stats card. */
  stats: boolean;
  /** Level-ups wait until the player opens them. */
  holdLevels: boolean;
  /** In endless, level-ups are taken for the player. */
  pickLevels: boolean;
  speed: number;
  /** Volumes, 0..1. */
  music: number;
  sfx: number;
}

type Flag =
  | "shake"
  | "flash"
  | "numbers"
  | "bars"
  | "damage"
  | "buildIcons"
  | "muted"
  | "slowOnLow"
  | "stats"
  | "holdLevels"
  | "pickLevels";

export type VolumeKind = "music" | "sfx";

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  shake: true,
  flash: true,
  numbers: true,
  bars: true,
  damage: true,
  buildIcons: true,
  muted: false,
  slowOnLow: true,
  stats: false,
  holdLevels: false,
  pickLevels: false,
  speed: 1,
  music: 1,
  sfx: 1,
};

/** Anything missing or unreadable falls back to its default, one field at a time. */
export function parseSettings(data: unknown): Settings {
  const raw = (typeof data === "object" && data !== null ? data : {}) as Record<string, unknown>;
  const flag = (key: Flag): boolean => {
    const value = raw[key];
    return typeof value === "boolean" ? value : DEFAULT_SETTINGS[key];
  };
  const volume = (key: VolumeKind): number => {
    const value = raw[key];
    return typeof value === "number" && Number.isFinite(value)
      ? Math.min(1, Math.max(0, value))
      : DEFAULT_SETTINGS[key];
  };
  return {
    shake: flag("shake"),
    flash: flag("flash"),
    numbers: flag("numbers"),
    bars: flag("bars"),
    damage: flag("damage"),
    buildIcons: flag("buildIcons"),
    muted: flag("muted"),
    slowOnLow: flag("slowOnLow"),
    stats: flag("stats"),
    holdLevels: flag("holdLevels"),
    pickLevels: flag("pickLevels"),
    speed: SPEEDS.find((s) => s === raw.speed) ?? DEFAULT_SETTINGS.speed,
    music: volume("music"),
    sfx: volume("sfx"),
  };
}
