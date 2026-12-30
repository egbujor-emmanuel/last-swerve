import { expect, test } from 'vitest';
import { createCanyon, openSky } from '../../src/core/canyon';
import { nearest } from '../../src/ui/focus';

test('above the clouds the way ahead is straight, however long the jets fly', () => {
  const sky = openSky(createCanyon(7));
  const [x0, , z0] = sky.position(0, 0, 50);
  const [x1, y1, z1] = sky.position(90_000, 0, 50);
  expect(y1).toBe(50);
  expect(Math.hypot(x1 - x0, z1 - z0)).toBeCloseTo(90_000, 3);
  expect(sky.heading(0)).toBe(sky.heading(90_000));
});

test('a gamepad moves to the button in that direction, and stays when there is none', () => {
  const grid = [
    { x: 0, y: 0 },
    { x: 50, y: 0 },
    { x: 0, y: 50 },
    { x: 60, y: 55 },
  ];
  expect(nearest({ x: 0, y: 0 }, grid, 1, 0)).toBe(1);
  expect(nearest({ x: 0, y: 0 }, grid, 0, 1)).toBe(2);
  expect(nearest({ x: 50, y: 0 }, grid, 0, 1)).toBe(3);
  expect(nearest({ x: 0, y: 0 }, grid, -1, 0)).toBe(-1);
});
