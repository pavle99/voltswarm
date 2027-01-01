import type { ModifierId } from "../sim/meta/rules.ts";
/** Inline icons on a 24×24 grid, drawn with the current text colour. */
import type { ModId } from "../sim/mods/info.ts";
import type { EvolutionId, MythicId, PassiveId, PickupKind, WeaponId } from "../sim/types.ts";
import type { BoonId } from "../sim/upgrades/boon-info.ts";

export type IconName =
  | WeaponId
  | PassiveId
  | PickupKind
  | ModifierId
  | MythicId
  | EvolutionId
  | ModId
  | BoonId
  | "decoy"
  | "copy"
  | "slot"
  | "shrine"
  | "lock";

// Passive "magnet" and pickup "magnet" share a name, and a drawing.
const ICONS: Record<IconName, string> = {
  // Weapons
  arc: '<path d="M4 19 10 9l3 6 7-10"/><circle cx="4" cy="19" r="2"/><circle cx="20" cy="5" r="2"/>',
  orbit:
    '<circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="12" r="8" stroke-dasharray="8 8.75"/><path d="M19 3l2 5-5 0zM5 21l-2-5 5 0z"/>',
  pulse:
    '<circle cx="12" cy="12" r="2"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="10" stroke-dasharray="3 3.24"/>',
  lance: '<path d="M4 20 17 7M14 4h6v6M3 15l3-3M12 21l3-3"/>',
  wake: '<path d="M12 2l4 7h-8zM12 12c3 1.500 3 3.500 0 5s-3 3.500 0 5M6 14c1.500 1.500 1.500 3 0 4.500M18 14c-1.500 1.500-1.500 3 0 4.500"/>',
  mines:
    '<circle cx="12" cy="13" r="5"/><circle cx="12" cy="13" r="1.5"/><path d="M12 3v5M12 18v3M4 13h3M17 13h3M6 7l2.500 2.500M18 7l-2.500 2.500"/>',
  drones:
    '<path d="M12 3l3 6-3-1.500L9 9zM5 12l3 6-3-1.500L2 18zM19 12l3 6-3-1.500-3 1.500z"/><path d="M12 12v3M9 18h6"/>',
  harpoon: '<path d="M21 3l-8 1.500 6.500 6.500zM16 8l-7 7"/><path d="M9 15c-3 0-5 1-5 3s3 3 5 1"/>',
  // Mirage's ability: a ship and the see-through one behind it.
  decoy: '<path d="M21 12 11 6l2 6-2 6z"/><path d="M10 7 3 12l7 5" stroke-dasharray="2.500 2.500"/>',
  // Passives
  thrusters: '<path d="M5 12l7-8 7 8M5 19l7-8 7 8"/>',
  plating: '<path d="M12 3l8 3v6c0 5-3.500 7.500-8 9-4.500-1.500-8-4-8-9V6zM12 8v8M8 12h8"/>',
  magnet: '<path d="M5 3v9a7 7 0 0 0 14 0V3h-4.500v9a2.500 2.500 0 0 1-5 0V3zM5 7h4.500M14.500 7H19"/>',
  capacitor: '<path d="M2 12h7M15 12h7M9 5v14M15 5v14"/>',
  overcharge: '<path d="M13 2 4 14h6l-1 8 10-13h-6z"/>',
  targeting:
    '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.5"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  breaker: '<path d="M12 2l2.500 6.500L21 6l-3 6 4 4-7-.500L12 22l-2.500-6.500L2 17l4.500-4.500L3 6l6.500 2.500z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  chain: '<circle cx="7" cy="8" r="4"/><circle cx="17" cy="10" r="3"/><circle cx="11" cy="18" r="3.500"/>',
  conductor: '<path d="M12 3 8 11h4l-2 6M12 11l7-6M12 11l8 8M10 17l-6 4"/>',
  phoenix: '<path d="M12 21c-4 0-6-3-6-6 0-4 4-5 4-11 3 2 4 4 4 7 1 0 2-1 2-3 2 2 3 4 3 7 0 3-3 6-7 6z"/>',
  twin: '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>',
  reactor: '<path d="M12 2l8 5v10l-8 5-8-5V7z"/><path d="M12 2l-2 9 4 3-2 8"/>',
  volley: '<path d="M7.500 10l4.500 6-4.500 6L3 16zM11 8l2-6M14 11l7-7M16 15l6-2"/>',
  redline: '<path d="M4 18a9 9 0 1 1 16 0M12 14l5-6"/><circle cx="12" cy="14" r="1.500"/><path d="M4 12h2M12 5v2"/>',
  slipstream:
    '<path d="M22 12l-9-6.500 2.500 6.500-2.500 6.500zM2 7c2-1.500 4 1.500 7 0M2 12h9M2 17c2-1.500 4 1.500 7 0"/>',
  horizon:
    '<circle cx="12" cy="12" r="4.500"/><path d="M7.500 11C4 11.500 1.500 12.500 1.500 13.500c0 3 21 3 21 0 0-1-2.500-2-6-2.500M4.500 8a8.500 8.500 0 0 1 15 0M7 19a8.500 8.500 0 0 0 10 0"/>',
  siege: '<circle cx="12" cy="12" r="10" stroke-dasharray="11.700 4"/><path d="M7 16.500v-9h3v3h4v-3h3v9z"/>',
  halo: '<circle cx="12" cy="14.500" r="2"/><path d="M12 1l3 4.500-3 4.500-3-4.500zM4.500 13l3 4.500-3 4.500-3-4.500zM19.500 13l3 4.500-3 4.500-3-4.500z"/>',
  entangle: '<circle cx="6" cy="7" r="3.500"/><circle cx="18" cy="17" r="3.500"/><path d="M9 5c8-2 8 6 3 7s-5 9 3 7"/>',
  fortune:
    '<path d="M12 11C8 11 6 9 7 6.500S11 4 12 7c1-3 4-3 5-.500S16 11 12 11zM12 11c4 0 6 2 5 4.500S13 18 12 15c-1 3-4 3-5 .500S8 11 12 11zM12 15q0 4 3 7"/>',
  regenerator: '<path d="M20 12a8 8 0 1 1-2.500-5.800M18 2v5h-5M12 8.500v7M8.500 12h7"/>',
  splitter: '<path d="M12 21v-8L5 5M12 13l7-8M5 10V5h5M14 5h5v5"/>',
  // Endless upgrades
  bulkhead: '<path d="M4 4h16v16H4zM4 12h16M12 4v8M8 12v8M16 12v8"/>',
  dampers: '<path d="M3 7c3-3 6 3 9 0s6 3 9 0M3 12c3-3 6 3 9 0s6 3 9 0M6 17h12M9 21h6"/>',
  boosters: '<path d="M12 2c3 3 4 6 4 10H8c0-4 1-7 4-10zM8 9l-4 5h4M16 9l4 5h-4M10 15l2 7 2-7"/>',
  coolant:
    '<path d="M12 2c4 5 7 8 7 12a7 7 0 0 1-14 0c0-4 3-7 7-12z"/><path d="M12 10v8M8.500 12l7 4M15.500 12l-7 4"/>',
  reticle: '<circle cx="12" cy="12" r="7"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>',
  // A shell going off, and a horseshoe.
  warhead: '<path d="M4 20 13 11M9 20 4 15M13 11c0-4 3-7 8-8-1 5-4 8-8 8z"/><path d="M4 4l3 3M11 3v3M3 11h3"/>',
  charm: '<path d="M6 21V11a6 6 0 0 1 12 0v10h-4V11a2 2 0 0 0-4 0v10zM6 17h4M14 17h4"/>',
  tractor: '<path d="M8 3h8l-1.500 4h-5zM9 9 3 20M15 9l6 11"/><path d="M12 19l2.500-3L12 13l-2.500 3zM7 21h10"/>',
  // Evolutions
  thunderhead: '<path d="M7 11a4 4 0 0 1 1-8 5 5 0 0 1 9 2 3 3 0 0 1 0 6z"/><path d="M13 11l-4 6h4l-2 5"/>',
  grinder:
    '<circle cx="12" cy="12" r="5"/><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/>',
  nova: '<circle cx="12" cy="12" r="3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5M5 5l3.5 3.5M15.5 15.5L19 19M19 5l-3.5 3.5M8.5 15.5L5 19"/>',
  railgun: '<path d="M3 9h18M3 15h18M7 12h14M7 6v12"/>',
  stormweb: '<path d="M12 3v6l-6 5-2 7M12 9l6 5 2 7M6 14l5 3-1 4M18 14l-5 3 1 4"/><circle cx="12" cy="9" r="1.5"/>',
  maelstrom: '<path d="M12 12c0-3 4-3 4 0 0 5-8 5-8 0 0-7 12-7 12 0 0 9-16 9-16 0C4 6 9 2 15 3"/>',
  undertow:
    '<circle cx="12" cy="12" r="3"/><path d="M12 2v5M9.500 4.500 12 7l2.500-2.500M12 22v-5M9.500 19.500 12 17l2.500 2.500M2 12h5M4.500 9.500 7 12l-2.500 2.500M22 12h-5M19.500 9.500 17 12l2.500 2.500"/>',
  daybreak:
    '<circle cx="12" cy="12" r="4"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5M4 4l4 4M16 16l4 4M20 4l-4 4M8 16l-4 4"/>',
  livewire: '<path d="M2 17c4 0 4-10 8-10s4 10 8 10c2 0 3-1 4-3"/><path d="M6 3v3M14 20v2M18 6l2-2M4 21l1.500-1.500"/>',
  afterburner: '<path d="M8 3h8l1 5H7zM7 11h10M12 22c-3-2-4-4.500-4-8h8c0 3.500-1 6-4 8zM12 14v3"/>',
  minefield:
    '<circle cx="12" cy="12" r="3"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M6.500 6.500l3.300 3.300M17.500 6.500l-3.300 3.300M6.500 17.500l3.300-3.300M17.500 17.500l-3.300-3.300"/>',
  limpet:
    '<path d="M12 6l5.500 3v6L12 18l-5.500-3V9z"/><circle cx="12" cy="4" r="2"/><circle cx="19.500" cy="16.500" r="2"/><circle cx="4.500" cy="16.500" r="2"/>',
  hive: '<path d="M12 2l3 1.800v3.500l-3 1.800-3-1.800V3.800zM7.500 10l3 1.800v3.500l-3 1.800-3-1.800v-3.500zM16.500 10l3 1.800v3.500l-3 1.800-3-1.800v-3.500z"/><path d="M12 19v3"/>',
  wolfpack:
    '<circle cx="12" cy="12" r="2.500"/><path d="M12 8l-2.500-6L12 3.500 14.500 2zM8.500 14L2 14.500l2.500 2L4 20zM15.500 14l6.500.500-2.500 2 .500 3.500z"/>',
  dragnet: '<path d="M4 4c0 10 6 16 16 16M4 4l16 16M4 10l10 10M4 4l3 3M10 4l10 10M16 4l4 4M4 16l4 4"/>',
  impaler: '<path d="M22 2l-7 2 5 5zM17.500 6.500L3 21"/><path d="M7 11l6 6M4.500 13.500l6 6"/>',
  faraday: '<circle cx="12" cy="12" r="10" stroke-dasharray="4 2.500"/><path d="M13 6l-4 7h3.500L11 18l4.500-7H12z"/>',
  boomerang: '<path d="M4 4c9 0 16 7 16 16l-4-1c0-7-5-12-11-12z"/><path d="M3 14a8 8 0 0 0 7 7M6 13l-3 1 0 3"/>',
  aftershock:
    '<circle cx="7" cy="16" r="2"/><circle cx="7" cy="16" r="5"/><circle cx="17" cy="7" r="1.5"/><circle cx="17" cy="7" r="4"/>',
  prism: '<path d="M2 19 8 7l6 11 4-12 4 5"/><circle cx="8" cy="7" r="1.5"/><circle cx="14" cy="18" r="1.5"/>',
  snare: '<path d="M14 15c6-1 8-9 2-11S3 6 4 12s9 8 12 2l2 7"/><path d="M11 8v3M11 13v.5"/>',
  tripwire:
    '<circle cx="4" cy="18" r="2.500"/><circle cx="12" cy="5" r="2.500"/><circle cx="20" cy="18" r="2.500"/><path d="M5.500 16l5-9M13.500 7l5 9M6.500 18h11"/>',
  aegis: '<path d="M12 6l5 2v4c0 3-2 5-5 6-3-1-5-3-5-6V8z"/><path d="M3 4l3 2M21 4l-3 2M12 22v-1M2 14h2M20 14h2"/>',
  wrecker:
    '<circle cx="16" cy="16" r="5"/><path d="M3 3l3 3M7 7l2 2M10.500 10.500l2 2"/><path d="M16 9V7M23 16h-2M21 11l1-1"/>',
  // Weapon mods
  echo: '<path d="M5 6l6 6-6 6M13 6l6 6-6 6" opacity="1"/><path d="M2 3v2M2 19v2"/>',
  cinders:
    '<path d="M12 3c1 4 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-8z"/><path d="M4 21h16M6 18h1M17 18h1"/>',
  overload: '<path d="M5 9h14l2 11H3z"/><circle cx="12" cy="5.500" r="2.500"/><path d="M13 11l-3 4h4l-3 4"/>',
  repulsor: '<circle cx="6" cy="12" r="3"/><path d="M11 6c3 3 3 9 0 12M15 4c4 4 4 12 0 16M19 2c5 6 5 14 0 20"/>',
  fracture: '<path d="M12 2v6l-3 3 4 3-2 8M9 11l-6-2M13 14l7 3M12 8l7-4M11 22l0 0M4 18l5-4"/>',
  chill: '<path d="M12 3v18M4.500 7.500l15 9M19.500 7.500l-15 9M9.500 5l2.500 2 2.500-2M9.500 19l2.500-2 2.500 2"/>',
  splinter: '<path d="M3 12h7l5-7h6M10 12l5 7h6M18 2l3 3-3 3M18 16l3 3-3 3"/>',
  cull: '<path d="M5 21 15 9M8 4c7-2 12 2 13 9-3-4-7-5-11-4z"/>',
  leech: '<path d="M12 3c4 6 6 8.500 6 12a6 6 0 0 1-12 0c0-3.500 2-6 6-12z"/><path d="M9.500 15h5M12 12.500v5"/>',
  salvage: '<path d="M3 7l4.500 4L12 4l4.500 7L21 7l-2 13H5z"/><path d="M12 12.500v5M9.500 15h5"/>',
  opener: '<circle cx="12" cy="12" r="9"/><path d="M10 9l3-2v10M10 17h6"/>',
  grounding: '<path d="M13 2 6 13h5l-1 5M4 18h16M7 21h10"/>',
  parry: '<path d="M4 20 16 8M14 4l6 6M5 5l5 5M3 9h3M9 3v3"/>',
  harvest: '<circle cx="12" cy="12" r="9" stroke-dasharray="6 4"/><path d="M12 8l3 4-3 4-3-4z"/>',
  afterglow: '<path d="M4 17 18 3M6 21h2M11 21h2M16 21h2M8 17h2M13 17h2M18 17h2"/>',
  rekindle:
    '<path d="M12 4c1 3 4 4 4 8a4 4 0 0 1-8 0c0-3 3-4 4-8z"/><path d="M4 14a8 8 0 0 0 16 0M20 14l-2 2M20 14l2 2"/>',
  lodestone: '<circle cx="12" cy="12" r="3"/><path d="M2 12h5M5 9l3 3-3 3M22 12h-5M19 9l-3 3 3 3M12 2v5M12 22v-5"/>',
  payload:
    '<path d="M12 3l4 8-4-2-4 2z"/><circle cx="12" cy="17" r="2"/><path d="M12 12v1M7 17h1M16 17h1M8.500 21l1-1M15.500 21l-1-1"/>',
  keg: '<path d="M7 7h10c2 4 2 9 0 13H7C5 16 5 11 7 7zM6 11h12M6 16h12M12 7V4l3-2"/>',
  // Pickups
  heal: '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/>',
  surge: '<path d="M12 2l3 7h7l-6 4.500 2.500 8-6.500-5-6.500 5L8 13.500 2 9h7z"/>',
  bomb: '<circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l3 3M16 16l3 3M19 5l-3 3M8 16l-3 3"/>',
  stasis: '<path d="M12 2v20M3.300 7l17.400 10M20.700 7 3.300 17M9 3.500l3 2.500 3-2.500M9 20.500l3-2.500 3 2.500"/>',
  // Modifiers
  overclock: '<circle cx="12" cy="13" r="8"/><path d="M12 13l4-4M9 2h6M12 2v3"/>',
  hardened: '<path d="M12 2l9 5v10l-9 5-9-5V7z"/><path d="M12 7l4.500 2.500v5L12 17l-4.500-2.500v-5z"/>',
  swarm: '<path d="M7 3l4 7H3zM17 3l4 7h-8zM12 13l4 7H8z"/>',
  frenzy: '<path d="M3 5l8 7-8 7M13 5l8 7-8 7"/>',
  fragile:
    '<path d="M12 21C6 17 3 13.500 3 9a4.500 4.500 0 0 1 9-1.500A4.500 4.500 0 0 1 21 9c0 4.500-3 8-9 12z"/><path d="M12 7.500 9.500 12l5 2-2.500 6"/>',
  famine: '<circle cx="12" cy="12" r="9"/><path d="M5.600 5.600l12.800 12.800M12 8v3M10.500 9.500h3"/>',
  scarred:
    '<path d="M12 21C6 17 3 13.500 3 9a4.500 4.500 0 0 1 9-1.500A4.500 4.500 0 0 1 21 9c0 4.500-3 8-9 12z"/><path d="M7 15l10-7M9 11l2 3M13 9l2 3"/>',
  shielded: '<path d="M12 2l8 3v7c0 5-4 8-8 10-4-2-8-5-8-10V5z"/><circle cx="12" cy="11" r="3"/>',
  draft: '<path d="M3 5h7v14H3zM14 5h7v14h-7z"/>',
  early: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5H8M17 2l4 4M21 2v4h-4"/>',
  blackout:
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3" stroke-dasharray="1 2"/><circle cx="12" cy="12" r="9.500" stroke-dasharray="3 3"/>',
  copy: '<path d="M9 9h11v11H9zM15 5V4H4v11h1"/>',
  shrine:
    '<circle cx="12" cy="12" r="9.500"/><circle cx="12" cy="12" r="2"/><path d="M12 5v2M12 17v2M5 12h2M17 12h2"/>',
  slot: '<path d="M5 5h14v14H5zM12 8v8M8 12h8"/>',
};

export function icon(name: IconName, className = ""): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", `vs-icon ${className}`.trim());
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = ICONS[name];
  return svg;
}
