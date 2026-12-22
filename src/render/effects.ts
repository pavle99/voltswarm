import type { Texture } from 'pixi.js';
import { BASE } from './atlas.ts';
import { bgr, type Layer } from './layer.ts';

const MAX_SPARKS = 1600;
const MAX_ARCS = 192;
const ARC_POINTS = 7;
const ARC_LIFE = 0.16;

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  dur: number;
  size: number;
  color: number;
}

interface Arc {
  /** x, y pairs, jittered once at spawn. */
  points: Float32Array;
  life: number;
}

const ARC_GLOW = bgr(0x3d8bff);
const ARC_CORE = bgr(0xe6fbff);

/** Pooled cosmetic effects. Both pools are rings: a new effect overwrites the oldest. */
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
  }));
  private readonly arcs: Arc[] = Array.from({ length: MAX_ARCS }, () => ({
    points: new Float32Array(ARC_POINTS * 2),
    life: 0,
  }));
  private nextSpark = 0;
  private nextArc = 0;

  /** color is BGR. */
  burst(x: number, y: number, count: number, speed: number, life: number, size: number, color: number): void {
    for (let i = 0; i < count; i++) {
      const s = this.sparks[this.nextSpark]!;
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
    }
  }

  arc(x1: number, y1: number, x2: number, y2: number): void {
    const arc = this.arcs[this.nextArc]!;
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
  }

  clear(): void {
    for (const s of this.sparks) s.life = 0;
    for (const a of this.arcs) a.life = 0;
  }

  /** Advances by dt and appends to an additive layer. */
  draw(dt: number, layer: Layer, spark: Texture, line: Texture): void {
    for (const arc of this.arcs) {
      if (arc.life <= 0) continue;
      const fade = Math.min(1, (arc.life / ARC_LIFE) * 1.6);
      const p = arc.points;
      for (let i = 0; i + 3 < p.length; i += 2) {
        layer.segment(line, p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!, 4.5, ARC_GLOW, fade * 0.8);
        layer.segment(line, p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!, 1.6, ARC_CORE, fade);
      }
      // Decay after drawing so a new arc shows at least one frame.
      arc.life -= dt;
    }

    const drag = Math.exp(-3.5 * dt);
    for (const s of this.sparks) {
      if (s.life <= 0) continue;
      const k = s.life / s.dur;
      const scale = (s.size / BASE.spark) * (0.4 + 0.6 * k);
      layer.push(spark, s.x, s.y, scale, scale, 0, s.color, k);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= drag;
      s.vy *= drag;
      s.life -= dt;
    }
  }
}
