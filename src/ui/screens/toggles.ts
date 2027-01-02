/** The on/off buttons and the volume sliders, on the start and pause screens. */
import type { Settings, VolumeKind } from "../../settings.ts";
import { button, el } from "../dom.ts";
import type { UiCallbacks } from "../types.ts";

export type Toggles = ReturnType<typeof createToggles>;

export function createToggles(callbacks: UiCallbacks) {
  let refresh = (_: Settings): void => {};

  function volumeSlider(name: string, kind: VolumeKind) {
    const input = el("input");
    input.type = "range";
    input.min = "0";
    input.max = "100";
    input.step = "5";
    input.setAttribute("aria-label", `${name} volume`);
    const value = el("b");
    const show = () => {
      value.textContent = `${input.value}%`;
      input.setAttribute("aria-valuetext", value.textContent);
    };
    input.addEventListener("input", () => {
      show();
      callbacks.onVolume(kind, Number(input.value) / 100);
    });
    // Space does nothing to a slider, but would scroll the screen under it.
    input.addEventListener("keydown", (e) => {
      if (e.key === " ") e.preventDefault();
    });
    return {
      label: el("label", "vs-volume", el("span", "", name), input, value),
      set(volume: number) {
        input.value = String(Math.round(volume * 100));
        show();
      },
    };
  }

  function toggle(name: string, onClick: () => void, key?: string) {
    const state = el("b");
    const b = button("vs-toggle", onClick, el("span", "", name), state);
    if (key) b.append(el("kbd", "", key));
    return {
      b,
      set(on: boolean) {
        state.textContent = on ? "on" : "off";
        b.setAttribute("aria-pressed", String(on));
      },
    };
  }

  return {
    /** Updates the controls built last. */
    refresh: (settings: Settings): void => refresh(settings),
    build(settings: Settings): HTMLElement {
      const shake = toggle("Shake", () => callbacks.onToggleShake(), "K");
      const flash = toggle("Flashing", () => callbacks.onToggleFlash(), "L");
      const sound = toggle("Sound", () => callbacks.onToggleMute(), "M");
      const numbers = toggle("Damage numbers", () => callbacks.onToggleNumbers(), "N");
      const bars = toggle("Health bars", () => callbacks.onToggleBars(), "H");
      const damage = toggle("Damage panel", () => callbacks.onToggleDamage(), "T");
      const icons = toggle("Build icons", () => callbacks.onToggleBuild(), "G");
      const slow = toggle("Slow down at low health", () => callbacks.onToggleSlowOnLow());
      const hold = toggle("Open level-ups yourself", () => callbacks.onToggleHold());
      const pick = toggle("Pick level-ups for me in endless", () => callbacks.onTogglePick());
      const music = volumeSlider("Music", "music");
      const effects = volumeSlider("Effects", "sfx");
      refresh = (s) => {
        music.set(s.music);
        effects.set(s.sfx);
        numbers.set(s.numbers);
        bars.set(s.bars);
        damage.set(s.damage);
        icons.set(s.buildIcons);
        shake.set(s.shake);
        flash.set(s.flash);
        sound.set(!s.muted);
        slow.set(s.slowOnLow);
        hold.set(s.holdLevels);
        pick.set(s.pickLevels);
      };
      refresh(settings);
      return el(
        "div",
        "vs-section",
        el("div", "vs-row", numbers.b, damage.b, icons.b, bars.b),
        el("div", "vs-row", shake.b, flash.b, sound.b),
        el("div", "vs-row", slow.b, hold.b, pick.b),
        el("div", "vs-row", music.label, effects.label),
      );
    },
  };
}
