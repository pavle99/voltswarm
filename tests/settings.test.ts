import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SETTINGS, parseSettings } from '../src/settings.ts';

test('stored settings survive a round trip', () => {
  const stored = { shake: false, flash: false, numbers: false, bars: false, muted: true, stats: true, speed: 3, music: 0.35, sfx: 0 };
  assert.deepEqual(parseSettings(JSON.parse(JSON.stringify(stored))), stored);
});

test('nothing or nonsense stored gives the defaults', () => {
  for (const data of [null, undefined, 7, 'on', true, [], {}]) assert.deepEqual(parseSettings(data), DEFAULT_SETTINGS);
});

test('a junk field falls back alone', () => {
  const parsed = parseSettings({ shake: 'no', muted: 1, bars: false, speed: 4, music: '0.5', sfx: 0.5 });
  assert.deepEqual(parsed, { ...DEFAULT_SETTINGS, bars: false, sfx: 0.5 });
});

test('volumes are kept within range', () => {
  const parsed = parseSettings({ music: 3, sfx: -1 });
  assert.equal(parsed.music, 1);
  assert.equal(parsed.sfx, 0);
  assert.equal(parseSettings({ music: NaN }).music, 1);
});
