/** Damage in total and per second, for the whole ship and its biggest sources, in a corner of the HUD. */
import type { DamageSource, World } from "../../sim/types.ts";
import { damageRows, damageTotal, sourceIcon, sourceKind, sourceName } from "../damage-sources.ts";
import type { DamageWindow } from "../damage-window.ts";
import { el, formatShort } from "../dom.ts";
import { icon } from "../icons.ts";

/** Sources with a line of their own. The rest share one more. */
const LINES = 6;
/** Real seconds between two refreshes of the numbers. */
const REFRESH = 0.25;
/** The order changes only every so many refreshes, so the lines can be read. */
const REORDER = 4;

/** Text that only touches the DOM when it changes. */
function counter(className: string) {
  const node = el("span", className);
  let shown = "";
  return {
    node,
    set(text: string): void {
      if (text === shown) return;
      shown = text;
      node.textContent = text;
    },
  };
}

function line() {
  const mark = el("span", "vs-dps-icon");
  const name = counter("vs-dps-name");
  const rate = counter("vs-dps-rate");
  const total = counter("vs-dps-total");
  const fill = el("i");
  const root = el("li", "", mark, name.node, total.node, rate.node, el("span", "vs-dps-bar", fill));
  root.hidden = true;
  let drawn = "";
  let filled = -1;
  return {
    root,
    /** Whose line it is. */
    label(world: World, id: DamageSource | null): void {
      const art = id && sourceIcon(world, id);
      name.set(id ? sourceName(world, id) : "Other");
      if (drawn === (art ?? "other")) return;
      drawn = art ?? "other";
      mark.replaceChildren(...(art ? [icon(art)] : []));
      root.className = `vs-dps-${id ? sourceKind(world, id) : "other"}`;
    },
    /** `share` is measured against the biggest source. */
    count(dps: number, dealt: number, share: number): void {
      rate.set(formatShort(dps));
      total.set(formatShort(dealt));
      const next = Math.round(share * 100);
      if (next === filled) return;
      filled = next;
      fill.style.transform = `scaleX(${next / 100})`;
    },
  };
}

export function damagePanel(rates: DamageWindow) {
  const total = counter("vs-dps-sum");
  const rate = counter("vs-dps-all");
  const lines = Array.from({ length: LINES + 1 }, line);
  const root = el(
    "aside",
    "vs-dps",
    el("div", "vs-dps-head", total.node, rate.node, el("small", "", "total"), el("small", "", "DPS")),
    el("ul", "", ...lines.map((l) => l.root)),
  );
  root.setAttribute("aria-label", "Damage");

  let on = true;
  let world: World | null = null;
  let shown: DamageSource[] = [];
  let rest = false;
  let wait = 0;
  let refreshes = 0;

  function reorder(run: World): void {
    const rows = damageRows(run);
    // One left over gets that last line to itself.
    rest = rows.length > LINES + 1;
    shown = (rest ? rows.slice(0, LINES) : rows).map(([id]) => id);
    const used = shown.length + (rest ? 1 : 0);
    lines.forEach((l, i) => {
      l.root.hidden = i >= used;
      if (i < used) l.label(run, shown[i] ?? null);
    });
  }

  function count(run: World): void {
    let dps = rates.dps();
    let dealt = damageTotal(run.damageBy);
    rate.set(formatShort(dps));
    total.set(formatShort(dealt));
    const most = Math.max(1, ...shown.map((id) => run.damageBy[id]!));
    shown.forEach((id, i) => {
      const [own, sum] = [rates.dps(id), run.damageBy[id]!];
      lines[i].count(own, sum, Math.min(1, sum / most));
      dps -= own;
      dealt -= sum;
    });
    if (rest) lines[LINES].count(dps, dealt, Math.min(1, dealt / most));
  }

  function draw(run: World): void {
    if (refreshes++ % REORDER === 0) reorder(run);
    count(run);
  }

  /** At once, order and all. */
  function redraw(): void {
    wait = 0;
    refreshes = 0;
    if (on && world) draw(world);
  }

  return {
    root,
    setOn(next: boolean): void {
      if (next === on) return;
      on = next;
      root.hidden = !on;
      redraw();
    },
    /** `dt` is in real seconds: at 5× the numbers don't change five times as often. */
    update(run: World, dt: number): void {
      if (run !== world) {
        world = run;
        redraw();
        return;
      }
      wait += dt;
      if (!on || wait < REFRESH) return;
      wait = 0;
      draw(run);
    },
  };
}
