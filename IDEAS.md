# Ideas

Things that could be added later. None of them is agreed on as it stands, and nothing here is built.

## Balance leftovers

Found in the last balance check (a bot with a person's reactions, a maxed Workshop, 96 games each). Small things, each worth a look in played runs first.

- **Short Draft may be too easy.** The bot does no worse with two cards, but it is a poor judge of card choices.
- **Wisp is the weakest ship** at Threat 8 and 10.

## Weapon links

Certain pairs of evolved weapons get a shared effect, for example lightning that sets off mines. It gives a reason to try other combinations: the last 11 long runs on record all ended with Arc, Pulse and Lance. A card would say which of your weapons it links with. Worth building once played runs show that the weapons are close enough in strength (0.28.2).

## Life steal from damage

Damage dealt repairs the ship, as a stat, a card or a weapon mod. Left out so far: late in a run either kind below would heal nonstop, so it needs a cap or a low rate, and a rule for Famine (`src/sim/meta/modifiers.ts`).

- **Percent of damage.** Damage grows about 200 times between minute 2 and minute 10, so anything you can feel early is endless late.
- **Heal on crit.** There are thousands of crits a minute late on, so it would sit at whatever the cap is. It does work on bosses, and could suit a crit-themed card.

## How other games do it

- **Slay the Spire** has 20 levels that add up. The first ones raise numbers. Later ones change rules: less healing, a starting curse, enemies with better moves, and at 20 a second boss. ([list](https://www.highgroundgaming.com/slay-the-spire-ascension-guide/))
- **Risk of Rain 2** has 8 levels that add up. Level 5 halves healing, 7 halves enemy cooldowns, and at 8 every hit lowers max HP. ([wiki](https://riskofrain2.wiki.gg/wiki/Eclipse))
- **Brotato** adds elites at level 2 and a second boss at 5. Elites always drop a top-tier item, so harder levels also hand out better tools. ([wiki](https://brotato.wiki.spellsandguns.com/Dangers))
- **Hades** has no fixed levels. You pick conditions, most with several ranks, and their points add up. Rewards come once per weapon and level, so there is always a reason to try another weapon. ([guide](https://rpgsite.net/feature/10287-hades-pact-of-punishment-heat-modifiers-and-how-to-maximize-your-rewards))

What they share: low levels change numbers, high levels change rules, and healing is one of the first rules to go.
