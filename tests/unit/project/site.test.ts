import { describe, expect, it } from 'vitest';
import { ringSlots } from '../../../src/core/project/site.ts';

describe('places round the building (P-75)', () => {
  it('gives every place of every group a slot, clockwise and without two on one spot', () => {
    const slots = ringSlots([3, 2, 4]);
    expect(slots.map((group) => group.length)).toEqual([3, 2, 4]);
    const angles = slots.flat().map((slot) => slot.angle);
    expect([...angles].sort((a, b) => a - b)).toEqual(angles);
    expect(new Set(angles).size).toBe(9);
    expect(Math.min(...angles)).toBeGreaterThan(0);
    expect(Math.max(...angles)).toBeLessThan(Math.PI * 2);
  });

  it('alternates the rings, so that neighbours do not cover each other', () => {
    const rings = ringSlots([2, 3])
      .flat()
      .map((slot) => slot.ring);
    expect(rings).toEqual([0, 1, 0, 1, 0]);
  });

  it('leaves a wider gap between two groups than between two places of one group', () => {
    const [first = [], second = []] = ringSlots([2, 2]);
    const within = (first[1]?.angle ?? 0) - (first[0]?.angle ?? 0);
    const between = (second[0]?.angle ?? 0) - (first[1]?.angle ?? 0);
    expect(between).toBeGreaterThan(within);
  });

  it('copes with empty groups and with no place at all', () => {
    expect(ringSlots([0, 2, 0]).map((group) => group.length)).toEqual([0, 2, 0]);
    expect(ringSlots([0, 0])).toEqual([[], []]);
    expect(ringSlots([])).toEqual([]);
  });
});
