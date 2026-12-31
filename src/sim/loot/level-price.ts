/** What a level costs before the boss. Apart from gems.ts, which Magnet's charge can't import. */
export function xpForLevel(level: number): number {
  return Math.floor(5 + (level - 1) * 5 + (level - 1) ** 2 * 0.5);
}
