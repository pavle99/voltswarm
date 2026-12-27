/** Dev server only: hooks the recorder into the running game. Nothing here is in a build. */
import type { Game } from "../app/game.ts";
import type { UiCallbacks } from "../ui/types.ts";
import { recordChoices } from "./choices.ts";
import { RunRecorder } from "./recorder.ts";
import { createSink } from "./sink.ts";

/** Also in scripts/recorder/plugin.ts. */
const ENDPOINT = "/__runs";
const FLUSH_MS = 2000;
/** Marks a moment that felt wrong. */
const MARK_KEY = "KeyX";

type Loop = readonly [() => void, (alpha: number, frameDt: number) => void, () => number];

async function commit(): Promise<string> {
  try {
    const info = (await (await fetch(ENDPOINT)).json()) as { commit: string };
    return info.commit;
  } catch {
    return "unknown";
  }
}

export async function createRecording() {
  const sink = createSink(ENDPOINT);
  const recorder = new RunRecorder(sink, await commit());

  return {
    callbacks:
      (make: (game: Game) => UiCallbacks) =>
      (game: Game): UiCallbacks =>
        recordChoices(make(game), game, recorder),

    attach(game: Game, [update, render, speed]: Loop): Loop {
      const look = (): void => recorder.observe(game);
      window.addEventListener("keydown", (e) => {
        if (e.code === MARK_KEY && !e.repeat) recorder.log("mark", { hp: Math.round(game.world.player.hp) });
      });
      // Added after the game's own listeners, so the pause they cause is seen.
      const leaving = (): void => {
        look();
        sink.flush();
      };
      document.addEventListener("visibilitychange", leaving);
      window.addEventListener("pagehide", () => {
        look();
        recorder.unload();
        sink.flush();
      });
      setInterval(() => sink.flush(), FLUSH_MS);
      return [
        () => {
          look();
          update();
          look();
        },
        (alpha, frameDt) => {
          look();
          render(alpha, frameDt);
          // Drawing a frame empties the event queue.
          recorder.cleared();
          look();
        },
        speed,
      ];
    },
  };
}
