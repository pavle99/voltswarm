import { createAudio } from './audio/audio.ts';
import { SFX } from './audio/sfx-rules.ts';
import { HIT_STOP, HitStop, PhaseWatch, warningDue } from './feel.ts';
import { createInput } from './input.ts';
import { startLoop } from './loop.ts';
import { clearRun, loadProfile, loadRun, loadSettings, saveProfile, saveRun, saveSettings } from './profile.ts';
import { createRenderer } from './render/renderer.ts';
import { BOSS_SECONDS, DT } from './sim/constants.ts';
import { createDailyWorld, dailyKey } from './sim/daily.ts';
import { buy, loadoutFor, refund, sell, settleRun, type Profile, type RunResult } from './sim/meta.ts';
import { spawnTestPickups } from './sim/pickups.ts';
import { spawnStress } from './sim/spawner.ts';
import { step } from './sim/step.ts';
import type { ModifierId, Offer, World } from './sim/types.ts';
import { banishOffer, chooseUpgrade, claimChest, rerollOffers, toggleLock } from './sim/upgrades.ts';
import { createWorld } from './sim/world.ts';
import { nextSpeed } from './speed.ts';
import { bossCard, createAnnouncer } from './ui/announce.ts';
import { createUi } from './ui/ui.ts';

/** Lets the death or victory effects play before the summary covers them. */
const SUMMARY_DELAY = 1;
const STRESS_COUNT = 2000;
/** Seconds between autosaves, for crashes; leaving the page saves too. */
const AUTOSAVE_SECONDS = 5;

/** Only picks the seed: everything after that comes from the seeded streams. */
const randomSeed = (): string => Math.random().toString(36).slice(2, 8);

async function main(): Promise<void> {
  const gameEl = document.getElementById('game')!;
  const uiEl = document.getElementById('ui')!;
  const renderer = await createRenderer(gameEl);
  const settings = loadSettings();
  const audio = createAudio(settings);
  const input = createInput(() => screen === 'run' && world.status === 'playing');

  let profile = loadProfile();
  let result: RunResult | null = null;
  let world: World = createWorld(randomSeed());
  let screen: 'start' | 'run' | 'paused' | 'over' = 'start';
  let shownOffers: Offer[] | null = null;
  let overFor = 0;
  let summaryShown = false;
  let modifiers: readonly ModifierId[] = [];
  let unsaved = 0;
  const hitStop = new HitStop();
  const phases = new PhaseWatch();
  let warned = false;

  /** Player-chosen fast-forward; kept across runs. */
  let speed = settings.speed;
  let debug = false;
  let frames = 0;
  let fpsTime = 0;
  let worstFrame = 0;
  let simMs = 0;
  let drawMs = 0;

  /** Stores the run in progress. A finished one is dealt with when it is paid out. */
  const persist = (): void => {
    if (screen !== 'run' && screen !== 'paused') return;
    if (world.status === 'won' || world.status === 'lost') return;
    unsaved = 0;
    saveRun(world);
  };

  const resetBeats = (): void => {
    hitStop.reset();
    announcer.clear();
    warned = false;
  };

  /** Hit stop, the boss warning, its name card and its half-health beat. Read before events are cleared. */
  const playBeats = (frameDt: number): void => {
    // Impact effects like shake, so the same setting turns the freeze off.
    hitStop.tick(frameDt);
    if (screen !== 'run') return;
    if (settings.shake) hitStop.observe(world.events);
    for (let i = 0; i < world.events.count; i++) {
      if (world.events.items[i].type !== 'bossSpawn') continue;
      announcer.arrive(bossCard(world));
      audio.play(SFX.bossEnter);
    }
    const warning = warningDue(world);
    if (warning !== warned) {
      warned = warning;
      announcer.warn(warning, settings.flash);
      if (warning) audio.play(SFX.bossWarning);
    }
    if (phases.crossed(world) && world.status === 'playing') {
      renderer.enraged(world);
      audio.play(SFX.bossPhase);
      if (settings.shake) hitStop.request(HIT_STOP.enrage, true);
    }
  };

  /** Puts `next` on screen as the run being played. */
  const enterRun = (next: World): void => {
    world = next;
    result = null;
    screen = 'run';
    shownOffers = null;
    overFor = 0;
    summaryShown = false;
    renderer.reset();
    resetBeats();
    ui.hide();
    audio.unlock();
    audio.setPaused(false);
    audio.startMusic();
  };

  const startRun = (seed: string): void => {
    enterRun(createWorld(seed.trim() || randomSeed(), modifiers, loadoutFor(profile)));
    persist();
  };

  const startDaily = (day = dailyKey(new Date())): void => {
    enterRun(createDailyWorld(day));
    persist();
  };

  const continueRun = (): void => {
    const run = loadRun();
    if (!run) {
      ui.setSaved(null);
      ui.setProfile(profile);
      return;
    }
    modifiers = run.modifiers;
    enterRun(run);
    // Paused, so the swarm doesn't pounce before the player is ready. A level-up is already a pause.
    if (run.status === 'playing') setPaused(true);
  };

  /** The start screen, offering whatever run was left unfinished. */
  const showStart = (): void => {
    const run = loadRun();
    ui.setSaved(
      run && {
        time: run.time,
        level: run.player.level,
        daily: run.daily !== null,
        stage: run.loadout.stage,
        threat: run.loadout.threat,
      },
    );
    ui.showStart(settings, profile);
  };

  const setPaused = (paused: boolean): void => {
    if (screen !== (paused ? 'run' : 'paused') || world.status !== 'playing') return;
    screen = paused ? 'paused' : 'run';
    audio.setPaused(paused);
    if (paused) ui.showPause(settings, world);
    else ui.hide();
    persist();
  };

  const updateProfile = (next: Profile): void => {
    profile = next;
    saveProfile(profile);
    ui.setProfile(profile);
  };

  const setSpeed = (next: number): void => {
    speed = next;
    settings.speed = next;
    saveSettings(settings);
    ui.setSpeed(speed);
  };

  const applySettings = (): void => {
    saveSettings(settings);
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
    onDaily: () => startDaily(),
    onContinue: continueRun,
    onMenu: () => {
      persist();
      screen = 'start';
      world = createWorld(randomSeed());
      shownOffers = null;
      renderer.reset();
      resetBeats();
      audio.setPaused(false);
      audio.stopMusic();
      showStart();
    },
    // A daily is replayed as that day's daily, whatever seed is asked for.
    onRestart: (seed) => (world.daily === null ? startRun(seed) : startDaily(world.daily)),
    onResume: () => setPaused(false),
    onChoose: (index) => {
      chooseUpgrade(world, index);
      persist();
      if (world.status === 'playing') {
        shownOffers = null;
        ui.hide();
      }
    },
    onClaim: (pick) => {
      claimChest(world, pick);
      persist();
      if (world.status === 'playing') {
        shownOffers = null;
        ui.hide();
      }
    },
    onCycleSpeed: () => setSpeed(nextSpeed(speed)),
    // Saved at once, so a refresh can't undo a choice.
    onReroll: () => {
      rerollOffers(world);
      persist();
    },
    onBanish: (index) => {
      banishOffer(world, index);
      persist();
    },
    onLock: (index) => {
      toggleLock(world, index);
      persist();
    },
    onBuy: (id) => {
      const next = buy(profile, id);
      if (next) updateProfile(next);
    },
    onSell: (id) => {
      const next = sell(profile, id);
      if (next) updateProfile(next);
    },
    onRefund: () => updateProfile(refund(profile)),
    onEquip: (equip) => updateProfile({ ...profile, ...equip }),
    onToggleShake: () => toggle('shake'),
    onToggleFlash: () => toggle('flash'),
    onToggleMute: toggleMute,
    onToggleNumbers: () => toggle('numbers'),
    onToggleBars: () => toggle('bars'),
    onVolume: (kind, value) => {
      settings[kind] = value;
      audio.setVolume(kind, value);
      saveSettings(settings);
    },
    onToggleStats: (open) => {
      settings.stats = open;
      saveSettings(settings);
    },
  });
  // After createUi, which replaces everything in uiEl.
  const announcer = createAnnouncer(uiEl);
  renderer.setOptions(settings);
  ui.setSpeed(speed);
  showStart();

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
    if (!document.hidden) return;
    setPaused(true);
    persist();
  });
  window.addEventListener('pagehide', persist);

  const update = (): void => {
    // Read even when frozen, so a dash pressed just before a pause doesn't fire after it.
    const controls = input.read();
    if (screen !== 'run' || world.status !== 'playing') return;
    const t0 = performance.now();
    step(world, controls);
    simMs += (performance.now() - t0 - simMs) * 0.05;
  };

  const render = (alpha: number, frameDt: number): void => {
    // A frozen world must not be interpolated, or it jitters between two ticks.
    const moving = screen === 'run' && world.status === 'playing';
    const t0 = performance.now();
    const shownDt = screen === 'paused' ? 0 : frameDt;
    // A hit stop holds the picture: no sim time passed, and effects don't age.
    renderer.draw(world, moving ? alpha : 1, hitStop.active ? 0 : shownDt);
    audio.handle(world.events);
    playBeats(shownDt);
    announcer.tick(shownDt);
    world.events.clear();
    if (screen !== 'start') ui.updateHud(world);
    // CPU time only: the GPU finishes the frame later.
    drawMs += (performance.now() - t0 - drawMs) * 0.05;

    if (screen === 'run') {
      audio.setIntensity(world.bossSpawned ? 1 : world.time / BOSS_SECONDS);
      if (world.status === 'levelup' && shownOffers !== world.offers) {
        shownOffers = world.offers;
        ui.showLevelUp(world.offers, world);
        persist();
      } else if (world.status === 'chest' && shownOffers !== world.reward) {
        shownOffers = world.reward;
        ui.showChest(world.reward);
        persist();
      } else if (world.status === 'won' || world.status === 'lost') {
        screen = 'over';
        clearRun();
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

    if (screen === 'run' && world.status === 'playing') {
      unsaved += frameDt;
      if (unsaved >= AUTOSAVE_SECONDS) persist();
    }

    frames++;
    fpsTime += frameDt;
    worstFrame = Math.max(worstFrame, frameDt);
    if (fpsTime >= 0.5) {
      if (debug) {
        ui.setDebug(
          `FPS ${(frames / fpsTime).toFixed(0)}  worst ${(worstFrame * 1000).toFixed(1)} ms\n` +
            `sim ${simMs.toFixed(2)} ms / ${(DT * 1000).toFixed(1)} ms tick\n` +
            `draw ${drawMs.toFixed(2)} ms cpu  canvas ${renderer.canvasSize()}\n` +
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

  startLoop(update, render, () => {
    if (hitStop.active) return 0;
    return screen === 'run' ? world.rules.timeScale * speed : 1;
  });
}

void main();
