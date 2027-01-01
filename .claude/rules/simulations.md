# Play few games, and compare them seed by seed

Simulations were most of the time sessions spent waiting. The same seed before and after tells far more than two win rates, and average health tells more than wins.

- Save the "before" once with `--save FILE` (outside the repo), then run each "after" with the same options and `--against FILE`. Never play the same unchanged version twice.
- A change that shouldn't affect balance: 12 games before and after, which must come out identical.
- Trying out numbers: 96 games at one Threat level. Judge on average health first, then wins.
- Final check: 192 games at two Threat levels, and no more. A difference that can't show is too small to matter in play: say "no clear difference" and move on.
- Endless: 48 games, with `--endless`, at Threat 5: more runs win there, so more seeds count. 48 games only show differences in endless time of about two minutes or more (Frenzy at Threat 8: ±115 s over the 18 seeds that got there both times).
- About 10 minutes of simulating per session in total. When that is used up, report what is still unclear instead of playing more.
- Use `pnpm sim` with its default threads. Need something it can't measure? Add an option to it; don't write a separate runner.
- Run it in the foreground: by itself it takes under a minute. If it says it is waiting for another session's run, let it. Don't wait in `sleep` loops.
- The user's own runs in `runs/` decide how something feels. The bot doesn't notice things like Blackout.
