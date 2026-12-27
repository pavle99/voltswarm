/** The pause screen's tab strip. */
import { arrowStep, button, el } from "../dom.ts";

/** Which pause section was last looked at. */
let openTab = 0;

/** Adds tabs to a panel, one section shown at a time. Number keys and left/right switch. */
export function tabbed(panel: HTMLElement, tabs: [string, HTMLElement][]): HTMLElement {
  const strip = el("div", "vs-tabs");
  strip.setAttribute("role", "tablist");
  const pages = tabs.map(([, content]) => el("div", "vs-scroll vs-tabpanel", content));
  const select = (index: number) => {
    openTab = (index + tabs.length) % tabs.length;
    buttons.forEach((b, i) => {
      b.setAttribute("aria-selected", String(i === openTab));
      pages[i].hidden = i !== openTab;
    });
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
      select(openTab + step);
      buttons[openTab].focus();
    }
  });
  panel.append(strip, ...pages);
  select(openTab);
  return panel;
}
