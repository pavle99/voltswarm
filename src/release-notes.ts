/** What each version brought, for players. The top entry is the version of the game. */

import { OLDER_RELEASES } from "./release-notes-older.ts";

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

/** Newest first. */
export const RELEASES: readonly [Release, ...Release[]] = [
  {
    version: "0.28.4",
    date: "2027-01-02",
    title: "Wake burns while you stand still",
    changed: [
      "Wake works while you stand still: after half a second the fire runs out from your ship and circles it, burning whatever presses against you. All its evolutions do the same.",
    ],
  },
  {
    version: "0.28.3",
    date: "2027-01-02",
    title: "Every boss drops its own chest",
    added: [
      "A setting to hide the build icons in the bottom left corner, also on G.",
      "A setting to turn off the drop to 1× at low health. The drop when the Reaver or a boss arrives stays.",
    ],
    changed: ["The Foundry pays ×1.35 instead of ×1.15."],
    fixed: [
      "With two bosses in endless, each one drops its chest where it falls, right away. Both used to land where the last one died.",
    ],
  },
  {
    version: "0.28.2",
    date: "2027-01-02",
    title: "More weapons worth taking",
    changed: [
      "Thunderhead, Nova, Maelstrom, Wolfpack and Dragnet are stronger, and Dragnet's hooks sweep a wider area.",
      "Daybreak hits about a quarter less hard.",
      "Thrusters add damage even when you stand still, and more while you move.",
      "Magnet's shockwave charges by itself, reaches further and hits about twice as hard.",
    ],
  },
  {
    version: "0.28.1",
    date: "2027-01-02",
    title: "Harder choices pay more",
    changed: [
      "Swarm's extra enemies share their XP, so it no longer makes endless last longer. It now pays ×1.2 or ×1.4.",
      "Famine pays ×1.5 instead of ×1.4.",
      "The Rift pays ×1.2 and The Foundry ×1.15 on top of everything else, in score and Charge. Run setup shows it.",
    ],
  },
  {
    version: "0.28.0",
    date: "2027-01-01",
    title: "Better caches at high Threat",
    added: [
      "From Threat 6, a Rare upgrade in a cache can be Epic instead: a 20% chance at Threat 6, and always at Threat 10. Run setup shows the chance.",
    ],
    changed: [
      "Swarm pays ×1.1 or ×1.2, and its extra kills no longer add to the score by themselves. If you've already started endless with it, that run is paid the old way.",
    ],
  },
  {
    version: "0.27.0",
    date: "2027-01-01",
    title: "Mirage",
    added: [
      "Mirage, a fourth ship. Space dashes and leaves a decoy: common enemies go for it instead of you, until it explodes. A win at Threat 6 or higher opens the ship, and one you already have counts.",
      "Its trait, Afterimage: a hit that costs health throws off a decoy by itself, at most every 12 seconds.",
    ],
  },
  {
    version: "0.26.0",
    date: "2027-01-01",
    title: "Harder in new ways",
    added: [
      "Ranks: Hardened and Frenzy go up to III and Swarm to II. Higher ranks are harder and pay more.",
      "Scarred: every hit that costs health also takes 2% of your max HP for the rest of the run, down to half.",
      "Shielded: enemies ignore the first hit they take. Bosses don't.",
      "Short Draft: two cards instead of three to choose from.",
      "Early Boss: the boss comes at 7:00 instead of 9:00, and enemies grow faster.",
      "Blackout: you only see enemies close to your ship.",
    ],
    changed: ["Full Load asks for any six modifiers, not all of them."],
  },
  {
    version: "0.25.1",
    date: "2027-01-01",
    title: "Your choice counts",
    changed: [
      "Banish and Lock also work on the level-up cards in endless.",
      "A shrine's Mythic always goes into the fourth slot. A later shrine replaces only that one, never a Mythic you chose at a level.",
      "The damage panel shows total damage first, weapon icons are larger, and several levels at once read “Lv 6 → 8”.",
    ],
    fixed: [
      "Banishing a card you locked on the same screen gives the lock back.",
      "A cache with an evolution inside lets you choose its form before you collect the rest.",
    ],
  },
  {
    version: "0.25.0",
    date: "2027-01-01",
    title: "See your damage",
    added: [
      "A damage panel under the game speed: damage per second and in total, for your ship and its six biggest sources. T or the settings switch it off.",
      "A weapon's hover card shows the same numbers for that weapon, and the pause and end screens show the run's total and average.",
    ],
  },
  {
    version: "0.24.0",
    date: "2027-01-01",
    title: "Threat follows you into endless",
    added: [
      "At Threat 10 two bosses come at once in endless too, every time, and leave two rich caches.",
      "Two new cards in the choice of three: Warhead (+15% crit damage) and Charm (+10 Luck).",
    ],
    changed: [
      "Elites in endless last long enough to attack.",
      "Regenerator repairs twice as much: 0.2% of your max HP a second per level.",
    ],
  },
  {
    version: "0.23.0",
    date: "2027-01-01",
    title: "Steady repair",
    added: [
      "Nanites, a new Workshop upgrade: each rank repairs 0.1 HP a second, up to 0.5.",
      "Regenerator, a new passive that repairs a share of your max HP every second.",
    ],
  },
  {
    version: "0.22.0",
    date: "2027-01-01",
    title: "A fourth Mythic",
    added: [
      "A fourth Mythic slot that only a shrine can fill. Its Mythic comes on top of the three that levels bring.",
    ],
    changed: ["The label of a shrine says whether it adds a Mythic or which one you would give up."],
  },
  {
    version: "0.21.2",
    date: "2027-01-01",
    title: "Tidier screens",
    changed: ["Your weapon icons stay side by side while a card choice, a cache or the pause screen is open."],
    fixed: [
      "“Keep going” stays in reach on the end screen in low windows.",
      "Run setup shows that both bosses come at Threat 10, and their names no longer cover your ship.",
      "The XP bar no longer lies over open screens.",
    ],
  },
  {
    version: "0.21.1",
    date: "2027-01-01",
    title: "An end to endless",
    changed: [
      "From 10 minutes after the win, enemies in endless grow faster and faster, so every run comes to an end. Most builds are done by about 20 minutes.",
    ],
  },
  {
    version: "0.21.0",
    date: "2027-01-01",
    title: "Hard wins pay",
    added: [
      "Bounties: your first win with each starting weapon at each Threat level pays 10 Charge times the level. Wins still in your History are paid when the game loads.",
      "More Workshop ranks: wins at Threat 6, 8 and 10 open higher ranks of Hull, Coils and Luck.",
      "Shrine, a new Workshop upgrade: one more shrine every run, at about 7:45.",
      "A fourth mastery rank for every weapon: room for a third mod.",
    ],
    changed: ["A win adds 10,000 more points for each Threat level, before the multiplier."],
  },
  {
    version: "0.20.0",
    date: "2027-01-01",
    title: "Ways to heal",
    added: [
      "Salvage, a new weapon mod: it repairs 10% of your max HP when an elite that weapon hit is destroyed.",
      "Shields: repair past full health now builds a shield, up to 10% of your max HP. Hits use it up before your health.",
    ],
    changed: ["Below 40% health, Leech repairs 4 HP at a time, up to 2% of your max HP a second."],
  },
  {
    version: "0.19.0",
    date: "2027-01-01",
    title: "Two bosses and the Warlords",
    added: [
      "Threat 10, Last Stand: two bosses arrive together, from two sides. They take turns attacking, and when one falls the other gets faster. You win once both are down.",
      "Threat 9, Warlords: every elite has two types at once and makes the attacks of both.",
    ],
    changed: [
      "Repair works at Threat 10 again, and elites no longer come sooner at Threat 9. Enemies there still have 20% more health.",
    ],
  },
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
  ...OLDER_RELEASES,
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
