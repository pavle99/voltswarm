/** The mini-boss on the HUD: a short warning before it arrives, then a health bar of its own. */
import { findReaver } from "../../sim/bosses/reaver.ts";
import type { StageId, World } from "../../sim/types.ts";
import { el } from "../dom.ts";
import { REAVER_CARD } from "./announce.ts";

/** As it is drawn on the arena (render/renderer/palette.ts). */
const COLORS: Record<StageId, string> = { grid: "#c6ff3d", rift: "#2affc8", foundry: "#b58cff" };

export function miniBossHud() {
  const fill = el("div", "vs-fill");
  const bar = el("div", "vs-bar vs-reaver", fill, el("span", "vs-bar-label", REAVER_CARD.name.toUpperCase()));
  const banner = el(
    "div",
    "vs-swarm vs-reaver-warning",
    el("b", "", REAVER_CARD.name),
    el("span", "", "Something is hunting you"),
  );
  banner.setAttribute("role", "status");
  bar.hidden = true;
  banner.hidden = true;
  let shownFill = -1;
  let shownStage: StageId | null = null;

  function colour(stage: StageId): void {
    if (stage === shownStage) return;
    shownStage = stage;
    bar.style.setProperty("--vs-reaver", COLORS[stage]);
    banner.style.setProperty("--vs-reaver", COLORS[stage]);
  }

  return {
    bar,
    banner,
    update(world: World): void {
      colour(world.loadout.stage);
      banner.hidden = world.miniBoss.status !== "warned";
      const e = findReaver(world);
      const next = e ? Math.round(Math.max(0, e.hp / e.maxHp) * 1000) : -1;
      if (next === shownFill) return;
      shownFill = next;
      bar.hidden = next < 0;
      if (next >= 0) fill.style.transform = `scaleX(${next / 1000})`;
    },
  };
}
