export type Ctx = CanvasRenderingContext2D;
export type Path = (ctx: Ctx, r: number) => void;

export function polygon(ctx: Ctx, points: readonly number[], r: number): void {
  ctx.beginPath();
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i] * r;
    const y = points[i + 1] * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export function regular(sides: number, inner = 1, turn = 0): number[] {
  const points: number[] = [];
  const n = inner === 1 ? sides : sides * 2;
  for (let i = 0; i < n; i++) {
    const a = turn + (i / n) * Math.PI * 2;
    const d = inner !== 1 && i % 2 === 1 ? inner : 1;
    points.push(Math.cos(a) * d, Math.sin(a) * d);
  }
  return points;
}

export function glowShape(ctx: Ctx, path: Path, r: number, stroke: string, fill: string, width: number): void {
  path(ctx, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineJoin = "round";
  ctx.lineWidth = width;
  ctx.strokeStyle = stroke;
  ctx.shadowColor = stroke;
  ctx.shadowBlur = r * 0.45;
  ctx.stroke();
  ctx.stroke();
  ctx.shadowBlur = 0;
}

export function dot(ctx: Ctx, r: number, color: string): void {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
}

/** `count` dots evenly round the centre, `r * spread` out from it. */
export function dotRing(ctx: Ctx, count: number, r: number, spread: number, size: number, color: string): void {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    ctx.save();
    ctx.translate(Math.cos(a) * r * spread, Math.sin(a) * r * spread);
    dot(ctx, size, color);
    ctx.restore();
  }
}

export function strokePath(c: Ctx, points: readonly number[], r: number, color: string, width: number): void {
  polygon(c, points, r);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

export function fillPoly(c: Ctx, points: readonly number[], r: number, color: string): void {
  polygon(c, points, r);
  c.fillStyle = color;
  c.fill();
}
