import { uiCallbacks } from "./app/callbacks.ts";
import { bindControls } from "./app/controls.ts";
import { loopFor } from "./app/frame.ts";
import { Game } from "./app/game.ts";
import { Meter } from "./app/meter.ts";
import { createAudio } from "./audio/audio.ts";
import { startLoop } from "./loop.ts";
import { loadSettings } from "./profile.ts";
import { createRenderer } from "./render/renderer/renderer.ts";

/** What a build does in place of the run recorder: nothing. */
const noRecording = {
  callbacks: (make: typeof uiCallbacks) => make,
  attach: (_: Game, loop: ReturnType<typeof loopFor>) => loop,
};

function exposeForTests(game: Game): void {
  Object.assign(window, {
    voltswarm: {
      get world() {
        return game.world;
      },
      /** Any factor, beyond the steps the game offers. */
      setSpeed: (next: number) => game.setSpeed(next),
    },
  });
}

async function main(): Promise<void> {
  const gameEl = document.getElementById("game")!;
  const uiEl = document.getElementById("ui")!;
  const renderer = await createRenderer(gameEl);
  const settings = loadSettings();
  // Dev-server only: writes each run to runs/ (src/recorder/README.md).
  const recording = import.meta.env.DEV ? await (await import("./recorder/attach.ts")).createRecording() : noRecording;
  const callbacks = recording.callbacks(uiCallbacks);
  const game = new Game(renderer, createAudio(settings), settings, uiEl, callbacks);
  const meter = new Meter();
  bindControls(game, meter);

  // Dev-server only: lets a test drive and inspect the run.
  if (import.meta.env.DEV) exposeForTests(game);

  startLoop(...recording.attach(game, loopFor(game, meter)));
}

void main();
