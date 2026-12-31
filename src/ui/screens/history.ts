/** The History screen: the finished runs, newest first. */
import type { HistoryEndless, HistoryEntry, HistoryWeapon } from "../../sim/meta/history.ts";
import { SHIPS } from "../../sim/meta/meta.ts";
import { EVOLUTIONS } from "../../sim/upgrades/evolutions.ts";
import { WEAPON_INFO } from "../../sim/upgrades/weapon-info.ts";
import { buildList, modifierList } from "../build.ts";
import { button, el, formatTime } from "../dom.ts";
import { icon } from "../icons.ts";
import { number } from "../meta.ts";
import { heading, scroller, section, statGrid } from "../pieces.ts";
import { runLabel } from "../threat.ts";

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const weaponName = (w: HistoryWeapon): string => (w.evolved ? EVOLUTIONS[w.evolved] : WEAPON_INFO[w.id]).name;

function weaponIcons(weapons: HistoryWeapon[]): HTMLElement {
  const icons = el("span", "vs-run-weapons", ...weapons.map((w) => icon(w.evolved ?? w.id)));
  icons.setAttribute("role", "img");
  icons.setAttribute("aria-label", weapons.map(weaponName).join(", "));
  return icons;
}

/** The one line a run takes until it is opened. The mark and the word tell the result without colour. */
function summaryCells(run: HistoryEntry): HTMLElement[] {
  const where = `${runLabel(run.stage, run.threat)}${run.daily ? " · Daily" : ""}`;
  return [
    el("b", "vs-run-result", run.won ? "✓ Won" : "✕ Lost"),
    el("span", "", where),
    el("span", "", formatTime(run.time)),
    weaponIcons(run.weapons),
    el("span", "", `${number(run.kills)} kills`),
    el("span", "", `${number(run.score)} pts`),
    el("span", "vs-run-charge", `+${number(run.charge + (run.endless?.charge ?? 0))} Charge`),
    el("span", "vs-muted", date.format(run.at)),
  ];
}

function endlessSection({ seconds, bosses, score, charge }: HistoryEndless): HTMLElement {
  return section(
    "Endless",
    statGrid([
      ["Survived past the boss", formatTime(seconds)],
      ["More bosses", String(bosses)],
      ["Extra score", number(score)],
      ["Extra Charge", `+${number(charge)}`],
    ]),
  );
}

function runDetails(run: HistoryEntry): HTMLElement[] {
  const origin = run.daily ? `Daily run · ${run.daily} (UTC)` : `Seed ${run.seed}`;
  return [
    el("p", "vs-muted", `${SHIPS[run.ship].name} · Level ${run.level} · ${origin}`),
    section("Build", buildList(run)),
    ...(run.modifiers.length ? [section("Modifiers", modifierList(run.modifiers))] : []),
    ...(run.endless ? [endlessSection(run.endless)] : []),
  ];
}

function runRow(run: HistoryEntry, index: number): HTMLElement {
  const item = el("li", run.won ? "vs-run vs-won" : "vs-run vs-lost");
  let details: HTMLElement | null = null;
  // The details are only built for a run that gets opened.
  const row = button(
    "vs-run-row",
    () => {
      if (details) details.hidden = !details.hidden;
      else {
        details = el("div", "vs-run-details", ...runDetails(run));
        item.append(details);
      }
      row.setAttribute("aria-expanded", String(!details.hidden));
    },
    ...summaryCells(run),
  );
  row.dataset.choice = `run-${index}`;
  row.setAttribute("aria-expanded", "false");
  item.append(row);
  return item;
}

export function historyPanel(history: HistoryEntry[], onBack: () => void): HTMLElement {
  const back = button("vs-button vs-primary", onBack, "Back");
  back.dataset.choice = "back";
  return el(
    "div",
    "vs-panel vs-menu vs-history",
    heading("h2", "History"),
    history.length
      ? scroller(el("ol", "vs-runs", ...history.map(runRow)))
      : el("p", "vs-muted", "Finished runs will show up here."),
    back,
  );
}
