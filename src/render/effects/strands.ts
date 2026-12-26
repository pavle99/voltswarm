/**
 * Gem Volley's bolts and Entangle's threads. Both can come many times a tick,
 * so they have pools of their own and can't push out the lightning and beams in Effects.
 */
import type { Texture } from "pixi.js";

import { Budget } from "../../feel.ts";
import { bgr, WHITE, type Layer } from "../layer.ts";

const MAX_BOLTS = 24;
const BOLT_LIFE = 0.11;
/** Share of the way a bolt covers at once: its length. */
const BOLT_LENGTH = 0.45;
/** The green of the gems that fire it. */
const BOLT_COLOR = bgr(0x9dff5c);

const MAX_THREADS = 72;
const THREAD_LIFE = 0.18;
const THREAD_PARTS = 3;
/** A pale silk, smooth and thin where Conductor's lightning is blue and jagged. */
const THREAD_COLOR = bgr(0xa8ffcf);

/** Most particles draw() can append, for sizing the layer. */
export const STRAND_PARTICLES = MAX_BOLTS * 2 + MAX_THREADS * THREAD_PARTS;

interface Strand {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** How far a thread hangs to the side. */
  sag: number;
  life: number;
}

const createPool = (size: number): Strand[] =>
  Array.from({ length: size }, () => ({ x1: 0, y1: 0, x2: 0, y2: 0, sag: 0, life: 0 }));

function drawBolt(b: Strand, layer: Layer, line: Texture): void {
  // Already on its way in its first frame, and gone when its tail arrives.
  const tail = 1 - b.life / BOLT_LIFE;
  const head = Math.min(1, tail + BOLT_LENGTH);
  const dx = b.x2 - b.x1;
  const dy = b.y2 - b.y1;
  const ax = b.x1 + dx * tail;
  const ay = b.y1 + dy * tail;
  const bx = b.x1 + dx * head;
  const by = b.y1 + dy * head;
  layer.segment(line, ax, ay, bx, by, 5, BOLT_COLOR, 0.7);
  layer.segment(line, ax, ay, bx, by, 1.8, WHITE, 0.9);
}

function drawThread(s: Strand, layer: Layer, line: Texture): void {
  const k = s.life / THREAD_LIFE;
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const length = Math.hypot(dx, dy) || 1;
  // Pulls taut as it fades.
  const sag = (s.sag * k) / length;
  let ax = s.x1;
  let ay = s.y1;
  for (let i = 1; i <= THREAD_PARTS; i++) {
    const t = i / THREAD_PARTS;
    const side = sag * 4 * t * (1 - t);
    const bx = s.x1 + dx * t - dy * side;
    const by = s.y1 + dy * t + dx * side;
    layer.segment(line, ax, ay, bx, by, 1.5, THREAD_COLOR, 0.6 * k);
    ax = bx;
    ay = by;
  }
}

type Draw = (s: Strand, layer: Layer, line: Texture) => void;

function drawPool(pool: readonly Strand[], draw: Draw, dt: number, layer: Layer, line: Texture): void {
  for (const s of pool) {
    if (s.life <= 0) continue;
    draw(s, layer, line);
    s.life -= dt;
  }
}

export class Strands {
  private readonly bolts = createPool(MAX_BOLTS);
  private readonly threads = createPool(MAX_THREADS);
  private readonly threadBudget = new Budget(360, 24);
  private nextBolt = 0;
  private nextThread = 0;

  bolt(x1: number, y1: number, x2: number, y2: number): void {
    const b = this.bolts[this.nextBolt];
    this.nextBolt = (this.nextBolt + 1) % MAX_BOLTS;
    b.x1 = x1;
    b.y1 = y1;
    b.x2 = x2;
    b.y2 = y2;
    b.life = BOLT_LIFE;
  }

  /** Left out when too many came lately. */
  thread(x1: number, y1: number, x2: number, y2: number): void {
    if (!this.threadBudget.take()) return;
    const s = this.threads[this.nextThread];
    this.nextThread = (this.nextThread + 1) % MAX_THREADS;
    s.x1 = x1;
    s.y1 = y1;
    s.x2 = x2;
    s.y2 = y2;
    s.sag = (Math.random() - 0.5) * 28;
    s.life = THREAD_LIFE;
  }

  clear(): void {
    for (const b of this.bolts) b.life = 0;
    for (const s of this.threads) s.life = 0;
  }

  /** Advances by dt and appends to an additive layer. */
  draw(dt: number, layer: Layer, line: Texture): void {
    this.threadBudget.refill(dt);
    drawPool(this.bolts, drawBolt, dt, layer, line);
    drawPool(this.threads, drawThread, dt, layer, line);
  }
}
