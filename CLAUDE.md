# Voltswarm

A neon survivors-like for the browser, in TypeScript with PixiJS and Vite. `README.md` describes the game's rules and lists every script.

## Commands

- `pnpm dev`: the game on port 5173. The port is fixed, so a second dev server fails to start.
- `pnpm test`: all tests. One file: `pnpm test tests/dash.test.ts`.
- `pnpm check`: typecheck, lint, format, fallow (dead code, duplication, complexity) and tests.
- `pnpm sim --help`: plays whole runs without graphics, for checking balance.

## Where things go

- `src/sim`: the game's rules. It imports nothing from the other folders and uses no browser APIs, `Math.random` or clock, so a seed always gives the same run. Use `rng.ts` for randomness.
- `src/render`: draws the world with PixiJS. No other folder in `src` uses Pixi.
- `src/ui`: the HUD and the screens, in plain DOM and CSS.
- `src/app`: connects the sim, renderer, UI, audio and input.

## Recorded runs

Every run played on `pnpm dev` is saved to `runs/*.jsonl` (ignored by git). `src/recorder/README.md` explains the format.

## Releases

- Release each piece of work right after its merge into `master`, before the next merge, even if the push waits: notes, version, `pnpm release`. See "Releases" in `README.md`.
- Don't collect several pieces in another branch first, and don't tag them all at the end.
- Every push to `master` goes live.
- Write the notes on `master` at release time, not in feature branches, where they would conflict.

## Before calling a change done

- `pnpm check` passes.
- For anything visible, look at it in the running game.
- If the game's rules, controls or screens changed, update `README.md`.
