import { describe, expect, it } from 'vitest';
import {
  computeBeatFlash,
  computePendulumAngle,
  computeWeightPosition,
  formatTimeMMSS,
  PENDULUM_MAX_ANGLE_DEG,
  PENDULUM_TOTAL_SWEEP_DEG,
} from '../metronomeMath';

describe('150-degree pendulum metronome math', () => {
  it('defines an exact 150-degree sweep (-75° to +75°)', () => {
    expect(PENDULUM_MAX_ANGLE_DEG).toBe(75);
    expect(PENDULUM_TOTAL_SWEEP_DEG).toBe(150);
  });

  it('hits -75° on even beats, 0° on offbeats, and +75° on odd beats', () => {
    expect(computePendulumAngle(0)).toBeCloseTo(-75, 5);
    expect(computePendulumAngle(0.5)).toBeCloseTo(0, 5);
    expect(computePendulumAngle(1)).toBeCloseTo(75, 5);
    expect(computePendulumAngle(1.5)).toBeCloseTo(0, 5);
    expect(computePendulumAngle(2)).toBeCloseTo(-75, 5);
    expect(computePendulumAngle(3)).toBeCloseTo(75, 5);

    const sweep = computePendulumAngle(1) - computePendulumAngle(0);
    expect(sweep).toBeCloseTo(150, 5);
  });

  it('produces symmetric beat flash pulses at left, right, and center crossings', () => {
    const beatOne = computeBeatFlash(0.01);
    expect(beatOne.isBeatOne).toBe(true);
    expect(beatOne.leftIntensity).toBeGreaterThan(0.8);
    expect(beatOne.rightIntensity).toBe(0);

    const beatTwo = computeBeatFlash(1.01);
    expect(beatTwo.isBeatOne).toBe(false);
    expect(beatTwo.rightIntensity).toBeGreaterThan(0.8);
    expect(beatTwo.leftIntensity).toBe(0);

    const eighthAnd = computeBeatFlash(0.5);
    expect(eighthAnd.centerIntensity).toBeCloseTo(1, 3);
  });

  it('scales counterweight position monotonically from slow to fast BPM', () => {
    const slow = computeWeightPosition(60);
    const mid = computeWeightPosition(136);
    const fast = computeWeightPosition(210);

    expect(slow).toBeGreaterThanOrEqual(0.18);
    expect(mid).toBeGreaterThan(slow);
    expect(fast).toBeGreaterThan(mid);
    expect(fast).toBeLessThanOrEqual(0.76);
  });

  it('formats countdown timers as M:SS', () => {
    expect(formatTimeMMSS(600)).toBe('10:00');
    expect(formatTimeMMSS(125)).toBe('2:05');
    expect(formatTimeMMSS(0)).toBe('0:00');
    expect(formatTimeMMSS(-5)).toBe('0:00');
  });
});
