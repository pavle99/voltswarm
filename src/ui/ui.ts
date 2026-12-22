import './ui.css';
import { RUN_SECONDS } from '../sim/constants.ts';
import type { Offer, PassiveId, WeaponId, World } from '../sim/types.ts';

export interface UiCallbacks {
  /** seed may be '' meaning random. */
  onStart(seed: string): void;
  onResume(): void;
  /** '' = new random seed. */
  onRestart(seed: string): void;
  onChoose(index: number): void;
  onToggleShake(): void;
  onToggleFlash(): void;
  onToggleMute(): void;
}

export interface Settings {
  shake: boolean;
  flash: boolean;
  muted: boolean;
}

export interface Ui {
  showStart(settings: Settings): void;
  /** Calling again refreshes toggle labels. */
  showPause(settings: Settings, world: World): void;
  showLevelUp(offers: Offer[]): void;
  /** world.status is 'won' or 'lost'. */
  showSummary(world: World): void;
  /** Hides overlays, keeps the HUD. */
  hide(): void;
  /** Called every frame: only touches the DOM when values change. */
  updateHud(world: World): void;
  setDebug(text: string | null): void;
}

const WEAPON_NAMES: Record<WeaponId, string> = { arc: 'Arc', orbit: 'Orbit', pulse: 'Pulse' };
const PASSIVE_NAMES: Record<PassiveId, string> = {
  thrusters: 'Thrusters',
  plating: 'Plating',
  magnet: 'Magnet',
  capacitor: 'Capacitor',
  overcharge: 'Overcharge',
  splitter: 'Splitter',
};
const WEAPON_IDS = Object.keys(WEAPON_NAMES) as WeaponId[];
const PASSIVE_IDS = Object.keys(PASSIVE_NAMES) as PassiveId[];

/** Level-up ignores input this long, so a held key or stray click can't pick. */
const PICK_DELAY_MS = 300;
/** Summary ignores Enter this long. */
const ENTER_DELAY_MS = 700;

type Mode = 'none' | 'start' | 'pause' | 'levelup' | 'summary';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function button(className: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  // A held Enter/Space must not click over and over, or click a freshly focused button.
  b.addEventListener('keydown', (e) => {
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
  });
  return b;
}

function formatTime(seconds: number): string {
  const s = Math.floor(Math.min(Math.max(seconds, 0), RUN_SECONDS));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function buildList(world: World): HTMLElement {
  const list = el('ul', 'vs-build');
  for (const w of world.weapons) {
    list.append(el('li', 'vs-chip vs-weapon', `${WEAPON_NAMES[w.id]} ${w.level}`));
  }
  for (const id of PASSIVE_IDS) {
    const level = world.passives[id];
    if (level) list.append(el('li', 'vs-chip', `${PASSIVE_NAMES[id]} ${level}`));
  }
  return list;
}

/** Numeric fingerprint of the build, so the HUD can detect changes without allocating. */
function buildKey(world: World): number {
  let key = 0;
  for (const id of WEAPON_IDS) {
    let level = 0;
    for (const w of world.weapons) if (w.id === id) level = w.level;
    key = key * 16 + level;
  }
  for (const id of PASSIVE_IDS) key = key * 16 + (world.passives[id] ?? 0);
  return key;
}

function bar(className: string): { root: HTMLElement; fill: HTMLElement; label: HTMLElement } {
  const fill = el('div', 'vs-fill');
  const label = el('span', 'vs-bar-label');
  return { root: el('div', `vs-bar ${className}`, fill, label), fill, label };
}

function createHud() {
  const xp = bar('vs-xp');
  const hp = bar('vs-hp');
  const boss = bar('vs-boss');
  boss.label.textContent = 'BOSS';
  boss.root.hidden = true;
  const timer = el('div', 'vs-timer');
  const kills = el('div', 'vs-kills');
  const build = el('div', 'vs-hud-build');
  const root = el('div', 'vs-hud', xp.root, hp.root, timer, kills, boss.root, build);
  root.hidden = true;

  // Last values written to the DOM.
  let level = -1;
  let xpFill = -1;
  let hpNow = -1;
  let hpMax = -1;
  let seconds = -1;
  let killCount = -1;
  let bossFill = -1;
  let weapons = -1;

  const scale = (fill: HTMLElement, permille: number) => {
    fill.style.transform = `scaleX(${permille / 1000})`;
  };
  const permille = (value: number, max: number) =>
    max > 0 ? Math.round(Math.min(Math.max(value / max, 0), 1) * 1000) : 0;

  function update(world: World): void {
    const p = world.player;
    if (p.level !== level) {
      level = p.level;
      xp.label.textContent = `LV ${level}`;
    }
    const nextXp = permille(p.xp, p.xpToNext);
    if (nextXp !== xpFill) scale(xp.fill, (xpFill = nextXp));

    const nextHp = Math.max(Math.ceil(p.hp), 0);
    const nextMax = Math.round(p.maxHp);
    if (nextHp !== hpNow || nextMax !== hpMax) {
      hpNow = nextHp;
      hpMax = nextMax;
      hp.label.textContent = `HP ${hpNow} / ${hpMax}`;
      scale(hp.fill, permille(hpNow, hpMax));
      hp.root.classList.toggle('vs-low', hpNow < hpMax * 0.3);
    }

    const nextSeconds = Math.floor(world.time);
    if (nextSeconds !== seconds) {
      seconds = nextSeconds;
      timer.textContent = formatTime(seconds);
    }
    if (world.kills !== killCount) {
      killCount = world.kills;
      kills.textContent = `KILLS ${killCount}`;
    }

    const b = world.boss;
    const nextBoss = b && !b.dead ? permille(b.hp, b.maxHp) : -1;
    if (nextBoss !== bossFill) {
      bossFill = nextBoss;
      boss.root.hidden = bossFill < 0;
      if (bossFill >= 0) scale(boss.fill, bossFill);
    }

    const nextBuild = buildKey(world);
    if (nextBuild !== weapons) {
      weapons = nextBuild;
      build.replaceChildren(buildList(world));
    }
  }

  return { root, update };
}

export function createUi(root: HTMLElement, callbacks: UiCallbacks): Ui {
  const hud = createHud();
  const overlay = el('div', 'vs-overlay');
  overlay.hidden = true;
  const debug = el('pre', 'vs-debug');
  debug.hidden = true;
  root.replaceChildren(hud.root, overlay, debug);

  let mode: Mode = 'none';
  let openedAt = 0;
  let debugText: string | null = null;
  let refreshToggles = (_: Settings): void => {};
  let offerCount = 0;
  let picked = false;

  function open(next: Mode, panel: HTMLElement): void {
    mode = next;
    openedAt = performance.now();
    overlay.className = `vs-overlay vs-${next}`;
    overlay.replaceChildren(panel);
    overlay.hidden = false;
    hud.root.hidden = next === 'start';
  }

  function toggles(settings: Settings): HTMLElement {
    const shake = button('vs-toggle', '', () => callbacks.onToggleShake());
    const flash = button('vs-toggle', '', () => callbacks.onToggleFlash());
    const mute = button('vs-toggle', '', () => callbacks.onToggleMute());
    refreshToggles = (s) => {
      const set = (b: HTMLButtonElement, name: string, on: boolean, key: string) => {
        b.textContent = `${name}: ${on ? 'on' : 'off'} (${key})`;
        b.setAttribute('aria-pressed', String(on));
      };
      set(shake, 'Shake', s.shake, 'K');
      set(flash, 'Flashing', s.flash, 'L');
      set(mute, 'Sound', !s.muted, 'M');
    };
    refreshToggles(settings);
    return el('div', 'vs-row', shake, flash, mute);
  }

  function pick(index: number): void {
    if (mode !== 'levelup' || picked || index >= offerCount) return;
    if (performance.now() - openedAt < PICK_DELAY_MS) return;
    picked = true;
    callbacks.onChoose(index);
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (mode === 'levelup') {
      const match = /^(?:Digit|Numpad)([123])$/.exec(e.code);
      if (match) {
        e.preventDefault();
        pick(Number(match[1]) - 1);
      }
    } else if (mode === 'summary' && e.key === 'Enter') {
      // A focused button handles Enter itself.
      if (e.target instanceof HTMLButtonElement) return;
      if (performance.now() - openedAt < ENTER_DELAY_MS) return;
      e.preventDefault();
      callbacks.onRestart('');
    }
  });

  return {
    showStart(settings) {
      if (mode === 'start') {
        refreshToggles(settings);
        return;
      }
      const seed = el('input', 'vs-seed');
      seed.type = 'text';
      seed.placeholder = 'random';
      seed.maxLength = 32;
      seed.spellcheck = false;
      seed.autocomplete = 'off';
      const begin = () => callbacks.onStart(seed.value.trim());
      seed.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.repeat) begin();
        else if (e.key === 'Escape') seed.blur();
      });
      const start = button('vs-button vs-primary', 'Start', begin);

      const controls = el('dl', 'vs-controls');
      for (const [keys, action] of [
        ['WASD / arrows', 'Move'],
        ['Esc / P', 'Pause'],
        ['1 / 2 / 3', 'Pick upgrade'],
        ['M', 'Mute'],
        ['K', 'Screen shake'],
        ['L', 'Flashing'],
        ['F3', 'Debug panel'],
        ['F4', 'Spawn 2000 enemies'],
      ] as const) {
        controls.append(el('dt', '', keys), el('dd', '', action));
      }

      open(
        'start',
        el(
          'div',
          'vs-panel',
          el('h1', 'vs-title', 'Voltswarm'),
          el(
            'p',
            'vs-goal',
            'Survive, grow, and destroy the boss that arrives at 9:00. At 10:00 the arena overloads.',
          ),
          controls,
          el('label', 'vs-seed-row', 'Seed (optional)', seed),
          start,
          toggles(settings),
        ),
      );
      start.focus();
    },

    showPause(settings, world) {
      if (mode === 'pause') {
        refreshToggles(settings);
        return;
      }
      const resume = button('vs-button vs-primary', 'Resume', () => callbacks.onResume());
      open(
        'pause',
        el(
          'div',
          'vs-panel',
          el('h2', '', 'Paused'),
          buildList(world),
          el('p', 'vs-muted', 'Seed: ', el('code', '', world.seed)),
          el('div', 'vs-row', resume, button('vs-button', 'Restart', () => callbacks.onRestart(''))),
          toggles(settings),
        ),
      );
      resume.focus();
    },

    showLevelUp(offers) {
      offerCount = Math.min(offers.length, 3);
      picked = false;
      const cards = el('div', 'vs-cards');
      offers.slice(0, offerCount).forEach((offer, i) => {
        const card = button('vs-card', '', () => pick(i));
        const tag =
          offer.kind === 'heal'
            ? 'Repair'
            : offer.isNew
              ? `New ${offer.kind}`
              : `Level ${offer.level} of ${offer.maxLevel}`;
        card.append(
          el('span', 'vs-key', String(i + 1)),
          el('span', 'vs-card-name', offer.name),
          el('span', offer.isNew ? 'vs-card-level vs-new' : 'vs-card-level', tag),
          el('span', 'vs-card-text', offer.description),
        );
        cards.append(card);
      });
      open('levelup', el('div', 'vs-levelup-wrap', el('h2', '', 'Level up'), cards));
    },

    showSummary(world) {
      const won = world.status === 'won';
      const stats = el('dl', 'vs-controls vs-stats');
      for (const [name, value] of [
        ['Time survived', formatTime(world.time)],
        ['Kills', String(world.kills)],
        ['Level', String(world.player.level)],
      ] as const) {
        stats.append(el('dt', '', name), el('dd', '', value));
      }

      const seed = world.seed;
      const code = el('code', '', seed);
      const copy = button('vs-toggle', 'Copy', () => {
        const fail = () => {
          // Clipboard refused: select the seed so it can be copied by hand.
          window.getSelection()?.selectAllChildren(code);
          copy.textContent = 'Press Ctrl+C';
        };
        if (!navigator.clipboard) return fail();
        navigator.clipboard.writeText(seed).then(() => {
          copy.textContent = 'Copied';
        }, fail);
      });

      open(
        'summary',
        el(
          'div',
          won ? 'vs-panel vs-won' : 'vs-panel vs-lost',
          el('h2', 'vs-headline', won ? 'Swarm broken' : 'Core offline'),
          el('p', 'vs-muted', won ? 'You won the run.' : 'You lost the run.'),
          stats,
          buildList(world),
          el('p', 'vs-seed-row', 'Seed: ', code, copy),
          el(
            'div',
            'vs-row',
            button('vs-button vs-primary', 'Play again', () => callbacks.onRestart('')),
            button('vs-button', 'Retry same seed', () => callbacks.onRestart(seed)),
          ),
        ),
      );
    },

    hide() {
      mode = 'none';
      overlay.hidden = true;
      overlay.replaceChildren();
      hud.root.hidden = false;
    },

    updateHud: hud.update,

    setDebug(text) {
      if (text === debugText) return;
      debugText = text;
      debug.hidden = text === null;
      debug.textContent = text ?? '';
    },
  };
}
