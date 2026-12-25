/**
 * Share of a hit's damage left at `distance` from where it started: all of it up to `core`,
 * then easing down to `edge` at `far` and beyond.
 */
export function falloff(distance: number, core: number, far: number, edge: number): number {
  const t = Math.min(1, Math.max(0, (distance - core) / (far - core)));
  return 1 - (1 - edge) * t;
}
