import { createAudio } from './audio/audio.ts';
import { createInput } from './input.ts';
import { startLoop } from './loop.ts';
import { loadProfile, saveProfile } from './profile.ts';
import { createRenderer } from './render/renderer.ts';
import { nextSpeed } from './speed.ts';
import { BOSS_SECONDS, DT } from './sim/constants.ts';
import { buy, loadoutFor, refund, settleRun, type Profile, type RunResult } from './sim/meta.ts';
import { spawnTestPickups } from './sim/pickups.ts';
import { spawnStress } from './sim/spawner.ts';
import { step } from './sim/step.ts';
import type { ModifierId, Offer, World } from './sim/types.ts';
import { banishOffer, chooseUpgrade, rerollOffers } from './sim/upgrades.ts';
import { createWorld } from './sim/world.ts';
import { createUi } from './ui/ui.ts';
import type { Settings } from './ui/ui.ts';

/** Lets the death or victory effects play before the summary covers them. */
const SUMMARY_DELAY = 1;
const STRESS_COUNT = 2000;

/** Only picks the seed: everything after that comes from the seeded streams. */
const randomSeed = (): string => Math.random().toString(36).slice(2, 8);

async function main(): Promise<void> {
  const gameEl = document.getElementById('game')!;
  const uiEl = document.getElementById('ui')!;
  const renderer = await createRenderer(gameEl);
  const audio = createAudio();
  const input = createInput();

  const settings: Settings = { shake: true, flash: true, numbers: true, bars: true, muted: audio.muted };
  let profile = loadProfile();
  let result: RunResult | null = null;
  let world: World = createWorld(randomSeed());
  let screen: 'start' | 'run' | 'paused' | 'over' = 'start';
  let shownOffers: Offer[] | null = null;
  let overFor = 0;
  let summaryShown = false;
  let modifiers: readonly ModifierId[] = [];

  /** Player-chosen fast-forward; kept across runs. */
  let speed = 1;
  let debug = false;
  let frames = 0;
  let fpsTime = 0;
  let worstFrame = 0;
  let simMs = 0;

  const startRun = (seed: string): void => {
    world = createWorld(seed.trim() || randomSeed(), modifiers, loadoutFor(profile));
    result = null;
    screen = 'run';
    shownOffers = null;
    overFor = 0;
    summaryShown = false;
    renderer.reset();
    ui.hide();
    audio.unlock();
    audio.setPaused(false);
    audio.startMusic();
  };

  const setPaused = (paused: boolean): void => {
    if (screen !== (paused ? 'run' : 'paused') || world.status !== 'playing') return;
    screen = paused ? 'paused' : 'run';
    audio.setPaused(paused);
    if (paused) ui.showPause(settings, world);
    else ui.hide();
  };

  const updateProfile = (next: Profile): void => {
    profile = next;
    saveProfile(profile);
    ui.setProfile(profile);
  };

  const setSpeed = (next: number): void => {
    speed = next;
    ui.setSpeed(speed);
  };

  const applySettings = (): void => {
    renderer.setOptions(settings);
    if (screen === 'start') ui.showStart(settings, profile);
    else if (screen === 'paused') ui.showPause(settings, world);
  };
  const toggle = (key: 'shake' | 'flash' | 'numbers' | 'bars'): void => {
    settings[key] = !settings[key];
    applySettings();
  };
  const toggleMute = (): void => {
    audio.unlock();
    settings.muted = audio.toggleMute();
    applySettings();
  };

  const ui = createUi(uiEl, {
    onStart: (seed, chosen) => {
      modifiers = [...chosen];
      startRun(seed);
    },
    onMenu: () => {
      screen = 'start';
      world = createWorld(randomSeed());
      shownOffers = null;
      renderer.reset();
      audio.setPaused(false);
      audio.stopMusic();
      ui.showStart(settings, profile);
    },
    onRestart: startRun,
    onResume: () => setPaused(false),
    onChoose: (index) => {
      chooseUpgrade(world, index);
      if (world.status === 'playing') {
        shownOffers = null;
        ui.hide();
      }
    },
    onCycleSpeed: () => setSpeed(nextSpeed(speed)),
    onReroll: () => rerollOffers(world),
    onBanish: (index) => banishOffer(world, index),
    onBuy: (id) => {
      const next = buy(profile, id);
      if (next) updateProfile(next);
    },
    onRefund: () => updateProfile(refund(profile)),
    onEquip: (equip) => updateProfile({ ...profile, ...equip }),
    onToggleShake: () => toggle('shake'),
    onToggleFlash: () => toggle('flash'),
    onToggleMute: toggleMute,
    onToggleNumbers: () => toggle('numbers'),
    onToggleBars: () => toggle('bars'),
  });
  ui.showStart(settings, profile);

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    switch (e.code) {
      case 'Escape':
      case 'KeyP':
        setPaused(screen === 'run');
        break;
      case 'KeyF':
        setSpeed(nextSpeed(speed));
        break;
      case 'KeyM':
        toggleMute();
        break;
      case 'KeyK':
        toggle('shake');
        break;
      case 'KeyN':
        toggle('numbers');
        break;
      case 'KeyH':
        toggle('bars');
        break;
      case 'KeyL':
        toggle('flash');
        break;
      case 'F3':
        e.preventDefault();
        debug = !debug;
        if (!debug) ui.setDebug(null);
        break;
      case 'F4':
        e.preventDefault();
        if (screen === 'run') spawnStress(world, STRESS_COUNT);
        break;
      case 'F6':
        e.preventDefault();
        if (screen === 'run') spawnTestPickups(world);
        break;
    }
  });
  // Don't let a run carry on in a tab nobody is looking at.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) setPaused(true);
  });

  const update = (): void => {
    if (screen !== 'run' || world.status !== 'playing') return;
    const t0 = performance.now();
    step(world, input.read());
    simMs += (performance.now() - t0 - simMs) * 0.05;
  };

  const render = (alpha: number, frameDt: number): void => {
    // A frozen world must not be interpolated, or it jitters between two ticks.
    const moving = screen === 'run' && world.status === 'playing';
    renderer.draw(world, moving ? alpha : 1, screen === 'paused' ? 0 : frameDt);
    audio.handle(world.events);
    world.events.clear();
    if (screen !== 'start') ui.updateHud(world);

    if (screen === 'run') {
      audio.setIntensity(world.bossSpawned ? 1 : world.time / BOSS_SECONDS);
      if (world.status === 'levelup' && shownOffers !== world.offers) {
        shownOffers = world.offers;
        ui.showLevelUp(world.offers, world);
      } else if (world.status === 'won' || world.status === 'lost') {
        screen = 'over';
        audio.stopMusic();
        // Paid and saved at once, so closing the tab on the summary loses nothing.
        result = settleRun(profile, world);
        profile = result.profile;
        saveProfile(profile);
      }
    } else if (screen === 'over' && !summaryShown) {
      overFor += frameDt;
      if (overFor >= SUMMARY_DELAY) {
        summaryShown = true;
        ui.showSummary(world, result!);
      }
    }

    frames++;
    fpsTime += frameDt;
    worstFrame = Math.max(worstFrame, frameDt);
    if (fpsTime >= 0.5) {
      if (debug) {
        ui.setDebug(
          `FPS ${(frames / fpsTime).toFixed(0)}  worst ${(worstFrame * 1000).toFixed(1)} ms\n` +
            `sim ${simMs.toFixed(2)} ms / ${(DT * 1000).toFixed(1)} ms tick\n` +
            `enemies ${world.enemies.count}  gems ${world.gems.count}  shots ${world.shots.count}\n` +
            `seed ${world.seed}${world.godMode ? '  GOD MODE' : ''}`,
        );
      }
      frames = 0;
      fpsTime = 0;
      worstFrame = 0;
    }
  };

  // Dev-server only: lets a test drive and inspect the run.
  if (import.meta.env.DEV) {
    Object.assign(window, {
      voltswarm: {
        get world() {
          return world;
        },
        /** Any factor, beyond the steps the game offers. */
        setSpeed,
      },
    });
  }

  startLoop(update, render, () => (screen === 'run' ? world.rules.timeScale * speed : 1));
}

void main();
