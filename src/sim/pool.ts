/**
 * Fixed-capacity object pool. Live objects are items[0..count).
 * release() swaps with the last live object, so iterate backwards when releasing.
 */
export class Pool<T> {
  readonly items: T[];
  count = 0;

  constructor(capacity: number, factory: () => T) {
    this.items = Array.from({ length: capacity }, factory);
  }

  /** Returns a recycled object (caller must reset every field), or null when full. */
  acquire(): T | null {
    if (this.count >= this.items.length) return null;
    return this.items[this.count++]!;
  }

  release(index: number): void {
    const last = --this.count;
    const freed = this.items[index]!;
    this.items[index] = this.items[last]!;
    this.items[last] = freed;
  }

  clear(): void {
    this.count = 0;
  }
}
