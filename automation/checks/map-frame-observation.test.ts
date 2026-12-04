import { expect, test } from 'bun:test';
import type { Locator } from '@playwright/test';
import { readMapFrame } from '../../tests/web-pc/fixtures/saved-attachments/revisions/d6ce8449858ad949/map';

const visibleFrame = {
  points: { ilyinka: { x: 200, y: 180 }, varvarka: { x: 220, y: 240 }, basil: { x: 110, y: 230 } },
  west: 37.61, east: 37.64, span: 0.03, z: 15, width: 800, height: 600, left: 0, top: 0,
};

for (const transientFirst of [false, true]) {
  test(`MAP-FRAME preserves the accepted observation across tile redraw (initial gap=${transientFirst})`, async () => {
    let reads = 0;
    const observations = [...(transientFirst ? [null] : []), visibleFrame, null];
    const map = { evaluate: async () => observations[reads++] ?? null } as unknown as Locator;
    expect(await readMapFrame(map)).toEqual(visibleFrame);
    expect(reads).toBe(transientFirst ? 2 : 1);
  });
}
