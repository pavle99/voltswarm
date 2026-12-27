/** What the end screen says about a death: what killed you and the hits before it. */
import type { Hit } from "../sim/last-hits.ts";
import type { World } from "../sim/types.ts";
import { el } from "./dom.ts";

/** Sources the general rule would word badly: [in the list, after "Destroyed by"]. */
const WORDED: Record<string, readonly [name: string, by: string]> = {
  "boss contact": ["Boss", "the boss"],
  floor: ["Live floor", "the live floor"],
  shot: ["Enemy shot", "an enemy shot"],
  unknown: ["Unknown", "the swarm"],
};

/**
 * The name of a hit's source and how it reads after "Destroyed by". Any source works: it is
 * capitalised, "contact" is dropped (the enemy itself), and a plural takes no article.
 */
export function hitWords(source: string): { name: string; by: string } {
  const worded = WORDED[source];
  if (worded) return { name: worded[0], by: worded[1] };
  const plain = source.replace(/ contact$/, "");
  const name = plain.charAt(0).toUpperCase() + plain.slice(1);
  if (/[^s]s$/.test(plain)) return { name, by: name };
  return { name, by: `${/^[AEIOU]/.test(name) ? "an" : "a"} ${name}` };
}

/** `lethal` is false when the arena overloaded: time ran out with health to spare. */
export function causeOfDeath(hits: readonly Hit[], lethal: boolean): string {
  if (!lethal) return "The arena overloaded";
  return `Destroyed by ${hitWords(hits.at(-1)?.source ?? "unknown").by}`;
}

export function howLongBefore(seconds: number): string {
  return seconds < 1 ? "at the end" : `${Math.round(seconds)} s before`;
}

/** The cause, then the hits newest first. */
export function deathReport({ hits, player, time }: World): HTMLElement {
  const rows = hits
    .toReversed()
    .map((hit) =>
      el(
        "li",
        "",
        el("span", "", hitWords(hit.source).name),
        el("b", "", String(hit.damage)),
        el("span", "vs-hit-when", howLongBefore(time - hit.time)),
      ),
    );
  return el("div", "vs-death", el("p", "", causeOfDeath(hits, player.hp <= 0)), el("ol", "vs-hits", ...rows));
}
