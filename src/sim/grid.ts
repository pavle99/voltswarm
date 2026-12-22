/**
 * Uniform grid over a square area, rebuilt every tick. Stores item indexes as
 * per-cell linked lists in typed arrays, so it allocates nothing after creation.
 * Positions outside the area are clamped into the edge cells.
 */
export class SpatialGrid {
  private readonly half: number;
  private readonly cell: number;
  private readonly cols: number;
  private readonly head: Int32Array;
  private readonly next: Int32Array;
  /** Indexes found by the last query(). */
  readonly found: Int32Array;

  constructor(half: number, cell: number, capacity: number) {
    this.half = half;
    this.cell = cell;
    this.cols = Math.ceil((half * 2) / cell);
    this.head = new Int32Array(this.cols * this.cols).fill(-1);
    this.next = new Int32Array(capacity);
    this.found = new Int32Array(capacity);
  }

  clear(): void {
    this.head.fill(-1);
  }

  private coord(v: number): number {
    const c = Math.floor((v + this.half) / this.cell);
    return c < 0 ? 0 : c >= this.cols ? this.cols - 1 : c;
  }

  insert(index: number, x: number, y: number): void {
    const k = this.coord(y) * this.cols + this.coord(x);
    this.next[index] = this.head[k]!;
    this.head[k] = index;
  }

  /**
   * Collects indexes in every cell touching the circle into `found` and returns
   * how many. These are candidates: the caller still does the distance check.
   */
  query(x: number, y: number, radius: number): number {
    const x0 = this.coord(x - radius);
    const x1 = this.coord(x + radius);
    const y0 = this.coord(y - radius);
    const y1 = this.coord(y + radius);
    let n = 0;
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        for (let i = this.head[cy * this.cols + cx]!; i >= 0; i = this.next[i]!) {
          this.found[n++] = i;
        }
      }
    }
    return n;
  }
}
