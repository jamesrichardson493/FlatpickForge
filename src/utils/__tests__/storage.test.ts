import { describe, expect, it } from 'vitest';
import {
  computeStreakDays,
  createEmptyProgress,
  getParetoRecommendation,
  recordSession,
} from '../storage';
import { ALL_ROUTINES } from '../../data/routines';

describe('storage, streak, personal bests, and Pareto recommendation', () => {
  it('updates Personal Best only on clean or mostly-clean sessions', () => {
    let p = createEmptyProgress();
    p = recordSession(p, {
      id: '1',
      routineId: 'CP-01',
      completedAt: '2026-12-25T10:00:00Z',
      durationSeconds: 600,
      peakBpm: 140,
      tempoOffset: 0,
      rating: 'needs-work',
    });
    expect(p.personalBests['CP-01']).toBeUndefined();

    p = recordSession(p, {
      id: '2',
      routineId: 'CP-01',
      completedAt: '2026-12-25T11:00:00Z',
      durationSeconds: 600,
      peakBpm: 132,
      tempoOffset: 0,
      rating: 'clean',
    });
    expect(p.personalBests['CP-01']).toBe(132);

    p = recordSession(p, {
      id: '3',
      routineId: 'CP-01',
      completedAt: '2026-12-25T12:00:00Z',
      durationSeconds: 600,
      peakBpm: 146,
      tempoOffset: 10,
      rating: 'mostly-clean',
    });
    expect(p.personalBests['CP-01']).toBe(146);
  });

  it('computes consecutive daily streaks accurately', () => {
    const ref = new Date(2026, 11, 25, 18, 0, 0);
    const sessions = [
      {
        id: '1',
        routineId: 'CP-01',
        completedAt: new Date(2026, 11, 25, 9, 0, 0).toISOString(),
        durationSeconds: 600,
        peakBpm: 132,
        tempoOffset: 0,
        rating: 'clean' as const,
      },
      {
        id: '2',
        routineId: 'FP-01',
        completedAt: new Date(2026, 11, 24, 9, 0, 0).toISOString(),
        durationSeconds: 600,
        peakBpm: 156,
        tempoOffset: 0,
        rating: 'clean' as const,
      },
      {
        id: '3',
        routineId: 'BV-01',
        completedAt: new Date(2026, 11, 23, 9, 0, 0).toISOString(),
        durationSeconds: 600,
        peakBpm: 156,
        tempoOffset: 0,
        rating: 'clean' as const,
      },
      // Gap on Dec 22
      {
        id: '4',
        routineId: 'RL-01',
        completedAt: new Date(2026, 11, 21, 9, 0, 0).toISOString(),
        durationSeconds: 600,
        peakBpm: 148,
        tempoOffset: 0,
        rating: 'clean' as const,
      },
    ];
    expect(computeStreakDays(sessions, ref)).toBe(3);
  });

  it('recommends CP-01 on day 1 and avoids repeating the most recent routine', () => {
    const empty = createEmptyProgress();
    const firstRec = getParetoRecommendation(ALL_ROUTINES, empty);
    expect(firstRec.routine.id).toBe('CP-01');

    const afterOne = recordSession(empty, {
      id: '1',
      routineId: 'CP-01',
      completedAt: new Date().toISOString(),
      durationSeconds: 600,
      peakBpm: 132,
      tempoOffset: 0,
      rating: 'clean',
    });
    const secondRec = getParetoRecommendation(ALL_ROUTINES, afterOne);
    expect(secondRec.routine.id).not.toBe('CP-01');
    expect(secondRec.routine.category).not.toBe('crosspicking');
  });
});
