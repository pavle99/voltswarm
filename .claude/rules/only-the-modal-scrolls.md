# The page never scrolls, only the modal does

- The page and the full-window layer behind a screen (`.vs-overlay`) must never scroll, at any window size.
- When a screen's content doesn't fit, only the modal scrolls. Put the long part in `scroller(...)` from `src/ui/pieces.ts` and leave the title and the buttons outside it, so they stay in reach.
- After adding a screen, or adding content to one, open it with the most content it can hold in a normal window (1440x900) and a short one (1280x640). Check that the page can't scroll and that every button can be reached.
