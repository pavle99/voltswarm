import { Application, Container, Sprite, Texture } from 'pixi.js';
import { DT, MAX_BLADES, MAX_ENEMIES, MAX_GEMS, MAX_RINGS, MAX_SHOTS, VIEW_HEIGHT } from '../sim/constants.ts';
import type { Enemy, World } from '../sim/types.ts';
import { BASE, createAtlas, SOLID_SIZE, type Atlas, type EnemyTextures } from './atlas.ts';
import { createBackground } from './background.ts';
import { Effects } from './effects.ts';
import { bgr, Layer, WHITE } from './layer.ts';

export interface Renderer {
  /** alpha = interpolation factor between previous (px,py) and current (x,y); frameDt in seconds. Reads world.events (do not clear it). */
  draw(world: World, alpha: number, frameDt: number): void;
  /** Clear transient effects (particles, shake, flashes) for a new run. */
  reset(): void;
  setOptions(options: { shake: boolean; flash: boolean }): void;
}

const TAU = Math.PI * 2;
/** World units a blade is drawn with; blades carry no radius of their own. */
const BLADE_RADIUS = 16;
const LANE_LENGTH = 700;
const NOVA_REACH = 220;
const SHAKE_UNITS = 16;
const MAX_RING_SEGMENTS = 96;

const KILL_COLORS = {
  drifter: bgr(0xff7a45),
  dart: bgr(0xffca3a),
  bulwark: bgr(0xff3d68),
  boss: bgr(0xff2d5e),
};
const HIT_COLOR = bgr(0xfff1d0);
const HURT_COLOR = bgr(0xff4a4a);
const PICKUP_COLOR = bgr(0x9dff5c);
const PLAYER_COLOR = bgr(0x6af0ff);
const WARN_COLOR = bgr(0xff3355);
const WARN_HOT = bgr(0xffb13d);
const RING_COLOR = bgr(0x4fc3ff);

function progress(e: Enemy): number {
  if (e.phaseDur <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - e.phaseT / e.phaseDur));
}

function vignetteTexture(): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  const g = ctx.createRadialGradient(128, 128, 70, 128, 128, 182);
  g.addColorStop(0, 'rgba(255,30,60,0)');
  g.addColorStop(1, 'rgba(255,30,60,1)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  return Texture.from(canvas);
}

class PixiRenderer implements Renderer {
  private readonly app: Application;
  private readonly atlas: Atlas;
  private readonly camera = new Container();
  private readonly gems: Layer;
  private readonly enemies: Layer;
  private readonly warnings: Layer;
  private readonly boss: Layer;
  private readonly fx: Layer;
  private readonly top: Layer;
  private readonly effects = new Effects();
  private readonly vignette = new Sprite(vignetteTexture());

  private shakeEnabled = true;
  private flashEnabled = true;
  private trauma = 0;
  private hurt = 0;
  private clock = 0;

  // Visible half extents around the camera, for culling.
  private camX = 0;
  private camY = 0;
  private halfW = 0;
  private halfH = 0;

  constructor(app: Application) {
    this.app = app;
    this.atlas = createAtlas();
    const base = this.atlas.base;
    this.gems = new Layer(MAX_GEMS, base);
    this.enemies = new Layer(MAX_ENEMIES, base);
    // One aim line per winding-up dart, plus the boss telegraph.
    this.warnings = new Layer(MAX_ENEMIES + 256, base);
    this.boss = new Layer(4, base);
    this.fx = new Layer(1600 + MAX_RINGS * MAX_RING_SEGMENTS + 192 * 12, base, 'add');
    this.top = new Layer(MAX_BLADES + MAX_SHOTS + 4, base);

    this.camera.addChild(createBackground());
    for (const layer of this.layers()) this.camera.addChild(layer.view);
    this.vignette.visible = false;
    app.stage.addChild(this.camera, this.vignette);

    for (const layer of this.layers()) layer.prewarm();
    app.render();
    for (const layer of this.layers()) {
      layer.begin();
      layer.end();
    }
  }

  /** Back to front. */
  private layers(): Layer[] {
    return [this.gems, this.enemies, this.warnings, this.boss, this.fx, this.top];
  }

  setOptions(options: { shake: boolean; flash: boolean }): void {
    this.shakeEnabled = options.shake;
    this.flashEnabled = options.flash;
  }

  reset(): void {
    this.effects.clear();
    this.trauma = 0;
    this.hurt = 0;
    this.vignette.visible = false;
  }

  draw(world: World, alpha: number, frameDt: number): void {
    const dt = Math.min(frameDt, 0.1);
    this.clock += dt;
    this.readEvents(world);
    this.updateCamera(world, alpha, dt);

    for (const layer of this.layers()) layer.begin();
    this.drawGems(world, alpha);
    this.drawEnemies(world, alpha);
    this.drawRings(world, alpha);
    this.effects.draw(dt, this.fx, this.atlas.spark, this.atlas.line);
    this.drawBlades(world, alpha);
    this.drawShots(world, alpha);
    this.drawPlayer(world, alpha);
    for (const layer of this.layers()) layer.end();

    this.app.render();
  }

  private readEvents(world: World): void {
    const { events } = world;
    const fx = this.effects;
    for (let i = 0; i < events.count; i++) {
      const e = events.items[i]!;
      switch (e.type) {
        case 'arc':
          fx.arc(e.x, e.y, e.x2, e.y2);
          break;
        case 'hit':
          fx.burst(e.x, e.y, 2, 160, 0.22, 2.5, HIT_COLOR);
          break;
        case 'kill':
          if (e.kind === 'boss') {
            fx.burst(e.x, e.y, 220, 620, 1.3, 7, KILL_COLORS.boss);
            fx.burst(e.x, e.y, 80, 360, 1, 6, WARN_HOT);
            this.trauma = 1;
          } else {
            const color = KILL_COLORS[e.kind as keyof typeof KILL_COLORS] ?? KILL_COLORS.drifter;
            fx.burst(e.x, e.y, e.kind === 'bulwark' ? 12 : 6, 220, 0.45, 3.5, color);
          }
          break;
        case 'hurt':
          fx.burst(e.x, e.y, 18, 300, 0.4, 4, HURT_COLOR);
          this.hurt = 1;
          this.trauma = Math.min(1, this.trauma + 0.45);
          break;
        case 'pickup':
          fx.burst(e.x, e.y, 2, 90, 0.25, 2.5, PICKUP_COLOR);
          break;
        case 'levelup':
          fx.burst(world.player.x, world.player.y, 60, 420, 0.7, 4.5, PLAYER_COLOR);
          break;
        case 'bossSpawn':
          fx.burst(e.x, e.y, 90, 500, 0.9, 6, KILL_COLORS.boss);
          this.trauma = Math.min(1, this.trauma + 0.6);
          break;
        case 'bossAttack':
          this.trauma = Math.min(1, this.trauma + 0.5);
          break;
        case 'death':
          fx.burst(e.x, e.y, 140, 440, 1.4, 6, PLAYER_COLOR);
          fx.burst(e.x, e.y, 40, 200, 1.1, 5, HURT_COLOR);
          this.trauma = 1;
          this.hurt = 1;
          break;
        case 'win':
          fx.burst(world.player.x, world.player.y, 160, 520, 1.6, 5, PLAYER_COLOR);
          break;
        default:
          break;
      }
    }
  }

  private updateCamera(world: World, alpha: number, dt: number): void {
    const { width, height } = this.app.screen;
    const scale = height / VIEW_HEIGHT;
    const p = world.player;
    this.camX = p.px + (p.x - p.px) * alpha;
    this.camY = p.py + (p.y - p.py) * alpha;
    this.halfW = width / scale / 2;
    this.halfH = VIEW_HEIGHT / 2;

    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const shake = this.shakeEnabled ? this.trauma * this.trauma * SHAKE_UNITS : 0;
    const sx = shake * (Math.random() * 2 - 1);
    const sy = shake * (Math.random() * 2 - 1);
    this.camera.scale.set(scale);
    this.camera.position.set(width / 2 - (this.camX + sx) * scale, height / 2 - (this.camY + sy) * scale);

    this.hurt = Math.max(0, this.hurt - dt * 2.5);
    const flash = this.flashEnabled ? this.hurt * 0.35 : 0;
    this.vignette.visible = flash > 0.005;
    this.vignette.alpha = flash;
    this.vignette.width = width;
    this.vignette.height = height;
  }

  private visible(x: number, y: number, margin: number): boolean {
    return Math.abs(x - this.camX) < this.halfW + margin && Math.abs(y - this.camY) < this.halfH + margin;
  }

  private drawGems(world: World, alpha: number): void {
    const { items, count } = world.gems;
    const { gem, gemBig } = this.atlas;
    for (let i = 0; i < count; i++) {
      const g = items[i]!;
      if (g.dead) continue;
      const x = g.px + (g.x - g.px) * alpha;
      const y = g.py + (g.y - g.py) * alpha;
      if (!this.visible(x, y, 40)) continue;
      const big = g.value >= 5;
      const scale = Math.min(11, 4 + Math.log2(1 + g.value) * 1.5) / BASE.gem;
      this.gems.push(big ? gemBig : gem, x, y, scale, scale, 0, WHITE, 1);
    }
  }

  private drawEnemies(world: World, alpha: number): void {
    const { items, count } = world.enemies;
    const atlas = this.atlas;
    const time = world.time + alpha * DT;
    const player = world.player;
    for (let i = 0; i < count; i++) {
      const e = items[i]!;
      if (e.dead) continue;
      const x = e.px + (e.x - e.px) * alpha;
      const y = e.py + (e.y - e.py) * alpha;

      if (e.kind === 'boss') {
        this.drawBoss(e, x, y, time);
        continue;
      }
      // Wide margin: an off-screen dart's aim line can reach the view.
      if (!this.visible(x, y, e.phase === 'windup' ? 260 : 60)) continue;

      let set: EnemyTextures;
      let rotation = 0;
      let scale = e.radius / BASE.enemy;
      if (e.kind === 'dart') {
        set = atlas.dart;
        let dx = e.x - e.px;
        let dy = e.y - e.py;
        if (e.phase === 'windup') {
          dx = e.dirX;
          dy = e.dirY;
        } else if (dx * dx + dy * dy < 1e-4) {
          dx = player.x - e.x;
          dy = player.y - e.y;
        }
        rotation = Math.atan2(dy, dx);
        if (e.phase === 'windup') {
          const t = progress(e);
          const pulse = this.flashEnabled ? 0.5 + 0.5 * Math.sin(this.clock * TAU * 4) : 1;
          scale *= 1.15 + 0.25 * t;
          this.warnings.segment(
            atlas.line,
            x,
            y,
            x + e.dirX * (60 + 140 * t),
            y + e.dirY * (60 + 140 * t),
            2.5,
            WARN_HOT,
            0.45 + 0.4 * t * (0.6 + 0.4 * pulse),
          );
          this.enemies.push(atlas.halo, x, y, e.radius / 30, e.radius / 30, 0, bgr(0xff9030), 0.5 + 0.3 * pulse);
        }
      } else if (e.kind === 'bulwark') {
        set = atlas.bulwark;
        rotation = time * 0.4 + e.id;
      } else {
        set = atlas.drifter;
        rotation = time * 1.2 + e.id;
      }

      const texture = e.flash > 0 ? (this.flashEnabled ? set.flash : set.soft) : set.normal;
      this.enemies.push(texture, x, y, scale, scale, rotation, WHITE, 1);
    }
  }

  private drawBoss(e: Enemy, x: number, y: number, time: number): void {
    const atlas = this.atlas;
    const set = atlas.boss;
    const t = progress(e);

    if (e.phase === 'chargeWindup') {
      this.drawLane(x, y, e.dirX, e.dirY, e.radius, t);
    } else if (e.phase === 'novaWindup') {
      const reach = e.radius + NOVA_REACH;
      const radius = e.radius + NOVA_REACH * t;
      const scale = radius / BASE.disc;
      this.warnings.push(atlas.disc, x, y, scale, scale, 0, WARN_COLOR, 0.12 + 0.14 * t);
      this.circle(this.warnings, x, y, reach, 2, WARN_COLOR, 0.45);
      this.circle(this.warnings, x, y, radius, 4, WARN_HOT, 0.95);
    }

    if (!this.visible(x, y, e.radius * 2)) return;
    const texture = e.flash > 0 ? (this.flashEnabled ? set.flash : set.soft) : set.normal;
    // A flash on every hit would strobe something this big, so it is blended over the normal shape.
    const scale = e.radius / BASE.boss;
    const rotation = time * 0.5;
    this.boss.push(set.normal, x, y, scale, scale, rotation, WHITE, 1);
    if (e.flash > 0) this.boss.push(texture, x, y, scale, scale, rotation, WHITE, this.flashEnabled ? 0.45 : 0.25);
  }

  /** Dash warning: a lane along (dx, dy) that fills up as the windup runs out. */
  private drawLane(x: number, y: number, dx: number, dy: number, half: number, t: number): void {
    const { solid, line } = this.atlas;
    const layer = this.warnings;
    const angle = Math.atan2(dy, dx);
    const width = (half * 2) / SOLID_SIZE;
    const filled = LANE_LENGTH * t;
    layer.push(solid, x + (dx * LANE_LENGTH) / 2, y + (dy * LANE_LENGTH) / 2, LANE_LENGTH / SOLID_SIZE, width, angle, WARN_COLOR, 0.14);
    layer.push(solid, x + (dx * filled) / 2, y + (dy * filled) / 2, filled / SOLID_SIZE, width, angle, WARN_COLOR, 0.28);
    const ox = -dy * half;
    const oy = dx * half;
    const ex = x + dx * LANE_LENGTH;
    const ey = y + dy * LANE_LENGTH;
    layer.segment(line, x + ox, y + oy, ex + ox, ey + oy, 3, WARN_COLOR, 0.95);
    layer.segment(line, x - ox, y - oy, ex - ox, ey - oy, 3, WARN_COLOR, 0.95);
    layer.segment(line, ex + ox, ey + oy, ex - ox, ey - oy, 3, WARN_COLOR, 0.95);
    const fx = x + dx * filled;
    const fy = y + dy * filled;
    layer.segment(line, fx + ox, fy + oy, fx - ox, fy - oy, 4, WARN_HOT, 1);
  }

  private circle(layer: Layer, x: number, y: number, radius: number, width: number, color: number, alpha: number): void {
    const n = Math.min(MAX_RING_SEGMENTS, Math.max(20, (radius / 6) | 0));
    let px = x + radius;
    let py = y;
    for (let i = 1; i <= n; i++) {
      const a = (i / n) * TAU;
      const nx = x + Math.cos(a) * radius;
      const ny = y + Math.sin(a) * radius;
      layer.segment(this.atlas.line, px, py, nx, ny, width, color, alpha);
      px = nx;
      py = ny;
    }
  }

  private drawRings(world: World, alpha: number): void {
    const { items, count } = world.rings;
    for (let i = 0; i < count; i++) {
      const r = items[i]!;
      if (r.dead) continue;
      const radius = r.prevRadius + (r.radius - r.prevRadius) * alpha;
      if (radius <= 1) continue;
      const fade = 1 - 0.65 * Math.min(1, radius / Math.max(1, r.maxRadius));
      this.circle(this.fx, r.x, r.y, radius, 4, RING_COLOR, 0.75 * fade);
    }
  }

  private drawBlades(world: World, alpha: number): void {
    const { items, count } = world.blades;
    const scale = BLADE_RADIUS / BASE.blade;
    for (let i = 0; i < count; i++) {
      const b = items[i]!;
      const x = b.px + (b.x - b.px) * alpha;
      const y = b.py + (b.y - b.py) * alpha;
      this.top.push(this.atlas.blade, x, y, scale, scale, b.angle + Math.PI / 2, WHITE, 1);
    }
  }

  private drawPlayer(world: World, alpha: number): void {
    if (world.status === 'lost') return;
    const p = world.player;
    const x = p.px + (p.x - p.px) * alpha;
    const y = p.py + (p.y - p.py) * alpha;
    const scale = p.radius / BASE.player;
    let opacity = 1;
    if (p.invuln > 0) opacity = this.flashEnabled ? 0.7 + 0.3 * Math.cos(this.clock * TAU * 5) : 0.75;
    const tint = this.flashEnabled && this.hurt > 0.4 ? bgr(0xff9a9a) : WHITE;
    // The halo keeps the player findable inside a crowd.
    this.top.push(this.atlas.halo, x, y, scale * 1.4, scale * 1.4, 0, WHITE, 0.9);
    this.top.push(this.atlas.player, x, y, scale * 1.15, scale * 1.15, Math.atan2(p.faceY, p.faceX), tint, opacity);
  }

  /** Above all weapon effects: enemy shots must stay visible. */
  private drawShots(world: World, alpha: number): void {
    const { items, count } = world.shots;
    for (let i = 0; i < count; i++) {
      const s = items[i]!;
      if (s.dead) continue;
      const x = s.px + (s.x - s.px) * alpha;
      const y = s.py + (s.y - s.py) * alpha;
      if (!this.visible(x, y, 40)) continue;
      const scale = (s.radius * 1.2) / BASE.shot;
      this.top.push(this.atlas.shot, x, y, scale, scale, 0, WHITE, 1);
    }
  }
}

export async function createRenderer(container: HTMLElement): Promise<Renderer> {
  const app = new Application();
  await app.init({
    preference: 'webgl',
    background: 0x03040a,
    antialias: true,
    autoDensity: true,
    resolution: window.devicePixelRatio || 1,
    width: container.clientWidth || window.innerWidth,
    height: container.clientHeight || window.innerHeight,
    // The game loop calls draw(); Pixi must not render on its own.
    autoStart: false,
  });
  app.canvas.style.display = 'block';
  container.appendChild(app.canvas);

  const renderer = new PixiRenderer(app);

  const resize = (): void => {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (width > 0 && height > 0) app.renderer.resize(width, height, window.devicePixelRatio || 1);
  };
  new ResizeObserver(resize).observe(container);
  // Also fires when only devicePixelRatio changes (zoom, moving between monitors).
  window.addEventListener('resize', resize);
  return renderer;
}
