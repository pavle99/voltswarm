import { CanvasSource, Rectangle, Texture } from 'pixi.js';

/** Radius in atlas pixels of the shape inside each texture: particle scale = world radius / BASE. */
export const BASE = {
  enemy: 32,
  boss: 128,
  player: 40,
  gem: 16,
  shot: 20,
  blade: 32,
  spark: 8,
  disc: 120,
} as const;

/** Thickness in atlas pixels of the bright core of the `line` texture, and its drawn length. */
export const LINE_CORE = 6;
export const LINE_LENGTH = 64;
export const SOLID_SIZE = 16;

export interface EnemyTextures {
  normal: Texture;
  /** Hit flash. */
  flash: Texture;
  /** Hit flash with flashing disabled. */
  soft: Texture;
}

export interface Atlas {
  base: Texture;
  drifter: EnemyTextures;
  dart: EnemyTextures;
  bulwark: EnemyTextures;
  boss: EnemyTextures;
  player: Texture;
  halo: Texture;
  gem: Texture;
  gemBig: Texture;
  shot: Texture;
  blade: Texture;
  spark: Texture;
  line: Texture;
  solid: Texture;
  disc: Texture;
}

type Ctx = CanvasRenderingContext2D;
type Path = (ctx: Ctx, r: number) => void;

const SIZE = 1024;
const PAD = 4;

function polygon(ctx: Ctx, points: readonly number[], r: number): void {
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i]! * r;
    const y = points[i + 1]! * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function regular(sides: number, inner = 1, turn = 0): number[] {
  const points: number[] = [];
  const n = inner === 1 ? sides : sides * 2;
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2;
    const d = inner !== 1 && i % 2 === 1 ? inner : 1;
    points.push(Math.cos(a) * d, Math.sin(a) * d);
  }
  return points;
}

function glowShape(ctx: Ctx, path: Path, r: number, stroke: string, fill: string, width: number): void {
  path(ctx, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.strokeStyle = stroke;
  ctx.shadowColor = stroke;
  ctx.shadowBlur = r * 0.45;
  ctx.stroke();
  ctx.stroke();
  ctx.shadowBlur = 0;
}

function dot(ctx: Ctx, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

export function createAtlas(): Atlas {
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');

  const source = new CanvasSource({ resource: canvas, scaleMode: 'linear' });
  let shelfX = PAD;
  let shelfY = PAD;
  let shelfH = 0;

  /** Shelf packer; draw() gets the origin at the centre of the cell. */
  function bake(w: number, h: number, draw: (ctx: Ctx) => void): Texture {
    if (shelfX + w + PAD > SIZE) {
      shelfX = PAD;
      shelfY += shelfH + PAD;
      shelfH = 0;
    }
    if (shelfY + h + PAD > SIZE) throw new Error('texture atlas full');
    const x = shelfX;
    const y = shelfY;
    shelfX += w + PAD;
    shelfH = Math.max(shelfH, h);
    ctx!.save();
    ctx!.beginPath();
    ctx!.rect(x, y, w, h);
    ctx!.clip();
    ctx!.translate(x + w / 2, y + h / 2);
    draw(ctx!);
    ctx!.restore();
    return new Texture({ source, frame: new Rectangle(x, y, w, h) });
  }

  function enemy(cell: number, r: number, path: Path, color: string, dark: string, detail: (ctx: Ctx, color: string) => void): EnemyTextures {
    const make = (stroke: string, fill: string, inner: string): Texture =>
      bake(cell, cell, (c) => {
        glowShape(c, path, r, stroke, fill, r * 0.16);
        detail(c, inner);
      });
    return {
      normal: make(color, dark, color),
      flash: make('#ffffff', '#ffe9d6', '#ffffff'),
      soft: make('#ffd9bd', dark, '#ffd9bd'),
    };
  }

  const bossPoints = regular(10, 0.74);
  const boss = enemy(
    336,
    BASE.boss,
    (c, r) => polygon(c, bossPoints, r),
    '#ff2d5e',
    '#2a0614',
    (c, color) => {
      glowShape(c, (g, r) => polygon(g, regular(6), r), BASE.boss * 0.46, color, '#4a0a20', 8);
      glowShape(c, (g, r) => polygon(g, regular(3), r), BASE.boss * 0.24, '#ffb13d', '#ffb13d', 6);
    },
  );

  const hex = regular(6);
  const drifter = enemy(96, BASE.enemy, (c, r) => polygon(c, hex, r), '#ff6a3d', '#2b0d08', (c, color) =>
    dot(c, BASE.enemy * 0.26, color),
  );
  // Points along +x so rotation = heading.
  const arrow = [1.3, 0, -0.9, 0.85, -0.4, 0, -0.9, -0.85];
  const dart = enemy(112, BASE.enemy, (c, r) => polygon(c, arrow, r), '#ffc21f', '#2b1d02', () => {});
  const square = [0.9, 0.9, -0.9, 0.9, -0.9, -0.9, 0.9, -0.9];
  const bulwark = enemy(96, BASE.enemy, (c, r) => polygon(c, square, r), '#e8305a', '#300a18', (c, color) => {
    c.lineWidth = 5;
    c.strokeStyle = color;
    polygon(c, square, BASE.enemy * 0.5);
    c.stroke();
  });

  const player = bake(128, 128, (c) => {
    const r = BASE.player;
    glowShape(c, (g, rr) => polygon(g, regular(16), rr), r, '#35e6ff', '#062a36', 7);
    glowShape(c, (g, rr) => polygon(g, [0.95, 0, -0.5, 0.6, -0.18, 0, -0.5, -0.6], rr), r * 0.82, '#ffffff', '#ffffff', 3);
  });

  const halo = bake(160, 160, (c) => {
    const g = c.createRadialGradient(0, 0, 20, 0, 0, 80);
    g.addColorStop(0, 'rgba(90,230,255,0.45)');
    g.addColorStop(1, 'rgba(90,230,255,0)');
    c.fillStyle = g;
    c.fillRect(-80, -80, 160, 160);
  });

  const diamond = [0, -1.2, 0.85, 0, 0, 1.2, -0.85, 0];
  const gem = bake(56, 56, (c) => {
    glowShape(c, (g, r) => polygon(g, diamond, r), BASE.gem, '#8dff4a', '#2f9e22', 3);
  });
  const gemBig = bake(56, 56, (c) => {
    glowShape(c, (g, r) => polygon(g, diamond, r), BASE.gem, '#d8ff5c', '#62d62a', 4);
    polygon(c, diamond, BASE.gem * 0.4);
    c.fillStyle = '#ffffff';
    c.fill();
  });

  const shot = bake(72, 72, (c) => {
    c.shadowColor = '#ff3df0';
    c.shadowBlur = 14;
    dot(c, BASE.shot, '#ff3df0');
    c.shadowBlur = 0;
    dot(c, BASE.shot * 0.78, '#3a0030');
    dot(c, BASE.shot * 0.48, '#ffffff');
  });

  const blade = bake(112, 112, (c) => {
    glowShape(c, (g, r) => polygon(g, [1.25, 0, 0, 0.42, -1.25, 0, 0, -0.42], r), BASE.blade, '#5aa8ff', '#d6ecff', 4);
  });

  const spark = bake(32, 32, (c) => {
    c.shadowColor = '#ffffff';
    c.shadowBlur = 8;
    dot(c, BASE.spark, '#ffffff');
  });

  // Soft across y only, and framed inside its cell so stretched segments join without gaps.
  const lineCell = bake(LINE_LENGTH + 8, 32, (c) => {
    const g = c.createLinearGradient(0, -16, 0, 16);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.3, 'rgba(255,255,255,0.3)');
    g.addColorStop(0.5 - LINE_CORE / 64, 'rgba(255,255,255,1)');
    g.addColorStop(0.5 + LINE_CORE / 64, 'rgba(255,255,255,1)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.3)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(-LINE_LENGTH / 2 - 4, -16, LINE_LENGTH + 8, 32);
  });
  const line = new Texture({
    source,
    frame: new Rectangle(lineCell.frame.x + 4, lineCell.frame.y, LINE_LENGTH, 32),
  });

  const solidCell = bake(SOLID_SIZE + 8, SOLID_SIZE + 8, (c) => {
    c.fillStyle = '#ffffff';
    c.fillRect(-SOLID_SIZE / 2 - 4, -SOLID_SIZE / 2 - 4, SOLID_SIZE + 8, SOLID_SIZE + 8);
  });
  const solid = new Texture({
    source,
    frame: new Rectangle(solidCell.frame.x + 4, solidCell.frame.y + 4, SOLID_SIZE, SOLID_SIZE),
  });

  const disc = bake(248, 248, (c) => dot(c, BASE.disc, '#ffffff'));

  source.update();
  return {
    base: new Texture({ source }),
    drifter,
    dart,
    bulwark,
    boss,
    player,
    halo,
    gem,
    gemBig,
    shot,
    blade,
    spark,
    line,
    solid,
    disc,
  };
}
