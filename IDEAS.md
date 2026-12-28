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
