import type { Texture } from 'pixi.js';

import { BASE, LINE_LENGTH, type Atlas } from './atlas.ts';
import { shipFade } from './clarity.ts';
import { bgr, MAX_CIRCLE_SEGMENTS, type Layer } from './layer.ts';

const MAX_SPARKS = 1600;
const MAX_ARCS = 192;
const ARC_POINTS = 7;
const ARC_LIFE = 0.16;
const MAX_POPS = 128;
const MAX_WAVES = 16;
const MAX_BEAMS = 16;
const BEAM_LIFE = 0.22;
const MAX_ECHOES = 96;
const ECHO_LIFE = 0.14;
/** Opacity of sparks, flashes and echoes on top of the ship. */
const NEAR_ALPHA = 0.25;
/** Glows bigger than this mark big moments and keep their strength. */
const BIG_POP = 100;

/** Most particles draw() can append, for sizing the layer. */
export const EFFECT_PARTICLES =
  MAX_SPARKS +
  MAX_ECHOES +
  MAX_ARCS * (ARC_POINTS - 1) * 2 +
  MAX_POPS +
  MAX_BEAMS * 3 +
  MAX_WAVES * MAX_CIRCLE_SEGMENTS;

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dur: number;
  size: number;
  color: number;
  /** Drawn as a shard along its heading. */
  streak: boolean;
  angle: number;
  /** Not faded near the ship. */
  loud: boolean;
}

type ArcStyle = 'arc' | 'web' | 'thunder';

interface Arc {
  /** x, y pairs, jittered once at spawn. */
  points: Float32Array;
  life: number;
  /** Stormweb bolts are heavier and violet; Thunderhead's are gold and grow with `weight`. */
  style: ArcStyle;
  weight: number;
}

/** A soft glow that swells and fades. */
interface Pop {
  x: number;
  y: number;
  radius: number;
  life: number;
  dur: number;
  color: number;
  alpha: number;
}

/** A ring that eases from one radius to another. */
interface Wave {
  x: number;
  y: number;
  from: number;
  to: number;
  width: number;
  life: number;
  dur: number;
  color: number;
}

const ARC_GLOW = bgr(0x3d8bff);
const ARC_CORE = bgr(0xe6fbff);
const WEB_GLOW = bgr(0xb46bff);
const BEAM_GLOW = bgr(0x35ffb0);
const THUNDER_GLOW = bgr(0xffc02e);

/** Pooled cosmetic effects. All pools are rings: a new effect overwrites the oldest. */
export class Effects {
  private readonly sparks: Spark[] = Array.from({ length: MAX_SPARKS }, () => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    dur: 1,
    size: 0,
    color: 0,
    streak: false,
    angle: 0,
    loud: false,
  }));
  private readonly arcs: Arc[] = Array.from({ length: MAX_ARCS }, () => ({
    points: new Float32Array(ARC_POINTS * 2),
    life: 0,
    style: 'arc',
    weight: 1,
  }));
  private readonly pops: Pop[] = Array.from({ length: MAX_POPS }, () => ({
    x: 0,
    y: 0,
    radius: 0,
    life: 0,
    dur: 1,
    color: 0,
    alpha: 0,
  }));
  private readonly waves: Wave[] = Array.from({ length: MAX_WAVES }, () => ({
    x: 0,
    y: 0,
    from: 0,
    to: 0,
    width: 0,
    life: 0,
    dur: 1,
    color: 0,
  }));
  private readonly beams = Array.from({ length: MAX_BEAMS }, () => ({
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    width: 0,
    life: 0,
    color: 0,
  }));
  private readonly echoes = Array.from({ length: MAX_ECHOES }, () => ({
    texture: null as Texture | null,
    x: 0,
    y: 0,
    scale: 0,
    angle: 0,
    life: 0,
  }));
  private nextEcho = 0;
  private nextBeam = 0;
  /** Sparks alive at the last draw: how busy the screen is. */
  load = 0;
  private nextSpark = 0;
  private nextArc = 0;
  private nextPop = 0;
  private nextWave = 0;
  private shipX = Infinity;
  private shipY = Infinity;

  /** Where the ship is; sparks and flashes fade around it. */
  focus(x: number, y: number): void {
    this.shipX = x;
    this.shipY = y;
  }

  /** color is BGR. */
  burst(
    x: number,
    y: number,
    count: number,
    speed: number,
    life: number,
    size: number,
    color: number,
    streak = false,
    loud = false,
  ): void {
    for (let i = 0; i < count; i++) {
      const s = this.sparks[this.nextSpark];
      this.nextSpark = (this.nextSpark + 1) % MAX_SPARKS;
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65);
      s.x = x;
      s.y = y;
      s.vx = Math.cos(a) * v;
      s.vy = Math.sin(a) * v;
      s.dur = life * (0.6 + Math.random() * 0.4);
      s.life = s.dur;
      s.size = size;
      s.color = color;
      s.streak = streak;
      s.angle = a;
      s.loud = loud;
    }
  }

  /** A destroyed enemy's shape, swelling as it fades out. `scale` is the one it was drawn at. */
  echo(texture: Texture, x: number, y: number, scale: number): void {
    const e = this.echoes[this.nextEcho];
    this.nextEcho = (this.nextEcho + 1) % MAX_ECHOES;
    e.texture = texture;
    e.x = x;
    e.y = y;
    e.scale = scale;
    e.angle = Math.random() * Math.PI * 2;
    e.life = ECHO_LIFE;
  }

  /** Shards thrown in a cone along `heading`, so a hit reads as coming from the other side. */
  spray(
    x: number,
    y: number,
    count: number,
    heading: number,
    speed: number,
    life: number,
    size: number,
    color: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const s = this.sparks[this.nextSpark];
      this.nextSpark = (this.nextSpark + 1) % MAX_SPARKS;
      const a = heading + (Math.random() - 0.5) * 1.3;
      const v = speed * (0.6 + Math.random() * 0.4);
      s.x = x;
      s.y = y;
      s.vx = Math.cos(a) * v;
      s.vy = Math.sin(a) * v;
      s.dur = life * (0.6 + Math.random() * 0.4);
      s.life = s.dur;
      s.size = size;
      s.color = color;
      s.streak = true;
      s.angle = a;
      s.loud = false;
    }
  }

  pop(x: number, y: number, radius: number, life: number, color: number, alpha: number): void {
    const p = this.pops[this.nextPop];
    this.nextPop = (this.nextPop + 1) % MAX_POPS;
    p.x = x;
    p.y = y;
    p.radius = radius;
    p.life = p.dur = life;
    p.color = color;
    p.alpha = alpha;
  }

  wave(x: number, y: number, from: number, to: number, life: number, width: number, color: number): void {
    const w = this.waves[this.nextWave];
    this.nextWave = (this.nextWave + 1) % MAX_WAVES;
    w.x = x;
    w.y = y;
    w.from = from;
    w.to = to;
    w.width = width;
    w.life = w.dur = life;
    w.color = color;
  }

  beam(x1: number, y1: number, x2: number, y2: number, width: number, color = BEAM_GLOW): void {
    const b = this.beams[this.nextBeam];
    this.nextBeam = (this.nextBeam + 1) % MAX_BEAMS;
    Object.assign(b, { x1, y1, x2, y2, width, life: BEAM_LIFE, color });
  }

  arc(x1: number, y1: number, x2: number, y2: number, style: ArcStyle = 'arc', weight = 1): void {
    const arc = this.arcs[this.nextArc];
    this.nextArc = (this.nextArc + 1) % MAX_ARCS;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy) || 1;
    const nx = -dy / length;
    const ny = dx / length;
    const jitter = Math.min(22, length * 0.18);
    for (let i = 0; i < ARC_POINTS; i++) {
      const t = i / (ARC_POINTS - 1);
      const off = i === 0 || i === ARC_POINTS - 1 ? 0 : (Math.random() * 2 - 1) * jitter;
      arc.points[i * 2] = x1 + dx * t + nx * off;
      arc.points[i * 2 + 1] = y1 + dy * t + ny * off;
    }
    arc.life = ARC_LIFE;
    arc.style = style;
    arc.weight = weight;
  }

  clear(): void {
    for (const s of this.sparks) s.life = 0;
    for (const a of this.arcs) a.life = 0;
    for (const p of this.pops) p.life = 0;
    for (const w of this.waves) w.life = 0;
    for (const b of this.beams) b.life = 0;
    for (const e of this.echoes) e.life = 0;
    this.load = 0;
  }

  /** Advances by dt and appends to an additive layer. */
  draw(dt: number, layer: Layer, atlas: Atlas): void {
    const { spark, line, glow } = atlas;
    for (const e of this.echoes) {
      if (e.life <= 0 || !e.texture) continue;
      const k = e.life / ECHO_LIFE;
      const scale = e.scale * (1.6 - 0.6 * k);
      const alpha = k * 0.8 * shipFade(e.x - this.shipX, e.y - this.shipY, NEAR_ALPHA);
      layer.push(e.texture, e.x, e.y, scale, scale, e.angle, 0xffffff, alpha);
      e.life -= dt;
    }
    // Decay happens after drawing so a new effect shows at least one frame.
    for (const p of this.pops) {
      if (p.life <= 0) continue;
      const k = p.life / p.dur;
      const scale = (p.radius * (1.3 - 0.6 * k)) / BASE.glow;
      const fade = p.radius > BIG_POP ? 1 : shipFade(p.x - this.shipX, p.y - this.shipY, NEAR_ALPHA);
      layer.push(glow, p.x, p.y, scale, scale, 0, p.color, p.alpha * k * fade);
      p.life -= dt;
    }

    for (const w of this.waves) {
      if (w.life <= 0) continue;
      const k = w.life / w.dur;
      const radius = w.to + (w.from - w.to) * k * k * k;
      if (radius > 1) layer.circle(line, w.x, w.y, radius, w.width * (0.4 + 0.6 * k), w.color, Math.min(1, k * 1.8));
      w.life -= dt;
    }

    for (const b of this.beams) {
      if (b.life <= 0) continue;
      const k = Math.min(1, b.life / BEAM_LIFE);
      layer.segment(line, b.x1, b.y1, b.x2, b.y2, b.width * 2.4 * k, b.color, k * 0.5);
      layer.segment(line, b.x1, b.y1, b.x2, b.y2, b.width * k, b.color, k);
      layer.segment(line, b.x1, b.y1, b.x2, b.y2, b.width * 0.35 * k, ARC_CORE, k);
      b.life -= dt;
    }

    for (const arc of this.arcs) {
      if (arc.life <= 0) continue;
      const fade = Math.min(1, (arc.life / ARC_LIFE) * 1.6);
      const p = arc.points;
      const { style, weight } = arc;
      const halo = style === 'web' ? 9 : style === 'thunder' ? 9 * weight : 4.5;
      const core = style === 'web' ? 2.6 : style === 'thunder' ? 3 * weight : 1.6;
      const color = style === 'web' ? WEB_GLOW : style === 'thunder' ? THUNDER_GLOW : ARC_GLOW;
      for (let i = 0; i + 3 < p.length; i += 2) {
        layer.segment(line, p[i], p[i + 1], p[i + 2], p[i + 3], halo, color, fade * 0.8);
        layer.segment(line, p[i], p[i + 1], p[i + 2], p[i + 3], core, ARC_CORE, fade);
      }
      arc.life -= dt;
    }

    const drag = Math.exp(-3.5 * dt);
    let live = 0;
    for (const s of this.sparks) {
      if (s.life <= 0) continue;
      live++;
      const k = s.life / s.dur;
      const scale = (s.size / BASE.spark) * (0.4 + 0.6 * k);
      const alpha = s.loud ? k : k * shipFade(s.x - this.shipX, s.y - this.shipY, NEAR_ALPHA);
      if (s.streak) layer.push(line, s.x, s.y, (s.size * 5 * k) / LINE_LENGTH, scale * 0.9, s.angle, s.color, alpha);
      else layer.push(spark, s.x, s.y, scale, scale, 0, s.color, alpha);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= drag;
      s.vy *= drag;
      s.life -= dt;
    }
    this.load = live;
  }
}
