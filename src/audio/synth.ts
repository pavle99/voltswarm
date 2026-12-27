/** One-shot building blocks. Nodes are collected once their source has stopped. */

/** What every sound builds with. `jitter` detunes each play a little. */
export interface Voice {
  ctx: AudioContext;
  out: AudioNode;
  buf: AudioBuffer;
  t: number;
  jitter: number;
  step: number;
  heavy: boolean;
}

/** Gain envelope: linear attack, then exponential fall to silence at t + duration. */
function envelope(
  ctx: AudioContext,
  out: AudioNode,
  t: number,
  duration: number,
  peak: number,
  attack: number,
): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(peak, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  gain.connect(out);
  return gain;
}

/** Oscillator sweeping f0 to f1, optionally through a lowpass. */
export function tone(
  ctx: AudioContext,
  out: AudioNode,
  wave: OscillatorType,
  f0: number,
  f1: number,
  t: number,
  duration: number,
  peak: number,
  attack = 0.004,
  lowpass = 0,
): void {
  const osc = ctx.createOscillator();
  osc.type = wave;
  osc.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(f1, t + duration);
  const gain = envelope(ctx, out, t, duration, peak, attack);
  if (lowpass > 0) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = lowpass;
    osc.connect(filter);
    filter.connect(gain);
  } else {
    osc.connect(gain);
  }
  osc.start(t);
  osc.stop(t + duration + 0.02);
}

/** Filtered burst from the shared noise buffer, filter sweeping f0 to f1. */
export function noise(
  ctx: AudioContext,
  out: AudioNode,
  buffer: AudioBuffer,
  type: BiquadFilterType,
  f0: number,
  f1: number,
  t: number,
  duration: number,
  peak: number,
  q = 1,
): void {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) filter.frequency.exponentialRampToValueAtTime(f1, t + duration);
  source.connect(filter);
  filter.connect(envelope(ctx, out, t, duration, peak, 0.002));
  source.start(t, Math.random() * buffer.duration);
  source.stop(t + duration + 0.02);
}
