import './ui.css';
import { DEFAULT_SETTINGS, type Settings, type VolumeKind } from '../settings.ts';
import { dailyKey, dailyModifiers } from '../sim/daily.ts';
import { EVOLUTION_PASSIVE, EVOLUTIONS, PATHS } from '../sim/evolutions.ts';
import { BOSSES, SHIPS, type Profile, type RunResult, type UpgradeId } from '../sim/meta.ts';
import { MODIFIER_IDS, MODIFIERS, runScore, scoreMultiplier } from '../sim/modifiers.ts';
import { PICKUP_INFO } from '../sim/pickup-info.ts';
import { RARITIES } from '../sim/rarity.ts';
import type { EvolutionId, ModifierId, Offer, PassiveId, PickupKind, StageId, WeaponId, World } from '../sim/types.ts';
import { PASSIVE_INFO, WEAPON_INFO } from '../sim/upgrades.ts';
import { buildList, damageList, modifierList, pips, recipeList, upgradeDetails, weaponDetails } from './build.ts';
import { button, el, formatMultiplier, formatTime } from './dom.ts';
import { createHud } from './hud.ts';
import { icon } from './icons.ts';
import { lettering } from './lettering.ts';
import {
  achievementsPanel,
  chargeLabel,
  loadoutPicker,
  payout,
  threatList,
  workshopPanel,
  type Equip,
} from './meta.ts';
import { statList, statRows } from './stats.ts';
import { openedThreat, pickedThreat, runLabel } from './threat.ts';

export interface UiCallbacks {
  /** seed may be '' meaning random. */
  onStart(seed: string, modifiers: ModifierId[]): void;
  onResume(): void;
  /** '' = new random seed. Keeps the current modifiers. */
  onRestart(seed: string): void;
  /** Start today's daily run. */
  onDaily(): void;
  /** Resume the run saved from an earlier visit or from Save & quit. */
  onContinue(): void;
  /** From pause or summary back to the start screen. */
  onMenu(): void;
  onChoose(index: number): void;
  /** Takes what the open chest holds. */
  onClaim(pick: number): void;
  onReroll(): void;
  onBanish(index: number): void;
  onLock(index: number): void;
  onBuy(id: UpgradeId): void;
  onSell(id: UpgradeId): void;
  onRefund(): void;
  onEquip(equip: Equip): void;
  onCycleSpeed(): void;
  onToggleShake(): void;
  onToggleFlash(): void;
  onToggleMute(): void;
  onToggleNumbers(): void;
  onToggleBars(): void;
  onVolume(kind: VolumeKind, value: number): void;
  onToggleStats(open: boolean): void;
}

export interface Charges {
  rerolls: number;
  banishes: number;
  locks: number;
}

/** What the start screen says about the unfinished run. */
export interface SavedRun {
  time: number;
  level: number;
  daily: boolean;
  stage: StageId;
  threat: number;
}

export interface Ui {
  /** The unfinished run the start screen offers to continue. */
  setSaved(run: SavedRun | null): void;
  showStart(settings: Settings, profile: Profile): void;
  /** Redraws the start screen or Workshop after the profile changed. */
  setProfile(profile: Profile): void;
  /** Calling again refreshes toggle labels. */
  showPause(settings: Settings, world: World): void;
  /** charges is read again after a lock, so pass the live object. */
  showLevelUp(offers: Offer[], charges: Charges): void;
  /** The upgrades a chest holds, all of them granted on collecting. */
  showChest(reward: Offer[]): void;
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
  [['Space'], 'Dash, blink or leap'],
  [['Esc', 'P'], 'Pause'],
  [['1', '2', '3'], 'Pick upgrade'],
  [['R', 'B', 'C'], 'Reroll / banish / lock'],
  [['Tab'], 'Stats'],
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

/** Screens opened from the start screen, which close back to it. */
const SUBMENUS = ['setup', 'help', 'workshop', 'achievements'] as const;
type Submenu = (typeof SUBMENUS)[number];
type Mode = 'none' | 'start' | Submenu | 'pause' | 'levelup' | 'chest' | 'summary';

function heading(level: 'h1' | 'h2', text: string, className = ''): HTMLElement {
  const h = el(level, className);
  h.append(lettering(text));
  return h;
}

function section(title: string, ...children: Node[]): HTMLElement {
  return el('section', 'vs-section', el('h3', '', title), ...children);
}

/** Which pause section was last looked at. */
let openTab = 0;

/** Adds tabs to a panel, one section shown at a time. Number keys and left/right switch. */
function tabbed(panel: HTMLElement, tabs: [string, HTMLElement][]): HTMLElement {
  const strip = el('div', 'vs-tabs');
  strip.setAttribute('role', 'tablist');
  const pages = tabs.map(([, content]) => el('div', 'vs-tabpanel', content));
  const select = (index: number) => {
    openTab = (index + tabs.length) % tabs.length;
    buttons.forEach((b, i) => {
      b.setAttribute('aria-selected', String(i === openTab));
      pages[i].hidden = i !== openTab;
    });
  };
  const buttons = tabs.map(([name], i) => {
    const b = button('', () => select(i), name);
    b.setAttribute('role', 'tab');
    b.title = `${name} (${i + 1})`;
    pages[i].setAttribute('role', 'tabpanel');
    return b;
  });
  strip.append(...buttons);
  panel.addEventListener('keydown', (e) => {
    const digit = Number(e.key) - 1;
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (tabs[digit]) select(digit);
    else if (step && buttons.includes(e.target as HTMLButtonElement)) {
      select(openTab + step);
      buttons[openTab].focus();
    }
  });
  panel.append(strip, ...pages);
  select(openTab);
  return panel;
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
  const statsCard = el('aside', 'vs-statcard');
  statsCard.hidden = true;
  root.replaceChildren(hud.root, overlay, statsCard, debug);
  /** Tab toggles it; stays that way from run to run and across visits. */
  let statsOpen = false;
  let shownStats = '';
  let latest: World | null = null;
  let saved: SavedRun | null = null;

  /** Only over the arena and the level-up cards; menus keep Tab for moving focus. */
  function refreshStats(): void {
    const show = statsOpen && latest !== null && (mode === 'none' || mode === 'levelup' || mode === 'chest');
    statsCard.hidden = !show;
    if (!show) return;
    const rows = statRows(latest!);
    const key = String(rows);
    if (key === shownStats) return;
    shownStats = key;
    statsCard.replaceChildren(el('h3', '', 'Stats'), statList(rows), el('p', 'vs-muted', 'Tab to close'));
  }
  const closable = (): boolean => (SUBMENUS as readonly Mode[]).includes(mode);
  // A click on the dimmed area closes a submenu. The press must start there too,
  // so a drag that ends outside the panel doesn't.
  let pressedOutside = false;
  overlay.addEventListener('pointerdown', (e) => (pressedOutside = e.target === overlay));
  overlay.addEventListener('click', (e) => {
    if (closable() && pressedOutside && e.target === overlay) showMenu();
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
  let lastSettings: Settings = DEFAULT_SETTINGS;
  /** What clicking a card does instead of taking it. */
  let tool: 'banish' | 'lock' | null = null;
  let charges: Charges = { rerolls: 0, banishes: 0, locks: 0 };
  let offered: Offer[] = [];

  function open(next: Mode, panel: HTMLElement): void {
    mode = next;
    openedAt = performance.now();
    overlay.className = `vs-overlay vs-mode-${next}`;
    // Stagger index for the entrance animation.
    Array.from(panel.children).forEach((child, i) => (child as HTMLElement).style.setProperty('--n', String(i)));
    overlay.replaceChildren(panel);
    overlay.hidden = false;
    overlay.scrollTop = 0;
    hud.root.hidden = next === 'start' || closable();
    refreshStats();
  }

  function volumeSlider(name: string, kind: VolumeKind) {
    const input = el('input');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '5';
    input.setAttribute('aria-label', `${name} volume`);
    const value = el('b');
    const show = () => {
      value.textContent = `${input.value}%`;
      input.setAttribute('aria-valuetext', value.textContent);
    };
    input.addEventListener('input', () => {
      show();
      callbacks.onVolume(kind, Number(input.value) / 100);
    });
    // Space does nothing to a slider, but would scroll the screen under it.
    input.addEventListener('keydown', (e) => {
      if (e.key === ' ') e.preventDefault();
    });
    return {
      label: el('label', 'vs-volume', el('span', '', name), input, value),
      set(volume: number) {
        input.value = String(Math.round(volume * 100));
        show();
      },
    };
  }

  /** The on/off buttons and the volume sliders. */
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
    const music = volumeSlider('Music', 'music');
    const effects = volumeSlider('Effects', 'sfx');
    refreshToggles = (s) => {
      music.set(s.music);
      effects.set(s.sfx);
      numbers.set(s.numbers);
      bars.set(s.bars);
      shake.set(s.shake);
      flash.set(s.flash);
      sound.set(!s.muted);
    };
    refreshToggles(settings);
    return el(
      'div',
      'vs-section',
      el('div', 'vs-row', numbers.b, bars.b, shake.b, flash.b, sound.b),
      el('div', 'vs-row', music.label, effects.label),
    );
  }

  function continueButton(): HTMLButtonElement {
    const { daily, time, level, stage, threat } = saved!;
    // Only worth the room when it isn't the plain first stage.
    const where = stage === 'grid' && !threat ? '' : ` · ${runLabel(stage, threat)}`;
    const b = button(
      'vs-button vs-primary',
      () => callbacks.onContinue(),
      `Continue${daily ? ' daily' : ''} · ${formatTime(time)} · Lv ${level}${where}`,
    );
    b.dataset.choice = 'continue';
    return b;
  }

  function workshopButton(): HTMLButtonElement {
    const b = button('vs-button vs-workshop-button', showWorkshop, 'Workshop', chargeLabel(profile!.charge));
    b.dataset.choice = 'workshop';
    return b;
  }

  /** Starting a new run replaces the saved one, so that takes a second press. */
  function discardGuard(b: HTMLButtonElement, start: () => void): () => void {
    let confirmed = false;
    return () => {
      if (saved && !confirmed) {
        confirmed = true;
        b.textContent = 'Discard saved run?';
        return;
      }
      start();
    };
  }

  function dailyButton(): HTMLButtonElement {
    const day = dailyKey(new Date());
    const mods = dailyModifiers(day).map((id) => MODIFIERS[id].name);
    const best =
      profile!.daily.day === day ? `best ${profile!.daily.score.toLocaleString('en-US')}` : 'not played today';
    let press = (): void => {};
    const b = button(
      'vs-button vs-daily-button',
      () => press(),
      'Daily run',
      el('small', '', `${mods.join(', ') || 'No modifiers'} · ${best}`),
    );
    press = discardGuard(b, () => callbacks.onDaily());
    b.dataset.choice = 'daily';
    b.title = `${day} (UTC). Same seed and loadout for everyone: The Grid, Threat 0, Spark, Arc, The Core, no Workshop ranks.`;
    return b;
  }

  function achievementsButton(): HTMLButtonElement {
    return menuButton('Achievements', 'achievements', showAchievements);
  }

  function showAchievements(): void {
    open('achievements', achievementsPanel(profile!, showMenu));
    focusChoice('back');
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
      onSell: (id) => callbacks.onSell(id),
      onRefund: () => callbacks.onRefund(),
      onBack: showMenu,
    });
  }

  function showWorkshop(): void {
    open('workshop', workshop());
    focusChoice('back');
  }

  function focusChoice(...choices: string[]): void {
    for (const choice of choices) {
      const target = overlay.querySelector<HTMLElement>(`[data-choice="${choice}"]`);
      if (target) return target.focus({ preventScroll: true });
    }
  }

  function showMenu(): void {
    open('start', startPanel(lastSettings));
    // Continue, when there is one.
    focusChoice('continue', 'start');
  }

  function showSetup(): void {
    open('setup', setupPanel());
    focusChoice('start');
  }

  function showHelp(): void {
    open('help', helpPanel());
    focusChoice('back');
  }

  const selectedModifiers = (): ModifierId[] => MODIFIER_IDS.filter((id) => chosen.has(id));

  /** Starts a run with what Run setup holds. */
  function startButton(label: string, className: string): { b: HTMLButtonElement; begin: () => void } {
    let begin = (): void => {};
    const b = button(className, () => begin(), label);
    begin = discardGuard(b, () => callbacks.onStart(seedText.trim(), selectedModifiers()));
    b.dataset.choice = 'start';
    return { b, begin };
  }

  /** The score multiplier of the current picks. */
  function totalOutput(): { output: HTMLOutputElement; refresh: () => void } {
    const output = el('output', 'vs-total');
    const threat = pickedThreat(profile!);
    const refresh = (): void => {
      output.textContent = formatMultiplier(scoreMultiplier(selectedModifiers(), threat));
      output.classList.toggle('vs-boosted', chosen.size > 0 || threat > 0);
    };
    refresh();
    return { output, refresh };
  }

  function menuButton(label: string, choice: string, onClick: () => void): HTMLButtonElement {
    const b = button('vs-button', onClick, label);
    b.dataset.choice = choice;
    return b;
  }

  function backButton(): HTMLButtonElement {
    const b = button('vs-button', showMenu, 'Back');
    b.dataset.choice = 'back';
    return b;
  }

  /** One line saying what New run will start. */
  function setupSummary(): HTMLElement {
    const { stage, ship, weapon, boss } = profile!;
    const picks = [
      runLabel(stage, pickedThreat(profile!)),
      SHIPS[ship].name,
      WEAPON_INFO[weapon].name,
      // The other stages bring their own boss.
      ...(stage === 'grid' ? [BOSSES[boss].name] : []),
      ...selectedModifiers().map((id) => MODIFIERS[id].name),
      ...(seedText.trim() ? [`Seed ${seedText.trim()}`] : []),
    ];
    return el(
      'p',
      'vs-picks',
      el('span', '', picks.join(' · ')),
      el('span', 'vs-total-wrap', el('span', '', 'Score'), totalOutput().output),
    );
  }

  function startPanel(settings: Settings): HTMLElement {
    const primary = saved ? 'vs-button vs-start' : 'vs-button vs-primary vs-start';
    const start = startButton(saved ? 'New run' : 'Start', primary);
    return el(
      'div',
      'vs-start-screen',
      el(
        'header',
        'vs-hero',
        heading('h1', 'Voltswarm', 'vs-logo'),
        el('p', 'vs-goal', 'Survive, grow, and destroy the boss that arrives at 9:00. At 10:00 the arena overloads.'),
      ),
      el('div', 'vs-row vs-launch', ...(saved ? [continueButton()] : []), start.b),
      setupSummary(),
      el(
        'div',
        'vs-row',
        menuButton('Run setup', 'setup', showSetup),
        dailyButton(),
        workshopButton(),
        achievementsButton(),
        menuButton('How to play', 'help', showHelp),
      ),
      toggles(settings),
    );
  }

  function setupPanel(): HTMLElement {
    const start = startButton('Start', saved ? 'vs-button vs-start' : 'vs-button vs-primary vs-start');
    const total = totalOutput();
    const seed = el('input', 'vs-seed');
    seed.type = 'text';
    seed.placeholder = 'random';
    seed.maxLength = 32;
    seed.spellcheck = false;
    seed.autocomplete = 'off';
    seed.value = seedText;
    seed.dataset.choice = 'seed';
    seed.addEventListener('input', () => (seedText = seed.value));
    seed.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter' && !e.repeat) start.begin();
      else if (e.key === 'Escape') seed.blur();
    });

    const cards = el('div', 'vs-mods');
    for (const id of MODIFIER_IDS) {
      const info = MODIFIERS[id];
      const card = button(
        'vs-mod',
        () => {
          if (!chosen.delete(id)) chosen.add(id);
          card.setAttribute('aria-pressed', String(chosen.has(id)));
          total.refresh();
        },
        icon(id),
        el('span', 'vs-mod-name', info.name),
        el('span', 'vs-mod-bonus', `+${info.bonus.toFixed(2)}`),
        el('span', 'vs-mod-text', info.description),
      );
      card.dataset.choice = `mod-${id}`;
      card.setAttribute('aria-pressed', String(chosen.has(id)));
      cards.append(card);
    }

    return el(
      'div',
      'vs-panel vs-menu vs-setup',
      heading('h2', 'Run setup'),
      el(
        'div',
        'vs-columns',
        loadoutPicker(profile!, (equip) => callbacks.onEquip(equip)),
        section('Modifiers: harder run, higher score', cards),
      ),
      el(
        'div',
        'vs-row vs-launch',
        backButton(),
        el('label', 'vs-seed-row', el('span', '', 'Seed'), seed),
        start.b,
        el('div', 'vs-total-wrap', el('span', '', 'Score'), total.output),
      ),
    );
  }

  function helpPanel(): HTMLElement {
    return el(
      'div',
      'vs-panel vs-menu vs-help',
      heading('h2', 'How to play'),
      el(
        'p',
        'vs-muted',
        'Move and let your weapons fire. Take gems to level up and pick upgrades. A level 5 weapon with its matching passive can evolve.',
      ),
      el('div', 'vs-columns vs-info', section('Controls', controlsList()), section('Pickups', pickupLegend())),
      backButton(),
    );
  }

  const HINTS = {
    take: 'Click a card, press its number, or use ← → and Space',
    banish: 'Pick the upgrade to remove from this run',
    lock: 'Pick a card to keep for later, or a locked one to release it',
  };

  /** `index` says which evolution path was taken, when the chest offers two. */
  function claim(index = 0): void {
    if (mode !== 'chest' || picked) return;
    if (performance.now() - openedAt < PICK_DELAY_MS) return;
    picked = true;
    callbacks.onClaim(index);
  }

  function pick(index: number): void {
    // Any card collects the whole chest, unless there is an evolution path to choose.
    if (mode === 'chest') {
      if (offered[0]?.kind !== 'evolution') return claim();
      if (offered[index]?.kind === 'evolution') claim(index);
      return;
    }
    if (mode !== 'levelup' || picked || index >= offerCount) return;
    if (performance.now() - openedAt < PICK_DELAY_MS) return;
    if (tool === 'lock') {
      if (offered[index]?.kind === 'evolution') return;
      callbacks.onLock(index);
      setTool(null);
      return;
    }
    // An evolution can't be banished.
    if (tool === 'banish' && offered[index]?.kind === 'evolution') return;
    picked = true;
    if (tool === 'banish') callbacks.onBanish(index);
    else callbacks.onChoose(index);
  }

  function reroll(): void {
    if (
      mode !== 'levelup' ||
      picked ||
      charges.rerolls <= 0 ||
      offered.every((o) => o.locked || o.kind === 'evolution')
    )
      return;
    if (performance.now() - openedAt < PICK_DELAY_MS) return;
    picked = true;
    callbacks.onReroll();
  }

  function setTool(next: typeof tool): void {
    if (mode !== 'levelup') return;
    if (next === 'banish' && charges.banishes <= 0) return;
    if (next === 'lock' && charges.locks <= 0 && !offered.some((o) => o.locked)) return;
    tool = next;
    const wrap = overlay.querySelector('.vs-levelup-wrap');
    wrap?.classList.toggle('vs-banishing', tool === 'banish');
    wrap?.classList.toggle('vs-locking', tool === 'lock');
    const hint = overlay.querySelector('.vs-hint');
    if (hint) hint.textContent = HINTS[tool ?? 'take'];
    refreshTools();
    overlay.querySelectorAll('.vs-card').forEach((card, i) => card.classList.toggle('vs-locked', !!offered[i]?.locked));
  }

  function refreshTools(): void {
    const locked = offered.some((o) => o.locked);
    const set = (name: string, count: number, usable: boolean) => {
      const b = overlay.querySelector<HTMLButtonElement>(`.vs-tool-${name}`);
      if (!b) return;
      b.disabled = !usable;
      b.setAttribute('aria-pressed', String(tool === name));
      b.querySelector('b')!.textContent = String(count);
    };
    set('reroll', charges.rerolls, charges.rerolls > 0 && !offered.every((o) => o.locked || o.kind === 'evolution'));
    set('banish', charges.banishes, charges.banishes > 0);
    set('lock', charges.locks, charges.locks > 0 || locked);
  }

  /** Name plus one to six diamonds, so rarity doesn't rest on colour alone. */
  function rarityBadge(rarity: Offer['rarity']): HTMLElement {
    const gems = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'].indexOf(rarity) + 1;
    return el('span', 'vs-rarity', `${'◆'.repeat(gems)} ${RARITIES[rarity].name}`);
  }

  function tools(): HTMLElement {
    const make = (name: string, label: string, key: string, onClick: () => void) =>
      button(`vs-toggle vs-tool-${name}`, onClick, el('span', '', label), el('b'), el('kbd', '', key));
    return el(
      'div',
      'vs-row',
      make('reroll', 'Reroll', 'R', reroll),
      make('banish', 'Banish', 'B', () => setTool(tool === 'banish' ? null : 'banish')),
      make('lock', 'Lock', 'C', () => setTool(tool === 'lock' ? null : 'lock')),
    );
  }

  /** The cards on screen, so that only the ones that change are redrawn. */
  function swapCards(offers: Offer[]): boolean {
    const cards = overlay.querySelectorAll('.vs-card');
    if (mode !== 'levelup' || tool !== 'banish' || cards.length !== offers.length) return false;
    offers.forEach((offer, i) => {
      if (offer !== offered[i]) cards[i].replaceWith(offerCard(offer, i));
    });
    return true;
  }

  /** The evolution a weapon or passive card leads to, lit once the other half is owned. */
  function recipeLine(offer: Offer): HTMLElement | null {
    const world = latest;
    if (!world || (offer.kind !== 'weapon' && offer.kind !== 'passive')) return null;
    const weapon = (Object.keys(PATHS) as WeaponId[]).find((id) =>
      offer.kind === 'weapon' ? id === offer.id : EVOLUTION_PASSIVE[id] === (offer.id as PassiveId),
    );
    if (!weapon || (weapon === 'lance' && !world.loadout.lance)) return null;
    const passive = EVOLUTION_PASSIVE[weapon];
    const names = PATHS[weapon].map((id) => EVOLUTIONS[id].name).join(' or ');
    const owned = world.weapons.find((w) => w.id === weapon);
    const max = WEAPON_INFO[weapon].maxLevel;
    if (owned?.evolved) return null;
    const [partner, ready] =
      offer.kind === 'weapon'
        ? [PASSIVE_INFO[passive].name, (world.passives[passive] ?? 0) > 0]
        : [`${WEAPON_INFO[weapon].name} Lv ${max}`, (owned?.level ?? 0) >= max];
    return el('span', ready ? 'vs-recipe vs-ready' : 'vs-recipe', `★ With ${partner}, choose ${names}`);
  }

  function offerCard(offer: Offer, index: number): HTMLButtonElement {
    const heal = offer.kind === 'heal';
    const evolution = offer.kind === 'evolution' ? EVOLUTIONS[offer.id as EvolutionId] : null;
    const recipe = recipeLine(offer);
    const card = button(
      `vs-card vs-card-${offer.kind}${heal || evolution ? '' : ` vs-rarity-${offer.rarity}`}${offer.locked ? ' vs-locked' : ''}`,
      () => pick(index),
      el('span', 'vs-card-kind', heal ? 'Repair' : offer.kind),
      el('kbd', 'vs-key', String(index + 1)),
      el('span', 'vs-lock-mark', icon('lock'), 'Locked'),
      icon(evolution ? evolution.id : offer.id, 'vs-card-icon'),
      ...(heal ? [] : [evolution ? el('span', 'vs-rarity', '★ Evolved form') : rarityBadge(offer.rarity)]),
      el('span', 'vs-card-name', offer.name),
      el(
        'span',
        offer.isNew ? 'vs-card-level vs-new' : 'vs-card-level',
        evolution
          ? `${WEAPON_INFO[evolution.weapon].name} + ${PASSIVE_INFO[EVOLUTION_PASSIVE[evolution.weapon]].name}`
          : heal
            ? 'Instant'
            : offer.kind === 'mythic'
              ? 'One of a kind'
              : offer.isNew
                ? `New ${offer.kind}`
                : `Level ${offer.level} of ${offer.maxLevel}`,
      ),
      ...(heal || evolution || offer.kind === 'mythic' ? [] : [pips(offer.level, offer.maxLevel, true)]),
      el('span', 'vs-card-text', offer.description),
      ...(recipe ? [recipe] : []),
    );
    card.style.setProperty('--n', String(index));
    // Mouse and keyboard share one selection.
    card.addEventListener('mouseenter', () => selectCard(card));
    return card;
  }

  /** Makes one card the selected one. */
  function selectCard(card: HTMLElement | undefined): void {
    card?.focus({ preventScroll: true });
  }

  /** Arrows move between the cards, Space and Enter take the selected one. */
  function cardKeys(e: KeyboardEvent): boolean {
    const cards = Array.from(overlay.querySelectorAll<HTMLButtonElement>('.vs-card'));
    const at = cards.indexOf(e.target as HTMLButtonElement);
    const step = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0;
    if (step) {
      e.preventDefault();
      selectCard(cards.at(at < 0 ? 0 : (at + step) % cards.length));
      return true;
    }
    const confirm = e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter';
    // Other buttons (Reroll, Collect) handle these keys themselves.
    if (!confirm || (at < 0 && e.target instanceof HTMLButtonElement)) return false;
    e.preventDefault();
    // A held key is one press, and a dash tapped as the cards appear must not pick one.
    if (e.repeat || performance.now() - openedAt < ENTER_DELAY_MS) return true;
    if (at < 0) selectCard(cards[0]);
    else pick(at);
    return true;
  }

  window.addEventListener('keydown', (e) => {
    if ((mode === 'levelup' || mode === 'chest') && !e.ctrlKey && !e.metaKey && !e.altKey && cardKeys(e)) return;
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Tab' && !e.shiftKey && (mode === 'none' || mode === 'levelup' || mode === 'chest')) {
      e.preventDefault();
      statsOpen = !statsOpen;
      callbacks.onToggleStats(statsOpen);
      refreshStats();
      return;
    }
    if (mode === 'levelup') {
      const match = /^(?:Digit|Numpad)([1234])$/.exec(e.code);
      if (match) {
        e.preventDefault();
        pick(Number(match[1]) - 1);
      } else if (e.code === 'KeyR') reroll();
      else if (e.code === 'KeyB') setTool(tool === 'banish' ? null : 'banish');
      else if (e.code === 'KeyC') setTool(tool === 'lock' ? null : 'lock');
      else if (e.code === 'Escape' && tool) setTool(null);
    } else if (mode === 'chest') {
      // Enter goes to the focused Collect button.
      const digit = /^(?:Digit|Numpad)([123])$/.exec(e.code);
      if (digit) pick(Number(digit[1]) - 1);
    } else if (closable() && e.code === 'Escape') {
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
    setSaved(run) {
      saved = run;
    },

    showStart(settings, current) {
      profile = current;
      lastSettings = settings;
      statsOpen = settings.stats;
      if (mode === 'start') {
        refreshToggles(settings);
        return;
      }
      if (closable()) return;
      showMenu();
    },

    setProfile(current) {
      profile = current;
      if (mode === 'start') redraw(startPanel(lastSettings));
      else if (mode === 'setup') redraw(setupPanel());
      else if (mode === 'workshop') redraw(workshop());
    },

    showPause(settings, world) {
      if (mode === 'pause') {
        refreshToggles(settings);
        return;
      }
      const resume = button('vs-button vs-primary', () => callbacks.onResume(), 'Resume');
      const { stage, threat } = world.loadout;
      open(
        'pause',
        tabbed(
          el(
            'div',
            'vs-panel vs-pause',
            heading('h2', 'Paused'),
            el('p', 'vs-muted', runLabel(stage, threat)),
            el(
              'div',
              'vs-row',
              resume,
              button('vs-button', () => callbacks.onRestart(''), 'Restart'),
              button('vs-button', () => callbacks.onMenu(), 'Save & quit'),
            ),
          ),
          [
            ['Weapons', weaponDetails(world)],
            ['Upgrades', upgradeDetails(world)],
            ['Evolutions', recipeList(world)],
            [
              'Stats',
              el(
                'div',
                'vs-section',
                statList(statRows(world)),
                section('Damage dealt', damageList(world)),
                // What this run was started with.
                ...(threat ? [section(`Threat ${threat}`, threatList(threat))] : []),
                ...(world.modifiers.length ? [section('Modifiers', modifierList(world.modifiers, 'text'))] : []),
                el('p', 'vs-seed-line', 'Seed ', el('code', '', world.seed)),
              ),
            ],
            ['Settings', toggles(settings)],
          ],
        ),
      );
      resume.focus({ preventScroll: true });
    },

    showLevelUp(offers, left) {
      charges = left;
      // After a banish, the two cards that stayed shouldn't move.
      if (swapCards(offers)) {
        offered = offers;
        picked = false;
        setTool(null);
        return;
      }
      offered = offers;
      tool = null;
      offerCount = offers.length;
      picked = false;
      const cards = el('div', 'vs-cards', ...offers.map(offerCard));
      open(
        'levelup',
        el(
          'div',
          'vs-levelup-wrap',
          heading('h2', 'Level up'),
          cards,
          el('p', 'vs-hint', HINTS.take),
          ...(offers[0]?.kind === 'heal' ? [] : [tools()]),
        ),
      );
      refreshTools();
      selectCard(cards.querySelector<HTMLElement>('.vs-card') ?? undefined);
    },

    showChest(reward) {
      picked = false;
      const cards = el('div', 'vs-cards', ...reward.map(offerCard));
      // No number keys on these: there is nothing to choose between.
      cards.querySelectorAll('.vs-key').forEach((key) => key.remove());
      const collect = button('vs-button vs-primary', claim, reward.length > 1 ? 'Collect all' : 'Collect');
      // The two evolution paths count as one upgrade.
      const size = Math.min(3, reward.length - (reward[0]?.kind === 'evolution' ? 1 : 0));
      const metal = ['bronze', 'silver', 'gold'][Math.max(size, 1) - 1];
      open(
        'chest',
        el(
          'div',
          `vs-levelup-wrap vs-chest-wrap vs-chest-${metal}`,
          heading('h2', `${metal} cache`),
          el('p', 'vs-hint', reward.length > 1 ? `${reward.length} free upgrades` : 'A free upgrade'),
          cards,
          collect,
        ),
      );
      // With an evolution path to choose, the cards are what gets selected.
      selectCard(reward[0]?.kind === 'evolution' ? (cards.firstElementChild as HTMLElement) : collect);
    },

    showSummary(world, result) {
      const { stage, threat } = world.loadout;
      // `profile` is still the one from before this run was paid out.
      const opened = profile ? openedThreat(profile.threats, result.profile.threats, stage) : 0;
      profile = result.profile;
      const won = world.status === 'won';
      const stats = el('dl', 'vs-stats');
      for (const [name, value] of [
        ['Time', formatTime(world.time)],
        ['Kills', world.kills.toLocaleString('en-US')],
        ['Level', String(world.player.level)],
        ['Multiplier', formatMultiplier(scoreMultiplier(world.modifiers, threat))],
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
          el('p', 'vs-muted', `${won ? 'You won' : 'You lost'} the run · ${runLabel(stage, threat)}`),
          score,
          payout(result, world.cheated, opened),
          stats,
          section('Build', buildList(world)),
          section('Damage dealt', damageList(world)),
          ...(world.modifiers.length ? [section('Modifiers', modifierList(world.modifiers))] : []),
          // A daily's seed alone would not reproduce it: it also fixes the loadout.
          world.daily === null
            ? el('div', 'vs-seed-line', 'Seed ', code, copy)
            : el('div', 'vs-seed-line', `Daily run · ${world.daily} (UTC)`),
          el(
            'div',
            'vs-row',
            button(
              'vs-button vs-primary',
              () => callbacks.onRestart(''),
              world.daily === null ? 'Play again' : 'Retry daily',
            ),
            ...(world.daily === null ? [button('vs-button', () => callbacks.onRestart(seed), 'Retry same seed')] : []),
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
      refreshStats();
    },

    updateHud(world) {
      hud.update(world);
      latest = world;
      refreshStats();
    },
    setSpeed: hud.setSpeed,

    setDebug(text) {
      if (text === debugText) return;
      debugText = text;
      debug.hidden = text === null;
      debug.textContent = text ?? '';
    },
  };
}
