import { DT } from './sim/constants.ts';

/** Never simulate more than this after a stall (e.g. a background tab). */
const MAX_FRAME = 0.1;

/**
 * Fixed-timestep accumulator: update() runs at 1/DT Hz, render() once per
 * animation frame with the fraction of a tick left over.
 */
export function startLoop(update: () => void, render: (alpha: number, frameDt: number) => void): void {
  let last = performance.now();
  let acc = 0;
  const frame = (now: number): void => {
    const frameDt = Math.min(Math.max((now - last) / 1000, 0), MAX_FRAME);
    last = now;
    acc += frameDt;
    while (acc >= DT) {
      update();
      acc -= DT;
    }
    render(acc / DT, frameDt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
