/** What takes the place of the parts of the page that choice-screen.ts has no use for. */
/// <reference lib="dom" />
import type { World } from "../src/sim/types.ts";
import { AmplifyTally } from "../src/ui/hud/amplify-tally.ts";
import { createScreen } from "../src/ui/screen.ts";
import { createChoices } from "../src/ui/screens/choice.ts";
import type { UiCallbacks } from "../src/ui/types.ts";
import type { FakeNode } from "./fake-dom.ts";

/** The choice screens of the newest game. */
export const ui = {} as {
  overlay: FakeNode;
  mode: () => string;
  choices: ReturnType<typeof createChoices>;
  tally: AmplifyTally;
};

/** For src/ui/ui.ts: the real choice screens and the note, and nothing else. */
export const uiModule = {
  createUi: (_: unknown, callbacks: UiCallbacks) => {
    const screen = createScreen({} as HTMLElement, () => undefined);
    let world: World | null = null;
    const choices = createChoices(screen, callbacks, () => world, 0);
    Object.assign(ui, { overlay: screen.overlay, mode: screen.mode, choices, tally: new AmplifyTally() });
    const real: Record<string, unknown> = {
      showLevelUp: choices.showLevelUp,
      showChest: choices.showChest,
      hide: () => screen.close(),
      updateHud: (next: World, dt: number) => {
        world = next;
        ui.tally.update(next, dt);
      },
    };
    return new Proxy(real, { get: (target, name: string) => target[name] ?? (() => undefined) });
  },
};

/** For src/ui/hud/announce.ts. */
export const announceModule = {
  ENDLESS_CARD: { name: "", title: "" },
  arrivalCard: () => ({ name: "", title: "" }),
  rageCard: () => ({ name: "", title: "" }),
  createAnnouncer: () => ({ arrive() {}, warn() {}, clear() {}, tick() {} }),
};

/** For src/input.ts: nobody at the controls. */
export const inputModule = { createInput: () => ({ read: () => ({ x: 0, y: 0, dash: false }) }) };
