/** What each version brought, for players. The top entry is the version of the game. */

export interface Release {
  /** 0.MINOR.PATCH: minor for new content, patch for fixes, balance and polish. */
  readonly version: string;
  /** The day it was released, YYYY-MM-DD. */
  readonly date: string;
  readonly title: string;
  readonly added?: readonly string[];
  readonly changed?: readonly string[];
  readonly fixed?: readonly string[];
}

const SAVES_LOST = "Runs saved in an earlier version can't be continued.";

/** Newest first. */
export const RELEASES: readonly [Release, ...Release[]] = [
  {
    version: "0.18.1",
    date: "2027-01-01",
    title: "Slower when it matters",
    added: [
      "The game drops to 1× by itself when a hit leaves you below half health, as it does when a boss arrives. Speed up again and it leaves you alone until your health has been back above three quarters.",
    ],
  },
  {
    version: "0.18.0",
    date: "2026-12-31",
    title: "Endless growth",
    added: [
      "Weapons and passives go past level 5 in endless. Once your build is full, every level offers three cards: steps for what you own, and stats. They replace the automatic Amplifies and the choice of three there.",
      "Every level gained in endless also adds 2% max HP, whatever card you take.",
      "“Pick level-ups for me in endless”, a new setting that takes those cards for you so the game doesn't stop. Weapon mods and Mythics are still yours to choose. It's off to begin with.",
    ],
    changed: ["Levels in endless cost the same every time instead of more and more, so they keep coming."],
  },
  {
    version: "0.17.0",
    date: "2026-12-31",
    title: "What an upgrade really gives",
    added: [
      "Amplify cards show the weapon's damage before and after, with the real gain: “Lance damage 530 → 562 (+6%)”.",
      "Point at a weapon icon while choosing a card or paused to see its damage, its mods and where its bonus damage came from: cards, caches or automatic Amplifies.",
    ],
    changed: [
      "The pause screen also shows the damage of evolved weapons.",
      "While a choice or the pause screen is open, your weapon icons stand in one column at the bottom left.",
    ],
  },
  {
    version: "0.16.1",
    date: "2026-12-31",
    title: "Stronger Collector",
    changed: [
      "Collector, the Workshop upgrade for pickup radius, now adds 30% a rank instead of 10% and has five ranks instead of three. At its best that's 2.5 times the radius. The ranks you own stay yours.",
    ],
  },
  {
    version: "0.16.0",
    date: "2026-12-31",
    title: "Luck drops more",
    added: [
      "Bigger XP gems. With Luck, a gem can be worth 2, 3 or 5 times its XP: a ringed diamond, a six-point star, or a turning eight-point star in a ring.",
    ],
    changed: ["Luck also brings more pickups from the enemies you destroy, on top of better rarities."],
  },
  {
    version: "0.15.0",
    date: "2026-12-31",
    title: "Overcrit",
    added: [
      "Overcrit: crit chance no longer stops at 75%. From 100% every hit crits, and anything above that is the chance to crit twice, then three times. Double crits show in orange, triple crits in red.",
      "Reticle, a new card in the choice of three: +10% crit chance, as many times as you like.",
    ],
    changed: [
      "The choice of three that came every third level in endless now also comes before the boss, once everything you have is maxed. It mixes weapons and stats, with at least one of each.",
      "Targeting adds 12% crit chance a level instead of 8%. Crit chance past 75% no longer turns into critical damage.",
    ],
  },
  {
    version: "0.14.0",
    date: "2026-12-31",
    title: "Ten threat levels",
    added: [
      "Five new Threat levels, 6 to 10. Each one adds something new, in force from the first second. If you've won at Threat 5, Threat 6 is open wherever 5 was.",
      "Three new goals: win at Threat 7, win at Threat 10, and win with all six modifiers on.",
    ],
    changed: [
      "The new levels pay more score and Charge, up to ×6 at Threat 10.",
      "Modifiers now multiply each other's bonus instead of adding up. All six together pay about ×6 instead of ×2.55.",
      "A lost run pays ×3 at most. The end screen says when that limited it.",
    ],
  },
  {
    version: "0.13.0",
    date: "2026-12-31",
    title: "Look back at your runs",
    added: [
      "History, on the start screen: your last 50 finished runs, with the result, time, weapons, kills, score and Charge. Open a run to see its full build. It starts empty and fills up as you play.",
    ],
  },
  {
    version: "0.12.1",
    date: "2026-12-31",
    title: "A Leech worth taking",
    changed: [
      "Leech repairs 1 HP every 10th kill instead of every 110th, up to 0.5% of your max HP a second. All your Leech mods share that limit.",
    ],
  },
  {
    version: "0.12.0",
    date: "2026-12-28",
    title: "Fortune favours you",
    added: [
      "Fortune, a new passive that raises your Luck.",
      "Luck is now a stat you can see on the Tab card and the pause screen.",
    ],
    changed: [
      "Crit chance past 75% now turns into critical damage, so Targeting and Optics are never wasted.",
      "The Workshop shows Luck as a single number. Its first ranks are stronger than before.",
    ],
  },
  {
    version: "0.11.0",
    date: "2026-12-28",
    title: "Level up when you want",
    added: [
      "A setting to open level-ups yourself: they wait until you press E or click the badge, so you can save up several and choose them in a row. It's off to begin with.",
      "Every type of elite has an attack, and makes it before it can be destroyed. White brackets show that it's protected. In endless elites aren't protected, but do less damage.",
      "A win at a Threat level also opens your other stages up to one level below it. Wins you already have count.",
    ],
    changed: [
      "A cache with only Amplify or Repair inside no longer stops the game. What it gave shows under your ship.",
      "When several Amplifies come at once, the note under your ship says how many.",
    ],
  },
  {
    version: "0.10.3",
    date: "2026-12-28",
    title: "A breather after the boss",
    changed: [
      "In endless, no closing ring or elite comes in the first 15 seconds after a boss falls.",
      "Amplify cards in caches mostly go to the weapons that do the most damage.",
    ],
  },
  {
    version: "0.10.2",
    date: "2026-12-28",
    title: "Mastery refunds",
    added: [
      "Mastery ranks can be refunded at full price, one at a time or all at once. You keep your progress towards them.",
      "Hover any mastery rank to see what it does.",
    ],
  },
  {
    version: "0.10.1",
    date: "2026-12-28",
    title: "Safer reactors",
    changed: [
      "Reactors burn longer before they blow, so every ship has time to get clear.",
      "Reactors sleep until 1:30, when there is more to blow up.",
    ],
  },
  {
    version: "0.10.0",
    date: "2026-12-28",
    title: "What's new",
    added: [
      "The game has version numbers, shown at the bottom of the start screen.",
      "This list of what each version brought. It opens at the first one you haven't seen.",
    ],
  },
  {
    version: "0.9.0",
    date: "2026-12-27",
    title: "Mastery",
    added: [
      "Weapon mastery in the Workshop: every weapon gets a signature mod and a third evolution.",
      "Every elite has a type with a trait of its own.",
      "Cover that stops enemy shots, and reactors you can blow up.",
      "The Rift and the Foundry have their own Drifters, Darts and Bulwarks.",
      "The end screen says what destroyed you, with the last three hits.",
    ],
    changed: [
      "Thrusters build momentum, Magnet sends out a shockwave and Breaker cracks enemies.",
      "Small gems far from the ship are dimmer, and the clock and kill count are easier to read over the swarm.",
    ],
  },
  {
    version: "0.8.1",
    date: "2026-12-27",
    title: "Smoother fights",
    changed: [
      "The game drops to 1× when the Reaver or a boss arrives.",
      "Lance is a starting weapon like the others.",
      "In endless, every third automatic Amplify is a choice of three.",
      "Automatic Amplifies show under the ship.",
    ],
    fixed: [
      "The level-up screen no longer goes dead after a banish.",
      "Fastest boss times that are no longer possible are cleared.",
    ],
  },
  {
    version: "0.8.0",
    date: "2026-12-27",
    title: "The Reaver",
    added: [
      "The Reaver, a mini-boss halfway through a run. Beating it brings a weapon mod.",
      "Weapon mods, which change how a weapon works.",
      "A trait for each ship.",
      "13 new goals. The ones you had already reached are paid at once.",
    ],
    changed: [
      "Amplify is given by itself when there is nothing to choose.",
      "The Rift is now the easier of the two later stages.",
      SAVES_LOST,
    ],
  },
  {
    version: "0.7.0",
    date: "2026-12-27",
    title: "The Foundry and endless",
    added: [
      "The Foundry, a third stage whose floor plates charge and discharge, with its own boss, the Turbine.",
      "Endless: keep going after a win, against growing enemies and returning bosses.",
      "Three weapons: Mines, Drones and Harpoon.",
      "Seven new Mythics, and a choice of three at set levels.",
      "Runs can start with Wake, Mines, Drones or Harpoon.",
    ],
    changed: ["Most of the danger now comes in the second half of a run.", "A clearer Run setup screen.", SAVES_LOST],
  },
  {
    version: "0.6.0",
    date: "2026-12-26",
    title: "Slots and Amplify",
    added: [
      "Wake, a weapon that leaves a trail behind the ship, with sparks that jump to nearby enemies.",
      "Weapon and passive slots, so a build has to choose.",
      "Amplify cards.",
    ],
    changed: [SAVES_LOST],
  },
  {
    version: "0.5.0",
    date: "2026-12-25",
    title: "Two paths",
    added: [
      "Two evolutions to choose from for each weapon.",
      "Map events: shrines, hold zones and a split path.",
      "Bosses have shields, and armour that breaks off with each one.",
      "Each ship has its own hull and trail, and enemies are animated and break into pieces.",
    ],
    changed: [
      "Health and dash sit under the ship, and the pause screen has tabs.",
      "Upgrades can be picked with the keyboard, and HUD items explain themselves on hover.",
      "Workshop ranks can be refunded one at a time.",
      SAVES_LOST,
    ],
  },
  {
    version: "0.4.0",
    date: "2026-12-22",
    title: "The Rift",
    added: ["The Rift, a second stage with three new enemies and its own boss, the Sunderer.", "Threat levels."],
    changed: [SAVES_LOST],
  },
  {
    version: "0.3.0",
    date: "2026-12-22",
    title: "Elites and evolutions",
    added: [
      "An ability on Space for each ship: dash, blink or leap.",
      "Elites, and the chests they drop.",
      "Weapon evolutions.",
      "Daily runs and achievements.",
      "New enemies and timed swarms.",
    ],
  },
  {
    version: "0.2.0",
    date: "2026-12-22",
    title: "The Workshop",
    added: [
      "The Workshop, records and unlocks.",
      "More ships, the Lance weapon and a second boss, the Matriarch.",
      "Pickups, run modifiers and game speed.",
      "Upgrade rarities, critical hits and Mythic upgrades.",
      "Saved runs with Continue, and settings that are kept between visits.",
      "Damage numbers, health bars and volume sliders.",
    ],
  },
  {
    version: "0.1.0",
    date: "2026-12-22",
    title: "First playable",
    added: ["Three weapons (Arc, Orbit and Pulse), level-ups, seeded runs and a boss."],
  },
];

/** The version of the game. */
export const VERSION = RELEASES[0].version;

/** The kinds of change in a release that has any, each under its name. */
export function changes({ added, changed, fixed }: Release): [name: string, lines: readonly string[]][] {
  const kinds: [string, readonly string[] | undefined][] = [
    ["New", added],
    ["Changed", changed],
    ["Fixed", fixed],
  ];
  return kinds.flatMap(([name, lines]) => (lines ? [[name, lines] as [string, readonly string[]]] : []));
}

/**
 * How many releases, from the top, are new to a player who last saw the notes of `seen`. Null is someone who
 * played before versions were tracked: only the latest counts, as there is no telling what else they missed.
 */
export function unreadReleases(seen: string | null): number {
  if (seen === null) return 1;
  // A version that isn't listed was seen before a rollback.
  return Math.max(
    0,
    RELEASES.findIndex(({ version }) => version === seen),
  );
}
