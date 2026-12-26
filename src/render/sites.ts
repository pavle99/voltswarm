/** Map events: the marked ground, its progress ring, a label and the off-screen arrow. */
import { Container, Text, type Texture } from "pixi.js";

import { MAX_SITES } from "../sim/constants.ts";
import { siteLabel } from "../sim/sites.ts";
import type { Site, SiteKind, World } from "../sim/types.ts";
import { type Atlas } from "./art/atlas.ts";
import { BASE } from "./art/metrics.ts";
import { bgr, Layer, MAX_CIRCLE_SEGMENTS } from "./layer.ts";

const COLORS: Record<SiteKind, number> = { shrine: 0xff4d5e, zone: 0xffb13d, onslaught: 0xff3355, calm: 0x8dff9e };
/** Seconds of life left during which a site fades out. */
const FADE = 5;
/** Disc, two circles, the progress arc and four markers. */
const PARTICLES = 1 + MAX_CIRCLE_SEGMENTS * 3 + 4;

type Visible = (x: number, y: number, margin: number) => boolean;
type Pointer = (x: number, y: number, icon: Texture, iconScale: number, color: number, alpha: number) => void;

export class SiteView {
  readonly ground: Layer;
  readonly labels = new Container();
  private readonly texts: Text[];
  private readonly atlas: Atlas;

  constructor(atlas: Atlas) {
    this.atlas = atlas;
    this.ground = new Layer(MAX_SITES * PARTICLES, atlas.base);
    this.texts = Array.from({ length: MAX_SITES }, () => {
      const text = new Text({
        text: "",
        anchor: { x: 0.5, y: 1 },
        resolution: 2,
        style: {
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          fontSize: 18,
          fontWeight: "800",
          fill: 0xffffff,
          align: "center",
          stroke: { color: 0x05070f, width: 5, join: "round" },
        },
      });
      text.visible = false;
      this.labels.addChild(text);
      return text;
    });
  }

  draw(world: World, clock: number, visible: Visible, pointer: Pointer): void {
    for (let i = 0; i < this.texts.length; i++) this.drawSlot(i, world, clock, visible, pointer);
  }

  private drawSlot(i: number, world: World, clock: number, visible: Visible, pointer: Pointer): void {
    const { items, count } = world.sites;
    const text = this.texts[i];
    const s: Site | undefined = i < count ? items[i] : undefined;
    // A running onslaught has left its beacon; the HUD counts it down.
    if (!s || s.timer > 0) text.visible = false;
    else this.drawSite(s, text, world, clock, visible, pointer);
  }

  private drawSite(s: Site, text: Text, world: World, clock: number, visible: Visible, pointer: Pointer): void {
    const color = bgr(COLORS[s.kind]);
    const alpha = s.progress > 0 ? 1 : Math.min(1, Math.max(0.15, s.life / FADE));
    if (!visible(s.x, s.y, 0)) pointer(s.x, s.y, this.atlas.pickupRing, 16 / BASE.pickupRing, color, alpha);
    text.visible = visible(s.x, s.y, s.radius + 80);
    if (!text.visible) return;
    const { title, detail } = siteLabel(world, s);
    // Assigning unchanged text costs nothing.
    text.text = `${title}\n${detail}`;
    text.alpha = alpha;
    text.position.set(s.x, s.y - s.radius - 10);
    text.tint = COLORS[s.kind];
    this.drawGround(s, clock, color, alpha);
  }

  private drawGround(s: Site, clock: number, color: number, alpha: number): void {
    const { disc, line, pickupRing, glow } = this.atlas;
    const fill = s.radius / BASE.disc;
    this.ground.push(disc, s.x, s.y, fill, fill, 0, color, 0.12 * alpha);
    this.ground.circle(line, s.x, s.y, s.radius, 3, color, 0.55 * alpha);
    // A slow heartbeat in the middle, so it is not mistaken for an enemy's warning.
    const beat = 14 + 3 * Math.sin(clock * 3);
    this.ground.push(glow, s.x, s.y, beat / 20, beat / 20, 0, color, 0.8 * alpha);
    for (let k = 0; k < 4; k++) {
      const a = clock * 0.6 + (k / 4) * Math.PI * 2;
      const r = s.radius * 0.62;
      const size = 7 / BASE.pickupRing;
      this.ground.push(pickupRing, s.x + Math.cos(a) * r, s.y + Math.sin(a) * r, size, size, -clock, color, alpha);
    }
    this.arc(s.x, s.y, s.radius - 9, Math.min(1, s.progress / s.need), color);
  }

  /** The progress ring, filling clockwise from the top. */
  private arc(x: number, y: number, radius: number, share: number, color: number): void {
    const n = Math.ceil(share * MAX_CIRCLE_SEGMENTS);
    let px = x;
    let py = y - radius;
    for (let i = 1; i <= n; i++) {
      const a = -Math.PI / 2 + Math.min(share, i / MAX_CIRCLE_SEGMENTS) * Math.PI * 2;
      const nx = x + Math.cos(a) * radius;
      const ny = y + Math.sin(a) * radius;
      this.ground.segment(this.atlas.line, px, py, nx, ny, 8, color, 1);
      px = nx;
      py = ny;
    }
  }
}
