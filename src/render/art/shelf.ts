/** Shelf packer for the canvas atlases: hands out cells left to right, then on a new row. */
const PAD = 4;

/** Returns the top left corner of the next w by h cell; throws `full` when the canvas has no room. */
export function createShelf(width: number, height: number, full: string): (w: number, h: number) => [number, number] {
  let shelfX = PAD;
  let shelfY = PAD;
  let shelfH = 0;
  return (w, h) => {
    if (shelfX + w + PAD > width) {
      shelfX = PAD;
      shelfY += shelfH + PAD;
      shelfH = 0;
    }
    if (shelfY + h + PAD > height) throw new Error(full);
    const x = shelfX;
    const y = shelfY;
    shelfX += w + PAD;
    shelfH = Math.max(shelfH, h);
    return [x, y];
  };
}
