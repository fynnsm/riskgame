import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../src/core/balance.ts';
import { gaugeBand, litSegments } from '../../src/core/gauges.ts';
import { phaseSteps, startProject } from '../../src/core/project/project.ts';
import { PHASE_COUNT } from '../../src/content/project-schema.ts';
import { makeContent } from './project/fixtures.ts';

describe('gauge display (D-06)', () => {
  it('lights segments in proportion to the value', () => {
    expect(litSegments(100, 10)).toBe(10);
    expect(litSegments(76, 10)).toBe(8);
    expect(litSegments(41, 10)).toBe(4);
    expect(litSegments(18, 10)).toBe(2);
    expect(litSegments(50, 5)).toBe(3);
  });

  it('keeps one segment lit while anything is left, and none at zero', () => {
    expect(litSegments(1, 10)).toBe(1);
    expect(litSegments(4, 10)).toBe(1);
    expect(litSegments(0, 10)).toBe(0);
  });

  it('stays within the bar for values and counts out of range', () => {
    expect(litSegments(140, 10)).toBe(10);
    expect(litSegments(-5, 10)).toBe(0);
    expect(litSegments(60, 0)).toBe(0);
    expect(litSegments(60, -3)).toBe(0);
  });

  it('names the band of a value at its borders', () => {
    const { criticalBelow, comfortableFrom } = BALANCE.gauge;
    expect(gaugeBand(criticalBelow - 1)).toBe('low');
    expect(gaugeBand(criticalBelow)).toBe('mid');
    expect(gaugeBand(comfortableFrom - 1)).toBe('mid');
    expect(gaugeBand(comfortableFrom)).toBe('high');
    expect(gaugeBand(0)).toBe('low');
    expect(gaugeBand(100)).toBe('high');
  });
});

describe('phase steps (D-06)', () => {
  const save = startProject(makeContent(), 7);

  it('marks the first phase as the current one at the start', () => {
    expect(phaseSteps(save)).toEqual(['now', 'todo', 'todo', 'todo', 'todo']);
  });

  it('marks earlier phases as done', () => {
    expect(phaseSteps({ ...save, phaseNr: 3 })).toEqual(['done', 'done', 'now', 'todo', 'todo']);
  });

  it('marks every phase as done once the project is finished', () => {
    const steps = phaseSteps({ ...save, phaseNr: PHASE_COUNT + 1 });
    expect(steps).toHaveLength(PHASE_COUNT);
    expect(steps.every((step) => step === 'done')).toBe(true);
  });
});
