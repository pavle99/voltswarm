/** A tab strip, for the pause screen and the Workshop. */
import { arrowStep, button, el } from "../dom.ts";

/** Which section of each screen was last looked at. */
const openTabs = new Map<string, number>();

/** Adds tabs to a panel, one section shown at a time. Number keys and left/right switch. */
export function tabbed(
  panel: HTMLElement,
  tabs: [string, HTMLElement][],
  screen = "pause",
  onSelect?: (index: number) => void,
): HTMLElement {
  const strip = el("div", "vs-tabs");
  strip.setAttribute("role", "tablist");
  const pages = tabs.map(([, content]) => el("div", "vs-scroll vs-tabpanel", content));
  const openTab = (): number => openTabs.get(screen) ?? 0;
  const select = (index: number) => {
    openTabs.set(screen, (index + tabs.length) % tabs.length);
    buttons.forEach((b, i) => {
      b.setAttribute("aria-selected", String(i === openTab()));
      pages[i].hidden = i !== openTab();
    });
    onSelect?.(openTab());
  };
  const buttons = tabs.map(([name], i) => {
    const b = button("", () => select(i), name);
    b.setAttribute("role", "tab");
    b.title = `${name} (${i + 1})`;
    pages[i].setAttribute("role", "tabpanel");
    return b;
  });
  strip.append(...buttons);
  panel.addEventListener("keydown", (e) => {
    const digit = Number(e.key) - 1;
    if (tabs[digit]) return select(digit);
    const step = arrowStep(e.key);
    if (step && buttons.includes(e.target as HTMLButtonElement)) {
      select(openTab() + step);
      buttons[openTab()].focus();
    }
  });
  panel.append(strip, ...pages);
  select(openTab());
  return panel;
}
