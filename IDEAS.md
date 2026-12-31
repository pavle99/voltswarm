# Ideas

Things that could be added later. None of them is agreed on as it stands, and nothing here is built.

## More shrines

A Workshop upgrade that adds a shrine to every run. Shrines come at fixed times today (`SITE_SCHEDULE` in `src/sim/sites.ts`) and cost 40% of max HP, so they are a choice and don't belong in Luck.

## Life steal

Damage dealt repairs the ship.

- It could be a stat, a card or a weapon mod.
- The nearest thing today is the Leech mod, where every 10th kill repairs 1 HP, up to 0.5% of max HP a second (`src/sim/mods/tuning.ts`).
- Healing is kept scarce late on, and the Famine modifier takes repairs away (`src/sim/meta/modifiers.ts`), so it needs a cap or a low rate, and a rule for Famine.

### Other ways to heal

- **Percent of damage.** The weakest option: damage grows about 200 times between minute 2 and minute 10, so anything you can feel early is endless late.
- **Heal on crit.** There are thousands of crits a minute late on, so it would sit at whatever the cap is. It does work on bosses, and could suit a crit-themed card.
- **Overheal as a shield.** Healing at full HP builds a small buffer, so Leech isn't wasted while the ship is untouched.
- **Low-health Leech.** Much stronger below 40% HP. It saves bad moments without making the ship unkillable.
- **Elite drain.** Each elite kill repairs 10%. Easy to notice but rare, so it works better as a second mod than a replacement.

## Endless

Since 0.18.0 the ship keeps growing after the win, and a run lasts about twice as long as before.

- **A harder middle.** The first recorded run (Threat 8, 7:27 in endless) was at full health almost until the end, with more than half of the time at 5×. If that turns out to be boring, enemies could ramp up sooner (`src/sim/endless.ts`).
- **No endless endless.** A few strong builds of the bot last 40 minutes to an hour. Enemy damage could grow faster late on.

## Slow down when health runs low

The game drops to 1× by itself when a boss arrives. It could do the same when health falls below half, because at 5× an elite can take 40% of it in half a second.

## More for the ten threat levels

A bot with a person's reactions wins about 16% at Threat 10 on The Grid, and about 5% on The Rift and The Foundry (0.18.0). New weapons, upgrades and Mythics are meant to catch up with it.

### Rules instead of numbers

- **Warlords (9):** elites come with two types at once, or each gets one new move.
- **Last Stand (10):** a second boss, or a boss with new attacks, in place of "no Repair".

### Rewards

- **Pay more for winning.** The 20,000 points for it are about a tenth of a won run. They could grow with threat.
- **Bounties.** The first win with each weapon at each level pays once, for example 10 Charge × the level.
- **Better loot during the run.** Extra Luck per level from 6 up, or elite caches that never go below Epic. It also helps to beat the level.
- **Something to spend it on.** Charge buys only the Workshop (2,205 in all) and Mastery (8,400). Higher pay needs new things to buy: Workshop ranks opened by Threat 6, 8 and 10, a fourth Mastery rank, a new ship.

### More modifiers

- **Scarred:** every hit lowers max HP by 2% for the rest of the run.
- **Shielded:** enemies ignore the first hit. Hard on slow weapons, easy on fast ones.
- **Short Draft:** two cards instead of three.
- **Early Boss:** the boss comes at 7:00.
- **Blackout:** you only see enemies close to the ship.
- **Ranks:** Hardened, Swarm and Frenzy could each have two or three.

### How other games do it

- **Slay the Spire** has 20 levels that add up. The first ones raise numbers. Later ones change rules: less healing, a starting curse, enemies with better moves, and at 20 a second boss. ([list](https://www.highgroundgaming.com/slay-the-spire-ascension-guide/))
- **Risk of Rain 2** has 8 levels that add up. Level 5 halves healing, 7 halves enemy cooldowns, and at 8 every hit lowers max HP. ([wiki](https://riskofrain2.wiki.gg/wiki/Eclipse))
- **Brotato** adds elites at level 2 and a second boss at 5. Elites always drop a top-tier item, so harder levels also hand out better tools. ([wiki](https://brotato.wiki.spellsandguns.com/Dangers))
- **Hades** has no fixed levels. You pick conditions, most with several ranks, and their points add up. Rewards come once per weapon and level, so there is always a reason to try another weapon. ([guide](https://rpgsite.net/feature/10287-hades-pact-of-punishment-heat-modifiers-and-how-to-maximize-your-rewards))

What they share: low levels change numbers, high levels change rules, and healing is one of the first rules to go.
