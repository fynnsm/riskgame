import type { SiteSlot } from '../scene.ts';

/**
 * P-75: lays groups of places round the building. The places of a group stand side by side,
 * a gap separates two groups, and neighbours alternate between the inner and the outer ring
 * so that their pins do not cover each other. The first group starts at the front of the
 * site and the groups follow clockwise. Returns one slot per place, group by group.
 */
export function ringSlots(groupSizes: readonly number[]): SiteSlot[][] {
  const groups = groupSizes.filter((size) => size > 0).length;
  const places = groupSizes.reduce((sum, size) => sum + Math.max(0, size), 0);
  if (places === 0) return groupSizes.map(() => []);
  // A gap counts as half a place: enough to read the groups apart, not enough to waste room.
  const GAP = 0.5;
  const step = (Math.PI * 2) / (places + groups * GAP);
  let cursor = 0;
  let index = 0;
  return groupSizes.map((size) => {
    const slots: SiteSlot[] = [];
    for (let i = 0; i < size; i++) {
      slots.push({ angle: (cursor + 0.5) * step, ring: index % 2 === 0 ? 0 : 1 });
      cursor += 1;
      index += 1;
    }
    if (size > 0) cursor += GAP;
    return slots;
  });
}
