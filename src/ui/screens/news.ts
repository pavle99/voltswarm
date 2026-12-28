/** What's new: the notes of every version, and the start screen's link to them. */
import { changes, type Release, RELEASES, unreadReleases, VERSION } from "../../release-notes.ts";
import { button, el } from "../dom.ts";
import { heading, scroller } from "../pieces.ts";

/** Scrolled less than this from the top, there is nothing newer to point to. */
const TOP_PX = 24;

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

function releaseNotes(release: Release, unread: boolean): HTMLElement {
  const { version, date, title } = release;
  return el(
    "article",
    unread ? "vs-version vs-unread" : "vs-version",
    el(
      "header",
      "",
      el("b", "", `v${version}`),
      el("span", "", title),
      ...(unread ? [el("em", "", "New")] : []),
      el("time", "", DATE.format(new Date(date))),
    ),
    ...changes(release).flatMap(([name, lines]) => [
      el("h3", "", name),
      el("ul", "", ...lines.map((line) => el("li", "", line))),
    ]),
  );
}

/** Says how many unread versions are above the one the list opens at, and goes there. */
function newerHint(count: number, list: HTMLElement, latest: HTMLElement): HTMLElement {
  const hint = button("vs-toggle vs-newer", () => latest.scrollIntoView({ block: "start" }), `↑ ${count} newer above`);
  list.addEventListener("scroll", () => hint.classList.toggle("vs-gone", list.scrollTop < TOP_PX));
  return hint;
}

/** `reveal`, once the panel is on screen, scrolls to the oldest version the player hasn't seen. */
export function newsPanel(seen: string | null, back: HTMLElement): { panel: HTMLElement; reveal: () => void } {
  const unread = unreadReleases(seen);
  const notes = RELEASES.map((release, i) => releaseNotes(release, i < unread));
  const first = notes[Math.max(0, unread - 1)];
  const lastSeen = seen !== null && unread > 0 ? [el("p", "vs-last-seen", `Last seen: v${seen}`)] : [];
  const list = scroller(...notes.slice(0, unread), ...lastSeen, ...notes.slice(unread));
  const hint = unread > 1 ? [newerHint(unread - 1, list, notes[0])] : [];
  return {
    panel: el("div", "vs-panel vs-menu vs-whats-new", heading("h2", "What's new"), ...hint, list, back),
    reveal: () => first.scrollIntoView({ block: "start" }),
  };
}

/** The version, with a dot while there are notes the player hasn't seen. */
export function newsLink(seen: string | null, onOpen: () => void): HTMLButtonElement {
  const unread = unreadReleases(seen) > 0;
  const link = button("vs-news-link", onOpen, `v${VERSION} · What's new`, ...(unread ? [el("i", "vs-dot")] : []));
  if (unread) link.setAttribute("aria-label", `Version ${VERSION}. What's new, unread`);
  link.dataset.choice = "news";
  return link;
}
