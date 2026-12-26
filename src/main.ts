import { uiCallbacks } from "./app/callbacks.ts";
import { bindControls } from "./app/controls.ts";
import { loopFor } from "./app/frame.ts";
import { Game } from "./app/game.ts";
import { Meter } from "./app/meter.ts";
import { createAudio } from "./audio/audio.ts";
import { startLoop } from "./loop.ts";
import { loadSettings } from "./profile.ts";
import { createRenderer } from "./render/renderer/renderer.ts";

async function main(): Promise<void> {
  const gameEl = document.getElementById("game")!;
  const uiEl = document.getElementById("ui")!;
  const renderer = await createRenderer(gameEl);
  const settings = loadSettings();
  const game = new Game(renderer, createAudio(settings), settings, uiEl, uiCallbacks);
  const meter = new Meter();
  bindControls(game, meter);

  // Dev-server only: lets a test drive and inspect the run.
  if (import.meta.env.DEV) {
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

  startLoop(...loopFor(game, meter));
}

void main();
