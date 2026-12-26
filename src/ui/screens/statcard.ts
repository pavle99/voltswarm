/** The Tab card with the player's current numbers. */
import type { World } from "../../sim/types.ts";
import { el } from "../dom.ts";
import { statList, statRows } from "../stats.ts";

export function createStatCard(overArena: () => boolean) {
  const root = el("aside", "vs-statcard");
  root.hidden = true;
  /** Tab toggles it; stays that way from run to run and across visits. */
  let open = false;
  let shown = "";

  function draw(world: World): void {
    const rows = statRows(world);
    const key = String(rows);
    if (key === shown) return;
    shown = key;
    root.replaceChildren(el("h3", "", "Stats"), statList(rows), el("p", "vs-muted", "Tab to close"));
  }

  return {
    root,
    setOpen(next: boolean): void {
      open = next;
    },
    /** Flips it, and says whether it is now open. */
    toggle: (): boolean => (open = !open),
    /** Only over the arena and the level-up cards; menus keep Tab for moving focus. */
    refresh(world: World | null): void {
      const show = open && world !== null && overArena();
      root.hidden = !show;
      if (show) draw(world);
    },
  };
}
