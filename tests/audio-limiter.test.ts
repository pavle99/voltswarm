import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Combo, streakNote, VoiceLimiter, type SoundRule } from '../src/audio/limiter.ts';
import { SFX, SFX_RULES } from '../src/audio/sfx-rules.ts';

const rule = (priority: 0 | 1 | 2, interval = 0, duration = 1): SoundRule => ({
  priority,
  interval,
  duration,
});

test('enforces the minimum interval per sound', () => {
  const l = new VoiceLimiter([rule(0, 0.1), rule(0, 0.1)], 8, 0, 0);
  assert.equal(l.tryPlay(0, 0), true);
  assert.equal(l.tryPlay(0, 0.05), false);
  assert.equal(l.tryPlay(1, 0.05), true);
  assert.equal(l.tryPlay(0, 0.1), true);
});

test('caps voices and frees them when they end', () => {
  const l = new VoiceLimiter([rule(2, 0, 0.5)], 3, 0, 0);
  for (let i = 0; i < 3; i++) assert.equal(l.tryPlay(0, 0), true);
  assert.equal(l.tryPlay(0, 0.4), false);
  assert.equal(l.activeCount(0.4), 3);
  assert.equal(l.tryPlay(0, 0.5), true);
  assert.equal(l.activeCount(0.5), 1);
});

test('spam cannot starve important or critical sounds', () => {
  const l = new VoiceLimiter([rule(0), rule(1), rule(2)], 10, 4, 2);
  let played = 0;
  for (let i = 0; i < 500; i++) if (l.tryPlay(0, 0)) played++;
  assert.equal(played, 6);
  assert.equal(l.tryPlay(1, 0), true);
  assert.equal(l.tryPlay(1, 0), true);
  assert.equal(l.tryPlay(1, 0), false);
  assert.equal(l.tryPlay(2, 0), true);
  assert.equal(l.tryPlay(2, 0), true);
  assert.equal(l.tryPlay(2, 0), false);
});

test('a rejected play does not restart the interval', () => {
  const l = new VoiceLimiter([rule(0, 1, 5), rule(0, 0, 0.5)], 1, 0, 0);
  assert.equal(l.tryPlay(1, 0), true);
  assert.equal(l.tryPlay(0, 0.2), false);
  assert.equal(l.tryPlay(0, 0.6), true);
});

test('reset and unknown ids', () => {
  const l = new VoiceLimiter([rule(0, 10, 10)], 1, 0, 0);
  assert.equal(l.tryPlay(7, 0), false);
  assert.equal(l.tryPlay(0, 0), true);
  l.reset();
  assert.equal(l.tryPlay(0, 0), true);
});

test('combo climbs while quick, clamps, then resets', () => {
  const c = new Combo(0.3, 2);
  assert.equal(c.next(0), 0);
  assert.equal(c.next(0.1), 1);
  assert.equal(c.next(0.2), 2);
  assert.equal(c.next(0.3), 2);
  assert.equal(c.next(1), 0);
});

test('hits and kills cannot starve drop and collect sounds', () => {
  const l = new VoiceLimiter(SFX_RULES, 24, 8, 3);
  // Spam every priority 0 sound, far past the voice cap.
  for (let now = 0; now <= 2; now += 0.01) {
    for (let id = 0; id < SFX_RULES.length; id++) {
      if (SFX_RULES[id]!.priority === 0) l.tryPlay(id, now);
    }
  }
  const important = [
    SFX.drop,
    SFX.collectHeal,
    SFX.collectMagnet,
    SFX.collectSurge,
    SFX.collectBomb,
    SFX.collectStasis,
  ];
  for (const id of important) assert.equal(l.tryPlay(id, 2), true, `sound ${id}`);
});

test('a long pickup streak ripples below the top note', () => {
  assert.equal(streakNote(0, 10), 0);
  assert.equal(streakNote(10, 10), 10);
  const long = Array.from({ length: 60 }, (_, i) => streakNote(11 + i, 10));
  assert.ok(long.every((n) => n >= 0 && n < 10));
  assert.ok(new Set(long).size > 2);
});
