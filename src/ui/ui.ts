import './ui.css';
import { MODIFIER_IDS, MODIFIERS, runScore, scoreMultiplier } from '../sim/modifiers.ts';
import type { Profile, RunResult, UpgradeId } from '../sim/meta.ts';
import { PICKUP_INFO } from '../sim/pickup-info.ts';
import { RARITIES } from '../sim/rarity.ts';
import type { ModifierId, Offer, PickupKind, World } from '../sim/types.ts';
import { buildList, modifierList, pips } from './build.ts';
import { button, el, formatMultiplier, formatTime } from './dom.ts';
import { createHud } from './hud.ts';
import { icon } from './icons.ts';
import { lettering } from './lettering.ts';
import { chargeLabel, loadoutPicker, payout, workshopPanel, type Equip } from './meta.ts';

export interface UiCallbacks {
  /** seed may be '' meaning random. */
  onStart(seed: string, modifiers: ModifierId[]): void;
  onResume(): void;
  /** '' = new random seed. Keeps the current modifiers. */
  onRestart(seed: string): void;
  /** From pause or summary back to the start screen. */
  onMenu(): void;
  onChoose(index: number): void;
  onReroll(): void;
  onBanish(index: number): void;
  onBuy(id: UpgradeId): void;
  onRefund(): void;
  onEquip(equip: Equip): void;
  onCycleSpeed(): void;
  onToggleShake(): void;
  onToggleFlash(): void;
  onToggleMute(): void;
  onToggleNumbers(): void;
  onToggleBars(): void;
}

export interface Settings {
  shake: boolean;
  flash: boolean;
  numbers: boolean;
  bars: boolean;
  muted: boolean;
}

export interface Ui {
  showStart(settings: Settings, profile: Profile): void;
  /** Redraws the start screen or Workshop after the profile changed. */
  setProfile(profile: Profile): void;
  /** Calling again refreshes toggle labels. */
  showPause(settings: Settings, world: World): void;
  showLevelUp(offers: Offer[], charges: { rerolls: number; banishes: number }): void;
  /** world.status is 'won' or 'lost'. */
  showSummary(world: World, result: RunResult): void;
  /** Hides overlays, keeps the HUD. */
  hide(): void;
  /** Called every frame: only touches the DOM when values change. */
  updateHud(world: World): void;
  setSpeed(speed: number): void;
  setDebug(text: string | null): void;
}

/** Level-up ignores input this long, so a held key or stray click can't pick. */
const PICK_DELAY_MS = 300;
/** Summary ignores Enter this long. */
const ENTER_DELAY_MS = 700;

const CONTROLS = [
  [['WASD', 'Arrows'], 'Move'],
  [['Esc', 'P'], 'Pause'],
  [['1', '2', '3'], 'Pick upgrade'],
  [['R', 'B'], 'Reroll / banish'],
  [['F'], 'Game speed'],
  [['M'], 'Mute'],
  [['K'], 'Screen shake'],
  [['N'], 'Damage numbers'],
  [['H'], 'Health bars'],
  [['L'], 'Flashing'],
  [['F3'], 'Debug panel'],
  [['F4'], 'Spawn 2000 enemies'],
  [['F6'], 'Drop test pickups'],
] as const;

type Mode = 'none' | 'start' | 'workshop' | 'pause' | 'levelup' | 'summary';

function heading(level: 'h1' | 'h2', text: string, className = ''): HTMLElement {
  const h = el(level, className);
  h.append(lettering(text));
  return h;
}

function section(title: string, ...children: Node[]): HTMLElement {
  return el('section', 'vs-section', el('h3', '', title), ...children);
}

function controlsList(): HTMLElement {
  const list = el('dl', 'vs-controls');
  for (const [keys, action] of CONTROLS) {
    list.append(el('dt', '', ...keys.map((k) => el('kbd', '', k))), el('dd', '', action));
  }
  return list;
}

function pickupLegend(): HTMLElement {
  const list = el('ul', 'vs-legend');
  for (const [kind, info] of Object.entries(PICKUP_INFO) as [PickupKind, { name: string; description: string }][]) {
    list.append(
      el('li', `vs-pickup-${kind}`, icon(kind), el('span', '', el('b', '', info.name), ` ${info.description}`)),
    );
  }
  return list;
}

export function createUi(root: HTMLElement, callbacks: UiCallbacks): Ui {
  const hud = createHud(() => callbacks.onCycleSpeed());
  const overlay = el('div', 'vs-overlay');
  overlay.hidden = true;
  const debug = el('pre', 'vs-debug');
  debug.hidden = true;
  root.replaceChildren(hud.root, overlay, debug);
  // A click on the dimmed area closes the Workshop. The press must start there too,
  // so a drag that ends outside the panel doesn't.
  let pressedOutside = false;
  overlay.addEventListener('pointerdown', (e) => (pressedOutside = e.target === overlay));
  overlay.addEventListener('click', (e) => {
    if (mode === 'workshop' && pressedOutside && e.target === overlay) showMenu();
  });

  let mode: Mode = 'none';
  let openedAt = 0;
  let debugText: string | null = null;
  let refreshToggles = (_: Settings): void => {};
  let offerCount = 0;
  let picked = false;
  // Start screen choices, remembered while the page is open.
  const chosen = new Set<ModifierId>();
  let seedText = '';
  let profile: Profile | null = null;
  let lastSettings: Settings = { shake: true, flash: true, numbers: true, bars: true, muted: false };
  let banishing = false;
  let charges = { rerolls: 0, banishes: 0 };

  function open(next: Mode, panel: HTMLElement): void {
    mode = next;
    openedAt = performance.now();
    overlay.className = `vs-overlay vs-mode-${next}`;
    // Stagger index for the entrance animation.
    Array.from(panel.children).forEach((child, i) => (child as HTMLElement).style.setProperty('--n', String(i)));
    overlay.replaceChildren(panel);
    overlay.hidden = false;
    overlay.scrollTop = 0;
    hud.root.hidden = next === 'start' || next === 'workshop';
  }

  function toggles(settings: Settings): HTMLElement {
    const make = (name: string, key: string, onClick: () => void) => {
      const state = el('b');
      const b = button('vs-toggle', onClick, el('span', '', name), state, el('kbd', '', key));
      return {
        b,
        set(on: boolean) {
          state.textContent = on ? 'on' : 'off';
          b.setAttribute('aria-pressed', String(on));
        },
      };
    };
    const shake = make('Shake', 'K', () => callbacks.onToggleShake());
    const flash = make('Flashing', 'L', () => callbacks.onToggleFlash());
    const sound = make('Sound', 'M', () => callbacks.onToggleMute());
    const numbers = make('Damage numbers', 'N', () => callbacks.onToggleNumbers());
    const bars = make('Health bars', 'H', () => callbacks.onToggleBars());
    refreshToggles = (s) => {
      numbers.set(s.numbers);
      bars.set(s.bars);
      shake.set(s.shake);
      flash.set(s.flash);
      sound.set(!s.muted);
    };
    refreshToggles(settings);
    return el('div', 'vs-row', numbers.b, bars.b, shake.b, flash.b, sound.b);
  }

  function workshopButton(): HTMLButtonElement {
    const b = button('vs-button vs-workshop-button', showWorkshop, 'Workshop', chargeLabel(profile!.charge));
    b.dataset.choice = 'workshop';
    return b;
  }

  /** Re-renders in place, keeping scroll position and keyboard focus. */
  function redraw(panel: HTMLElement): void {
    const top = overlay.scrollTop;
    const focused = (document.activeElement as HTMLElement | null)?.dataset.choice;
    overlay.classList.add('vs-still');
    overlay.replaceChildren(panel);
    overlay.scrollTop = top;
    if (focused) panel.querySelector<HTMLElement>(`[data-choice="${focused}"]`)?.focus({ preventScroll: true });
  }

  function workshop(): HTMLElement {
    return workshopPanel(profile!, {
      onBuy: (id) => callbacks.onBuy(id),
      onRefund: () => callbacks.onRefund(),
      onBack: showMenu,
    });
  }

  function showWorkshop(): void {
    open('workshop', workshop());
    overlay.querySelector<HTMLElement>('[data-choice="back"]')?.focus({ preventScroll: true });
  }

  function showMenu(): void {
    const { panel, start } = startPanel(lastSettings);
    open('start', panel);
    start.focus({ preventScroll: true });
  }

  function startPanel(settings: Settings): { panel: HTMLElement; start: HTMLButtonElement } {
    const seed = el('input', 'vs-seed');
    seed.type = 'text';
    seed.placeholder = 'random';
    seed.maxLength = 32;
    seed.spellcheck = false;
    seed.autocomplete = 'off';
    seed.value = seedText;
    seed.addEventListener('input', () => (seedText = seed.value));
    const selected = () => MODIFIER_IDS.filter((id) => chosen.has(id));
    const begin = () => callbacks.onStart(seed.value.trim(), selected());
    seed.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.repeat) begin();
      else if (e.key === 'Escape') seed.blur();
    });
    const start = button('vs-button vs-primary vs-start', begin, 'Start');

    const total = el('output', 'vs-total');
    const refreshTotal = () => {
      total.textContent = formatMultiplier(scoreMultiplier(selected()));
      total.classList.toggle('vs-boosted', chosen.size > 0);
    };
    refreshTotal();

    const cards = el('div', 'vs-mods');
    for (const id of MODIFIER_IDS) {
      const info = MODIFIERS[id];
      const card = button(
        'vs-mod',
        () => {
          if (!chosen.delete(id)) chosen.add(id);
          card.setAttribute('aria-pressed', String(chosen.has(id)));
          refreshTotal();
        },
        icon(id),
        el('span', 'vs-mod-name', info.name),
        el('span', 'vs-mod-bonus', `+${info.bonus.toFixed(2)}`),
        el('span', 'vs-mod-text', info.description),
      );
      card.setAttribute('aria-pressed', String(chosen.has(id)));
      cards.append(card);
    }

    const panel = el(
      'div',
      'vs-start-screen',
      el(
        'header',
        'vs-hero',
        heading('h1', 'Voltswarm', 'vs-logo'),
        el('p', 'vs-goal', 'Survive, grow, and destroy the boss that arrives at 9:00. At 10:00 the arena overloads.'),
      ),
      el(
        'div',
        'vs-launch',
        el('label', 'vs-seed-row', el('span', '', 'Seed'), seed),
        start,
        el('div', 'vs-total-wrap', el('span', '', 'Score'), total),
      ),
      el('div', 'vs-row', workshopButton()),
      loadoutPicker(profile!, (equip) => callbacks.onEquip(equip)),
      section('Modifiers: harder run, higher score', cards),
      el('div', 'vs-info', section('Controls', controlsList()), section('Pickups', pickupLegend())),
      toggles(settings),
    );
    return { panel, start };
  }

  function pick(index: number): void {
    if (mode !== 'levelup' || picked || index >= offerCount) return;
    if (performance.now() - openedAt < PICK_DELAY_MS) return;
    picked = true;
    if (banishing) callbacks.onBanish(index);
    else callbacks.onChoose(index);
  }

  function reroll(): void {
    if (mode !== 'levelup' || picked || charges.rerolls <= 0) return;
    if (performance.now() - openedAt < PICK_DELAY_MS) return;
    picked = true;
    callbacks.onReroll();
  }

  function toggleBanish(): void {
    if (mode !== 'levelup' || charges.banishes <= 0) return;
    banishing = !banishing;
    overlay.querySelector('.vs-levelup-wrap')?.classList.toggle('vs-banishing', banishing);
    overlay.querySelector('.vs-banish')?.setAttribute('aria-pressed', String(banishing));
    const hint = overlay.querySelector('.vs-hint');
    if (hint) hint.textContent = banishing ? 'Pick the upgrade to remove from this run' : 'Click a card or press its number';
  }

  /** Name plus one to four diamonds, so rarity doesn't rest on colour alone. */
  function rarityBadge(rarity: Offer['rarity']): HTMLElement {
    const gems = ['common', 'rare', 'epic', 'legendary'].indexOf(rarity) + 1;
    return el('span', 'vs-rarity', `${'◆'.repeat(gems)} ${RARITIES[rarity].name}`);
  }

  /** Only shows what the Workshop has bought. */
  function tools(): HTMLElement {
    const row = el('div', 'vs-row');
    if (charges.rerolls > 0) row.append(button('vs-toggle', reroll, `Reroll · ${charges.rerolls}`, el('kbd', '', 'R')));
    if (charges.banishes > 0) row.append(button('vs-toggle vs-banish', toggleBanish, `Banish · ${charges.banishes}`, el('kbd', '', 'B')));
    return row;
  }

  function offerCard(offer: Offer, index: number): HTMLButtonElement {
    const heal = offer.kind === 'heal';
    const card = button(
      `vs-card vs-card-${offer.kind}${heal ? '' : ` vs-rarity-${offer.rarity}`}`,
      () => pick(index),
      el('span', 'vs-card-kind', heal ? 'Repair' : offer.kind),
      el('kbd', 'vs-key', String(index + 1)),
      icon(offer.id, 'vs-card-icon'),
      ...(heal ? [] : [rarityBadge(offer.rarity)]),
      el('span', 'vs-card-name', offer.name),
      el(
        'span',
        offer.isNew ? 'vs-card-level vs-new' : 'vs-card-level',
        heal ? 'Instant' : offer.isNew ? `New ${offer.kind}` : `Level ${offer.level} of ${offer.maxLevel}`,
      ),
      ...(heal ? [] : [pips(offer.level, offer.maxLevel, true)]),
      el('span', 'vs-card-text', offer.description),
    );
    card.style.setProperty('--n', String(index));
    return card;
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (mode === 'levelup') {
      const match = /^(?:Digit|Numpad)([123])$/.exec(e.code);
      if (match) {
        e.preventDefault();
        pick(Number(match[1]) - 1);
      } else if (e.code === 'KeyR') reroll();
      else if (e.code === 'KeyB') toggleBanish();
      else if (e.code === 'Escape' && banishing) toggleBanish();
    } else if (mode === 'workshop' && e.code === 'Escape') {
      showMenu();
    } else if (mode === 'summary' && e.key === 'Enter') {
      // A focused button handles Enter itself.
      if (e.target instanceof HTMLButtonElement) return;
      if (performance.now() - openedAt < ENTER_DELAY_MS) return;
      e.preventDefault();
      callbacks.onRestart('');
    }
  });

  return {
    showStart(settings, current) {
      profile = current;
      lastSettings = settings;
      if (mode === 'start') {
        refreshToggles(settings);
        return;
      }
      if (mode === 'workshop') return;
      showMenu();
    },

    setProfile(current) {
      profile = current;
      if (mode === 'start') redraw(startPanel(lastSettings).panel);
      else if (mode === 'workshop') redraw(workshop());
    },

    showPause(settings, world) {
      if (mode === 'pause') {
        refreshToggles(settings);
        return;
      }
      const resume = button('vs-button vs-primary', () => callbacks.onResume(), 'Resume');
      open(
        'pause',
        el(
          'div',
          'vs-panel',
          heading('h2', 'Paused'),
          el(
            'div',
            'vs-row',
            resume,
            button('vs-button', () => callbacks.onRestart(''), 'Restart'),
            button('vs-button', () => callbacks.onMenu(), 'Main menu'),
          ),
          section(
            'Build',
            buildList(world),
            el(
              'p',
              'vs-muted',
              `Critical hits: ${Math.round(world.stats.critChance * 100)}% chance, ${formatMultiplier(world.stats.critMul)} damage`,
            ),
          ),
          ...(world.modifiers.length ? [section('Modifiers', modifierList(world.modifiers))] : []),
          el('p', 'vs-seed-line', 'Seed ', el('code', '', world.seed)),
          toggles(settings),
        ),
      );
      resume.focus({ preventScroll: true });
    },

    showLevelUp(offers, left) {
      charges = left;
      banishing = false;
      offerCount = Math.min(offers.length, 3);
      picked = false;
      const cards = el('div', 'vs-cards', ...offers.slice(0, offerCount).map(offerCard));
      open(
        'levelup',
        el(
          'div',
          'vs-levelup-wrap',
          heading('h2', 'Level up'),
          cards,
          el('p', 'vs-hint', 'Click a card or press its number'),
          ...(offers[0]?.kind === 'heal' ? [] : [tools()]),
        ),
      );
    },

    showSummary(world, result) {
      profile = result.profile;
      const won = world.status === 'won';
      const stats = el('dl', 'vs-stats');
      for (const [name, value] of [
        ['Time', formatTime(world.time)],
        ['Kills', world.kills.toLocaleString('en-US')],
        ['Level', String(world.player.level)],
        ['Multiplier', formatMultiplier(scoreMultiplier(world.modifiers))],
      ] as const) {
        stats.append(el('div', '', el('dt', '', name), el('dd', '', value)));
      }

      const seed = world.seed;
      const code = el('code', '', seed);
      const copyLabel = el('span', '', 'Copy');
      const copy = button(
        'vs-toggle',
        () => {
          const fail = () => {
            // Clipboard refused: select the seed so it can be copied by hand.
            window.getSelection()?.selectAllChildren(code);
            copyLabel.textContent = 'Press Ctrl+C';
          };
          if (!navigator.clipboard) return fail();
          navigator.clipboard.writeText(seed).then(() => {
            copyLabel.textContent = 'Copied';
          }, fail);
        },
        icon('copy'),
        copyLabel,
      );

      const score = el('div', 'vs-score', el('span', '', 'Score'));
      score.append(lettering(runScore(world).toLocaleString('en-US')));

      open(
        'summary',
        el(
          'div',
          won ? 'vs-panel vs-summary vs-won' : 'vs-panel vs-summary vs-lost',
          heading('h2', won ? 'Swarm broken' : 'Core offline'),
          el('p', 'vs-muted', won ? 'You won the run.' : 'You lost the run.'),
          score,
          payout(result, world.cheated),
          stats,
          section('Build', buildList(world)),
          ...(world.modifiers.length ? [section('Modifiers', modifierList(world.modifiers))] : []),
          el('div', 'vs-seed-line', 'Seed ', code, copy),
          el(
            'div',
            'vs-row',
            button('vs-button vs-primary', () => callbacks.onRestart(''), 'Play again'),
            button('vs-button', () => callbacks.onRestart(seed), 'Retry same seed'),
            button('vs-button', () => callbacks.onMenu(), 'Main menu'),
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
    setSpeed: hud.setSpeed,

    setDebug(text) {
      if (text === debugText) return;
      debugText = text;
      debug.hidden = text === null;
      debug.textContent = text ?? '';
    },
  };
}
