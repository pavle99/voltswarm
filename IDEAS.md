# Ideas

Things that could be added later. None of them is agreed on as it stands, and nothing here is built.

## Overcrit

Crit chance above 100% makes double or triple crits.

- With it, the Workshop and the cards could be reworked to offer more crit chance.
- It would replace today's rule, where chance stops at 75% and the rest becomes critical damage (`src/sim/stats.ts`).

## More drops, bigger gems, more shrines

A mechanic that raises:

- how often pickups drop
- the chance of double, triple or n-tuple XP gems
- the chance of shrines appearing

It could be part of Luck (`src/sim/luck.ts`, which covers only card rarities and the fourth Mythic card today) or a new mechanic of its own.

## Amplify stats once everything is maxed

When a run has maxed everything, offer Amplify for some stats too, not only for weapons.

- Amplify could then no longer be applied by itself to a chosen weapon. The player would have to choose to let the game pick a random Amplify on level-up.
- Or the level-up offers a mix: 1 weapon and 2 stats, 2 weapons and 1 stat, 3 weapons, 3 stats, and so on.

## Life steal

Damage dealt repairs the ship.

- It could be a stat, a card or a weapon mod.
- The nearest thing today is the Leech mod, where every 110th kill repairs 1 HP (`src/sim/mods/tuning.ts`).
- Healing is kept scarce late on, and the Famine modifier takes repairs away (`src/sim/meta/modifiers.ts`), so it needs a cap or a low rate, and a rule for Famine.

### A better Leech

Every 15th kill repairs 1 HP, capped at 0.5% of max HP per second. Both numbers are untested starting points.

- A lower number alone is not enough. Kills per minute go from about 300 in minute 1 to 5,000 by minute 10, so every 10th kill, on three weapons that get all the kills, is about 500 HP a minute late.
- One cap shared by all Leech mods, so three of them fill it faster and don't triple it.
- Famine would leave Leech working, as it does today. The modifier only promises no repair pickups, and the cap stops Leech replacing them.

Rough HP per minute, if the Leech weapon gets a third of the kills:

| Rule                            | Minute 2 | Minute 5 | Minute 10 |
| ------------------------------- | -------- | -------- | --------- |
| Every 110th kill (today)        | 3        | 5        | 15        |
| Every 10th kill                 | 28       | 57       | 167       |
| Every 15th, capped (150 max HP) | 19       | 38       | 45        |
| Every 15th, capped (400 max HP) | 19       | 38       | 111       |

### Other ways to heal

- **Percent of damage.** The weakest option: damage grows about 200 times between minute 2 and minute 10, so anything you can feel early is endless late.
- **Heal on crit.** There are thousands of crits a minute late on, so it would sit at whatever the cap is. It does work on bosses, and could suit a crit-themed card.
- **Overheal as a shield.** Healing at full HP builds a small buffer, so Leech isn't wasted while the ship is untouched.
- **Low-health Leech.** Much stronger below 40% HP. It saves bad moments without making the ship unkillable.
- **Elite drain.** Each elite kill repairs 10%. Easy to notice but rare, so it works better as a second mod than a replacement.

## Match history

A screen that lists past runs.

- Each entry could show the result, the time, the weapons and build, and the Threat level and modifiers.
- The game would have to keep a summary of each finished run in the browser, next to the profile (`src/profile.ts`), with a limit on how many.
- The runs saved to `runs/` are only made on `pnpm dev`, so players don't have them.

## Threat levels as hard as the modifiers

Threat should climb until the last level is as hard as all six modifiers, and harder runs should pay more. The top is allowed to be out of reach at first: new weapons, upgrades and Mythics will catch up with it.

### Where it stands

Win rates of a bot whose moves arrive 0.25 seconds late, about like a person's. It played The Grid with Bastion, Arc and a full Workshop, 48 runs a row. Give or take 7 points. Overclock was tried as a 30% longer delay.

| Setup                           | Wins | Multiplier | Charge per try |
| ------------------------------- | ---- | ---------- | -------------- |
| Threat 0                        | 96%  | ×1.00      | 149            |
| Threat 1                        | 96%  | ×1.25      | 184            |
| Threat 2                        | 81%  | ×1.50      | 277            |
| Threat 3                        | 69%  | ×1.75      | 312            |
| Threat 4                        | 67%  | ×2.00      | 356            |
| Threat 5                        | 46%  | ×2.25      | 395            |
| Hardened, Swarm, Frenzy, Famine | 52%  | ×2.00      | 357            |
| The same and Fragile            | 15%  | ×2.30      | 273            |
| All six                         | 6%   | ×2.55      | 217            |

- **Threat 5 is worth about four modifiers.** Fragile and Overclock are what it has no answer to.
- **Threat starts late.** Most of it grows from 4:00 on, when the build is already strong. Modifiers count from the first second.
- **Threat never touches healing.** A recorded Foundry win at Threat 5 took 3,276 damage with at most 383 max HP. Famine and Fragile take away exactly that.
- **Harder pays less.** All six earn about half of what Threat 5 does per try, because the run ends sooner.
- **Winning hardly counts.** The 20,000 points for it are about a tenth of a won run. A lost run with all six (9:06) paid 483 Charge, and a won Foundry run at Threat 5 paid 459.

### How other games do it

- **Slay the Spire** has 20 levels that add up. The first ones raise numbers. Later ones change rules: less healing, a starting curse, enemies with better moves, and at 20 a second boss. ([list](https://www.highgroundgaming.com/slay-the-spire-ascension-guide/))
- **Risk of Rain 2** has 8 levels that add up. Level 5 halves healing, 7 halves enemy cooldowns, and at 8 every hit lowers max HP. ([wiki](https://riskofrain2.wiki.gg/wiki/Eclipse))
- **Brotato** adds elites at level 2 and a second boss at 5. Elites always drop a top-tier item, so harder levels also hand out better tools. ([wiki](https://brotato.wiki.spellsandguns.com/Dangers))
- **Hades** has no fixed levels. You pick conditions, most with several ranks, and their points add up. Rewards come once per weapon and level, so there is always a reason to try another weapon. ([guide](https://rpgsite.net/feature/10287-hades-pact-of-punishment-heat-modifiers-and-how-to-maximize-your-rewards))

What they share: low levels change numbers, high levels change rules, and healing is one of the first rules to go.

### Ten levels (the best option so far)

Levels 1 to 5 stay as they are, so nothing already won gets harder. Five new ones go on top, all in force from the first second. The numbers were tried with the same bot, 72 runs a level.

| Level | Name       | Adds                                                      | Bot wins | Multiplier |
| ----- | ---------- | --------------------------------------------------------- | -------- | ---------- |
| 6     | Rationed   | half as many pickups, Repair included                     | 31%      | ×2.75      |
| 7     | Flooded    | 20% more enemies                                          | 32%      | ×3.25      |
| 8     | Relentless | enemies 10% faster and 10% harder-hitting                 | 24%      | ×4         |
| 9     | Warlords   | 20% more enemy health, elites 20% sooner after each other | 19%      | ×5         |
| 10    | Last Stand | no Repair at all                                          | 8%       | ×6         |

Some of these would be better as rules than as numbers. The bot can't try them until they are built:

- **Warlords:** elites come with two types at once, or each gets one new move.
- **Last Stand:** a second boss, or a boss with new attacks, in place of "no Repair".

Other ways to do it:

- **Five levels, but harder.** With 25% more health and enemies, 15% more damage, 8% more speed and half the pickups on top, Threat 5 drops to 17%, the same as five modifiers. Simpler, but levels already won become hard again.
- **Each level turns on one modifier.** The bot won 88%, 92%, 79%, 52%, 15% and 6% of levels 1 to 6. Easy to explain, but threat and modifiers would then be the same thing twice.
- **Points, like Hades.** Modifiers get ranks, and threat is their sum. The most freedom, but it needs a bigger menu and loses the clear "next level".

### Rewards

- **Multiply the bonuses instead of adding them,** since difficulty multiplies too. With Overclock ×1.35, Hardened ×1.25, Swarm ×1.25, Frenzy ×1.35, Famine ×1.4 and Fragile ×1.5, all six come to ×6, the same as Threat 10.
- **Pay more for winning.** The win bonus could grow with threat.
- **Limit what a lost run pays,** to about ×3. Threat 10 with all six would be ×36, and then the quickest way to earn is to turn everything on and die.
- **Bounties.** The first win with each weapon at each level pays once, for example 10 Charge × the level.
- **Better loot during the run.** Extra Luck per level from 6 up, or elite caches that never go below Epic. It also helps to beat the level.
- **Something to spend it on.** Charge buys only the Workshop (2,205 in all) and Mastery (8,400), and a win at Threat 5 pays around 500. Higher pay needs new things to buy: Workshop ranks opened by Threat 6, 8 and 10, a fourth Mastery rank, a new ship.
- **Goals** for Threat 7 and 10, and for winning with all six modifiers.

### More modifiers

- **Scarred:** every hit lowers max HP by 2% for the rest of the run.
- **Shielded:** enemies ignore the first hit. Hard on slow weapons, easy on fast ones.
- **Short Draft:** two cards instead of three.
- **Early Boss:** the boss comes at 7:00.
- **Blackout:** you only see enemies close to the ship.
- **Ranks:** Hardened, Swarm and Frenzy could each have two or three.

### Before building it

- `pnpm sim` needs a reaction delay first. Its bot reacts at once, so it wins 70% at Threat 5 and 71% with five modifiers, and the whole gap stays hidden.
- `threatWon` (`src/sim/meta/achievements.ts`) reads the Threat 5 goal as a win at the highest level. With ten levels, it would open Threat 9 everywhere.
- Profiles that won Threat 5 have to get Threat 6. Today the saved level stops at 5.
- Some goals work out old wins from the best multiplier (`topMultiplier`), so new bonuses would misread old records.
- Threat 5 is already close to a late Dart destroying a Spark in one hit (`src/sim/meta/threat.ts`). Relentless would cross that line, so it may need more speed and no damage, or a limit on what one hit can take.
- Only Bastion with Arc on The Grid was tried. The Rift, The Foundry and the other ships need their own runs.
