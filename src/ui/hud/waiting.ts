/** The badge saying level-ups are waiting, and the key or click that opens them. */
import { warningDue } from "../../feel.ts";
import type { World } from "../../sim/types.ts";
import { waitingCount } from "../../sim/upgrades/upgrades.ts";
import { button, el } from "../dom.ts";

export function waitingBadge(onOpen: () => void) {
  const label = el("b");
  const root = button("vs-waiting", () => {
    onOpen();
    // A focused button keeps Space from the ship's ability.
    root.blur();
  });
  root.append(label, el("kbd", "", "E"));
  root.hidden = true;
  let shown = 0;
  let urgent = false;
  return {
    root,
    update(world: World): void {
      const count = world.queue.hold && world.status === "playing" ? waitingCount(world) : 0;
      if (count !== shown) {
        shown = count;
        root.hidden = count === 0;
        label.textContent = count === 1 ? "1 level-up" : `${count} level-ups`;
      }
      // A fight worth being stronger for is about to start.
      const next = count > 0 && (world.miniBoss.status === "warned" || warningDue(world));
      if (next === urgent) return;
      urgent = next;
      root.classList.toggle("vs-urgent", next);
    },
    setFlashing(on: boolean): void {
      root.classList.toggle("vs-steady", !on);
    },
  };
}
