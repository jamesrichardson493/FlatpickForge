import { describe, expect, it } from 'vitest';
import {
  computeUpdatedStreak,
  createEmptyProgress,
  DEFAULT_PREFERENCES,
  exportProgressJson,
  importAndMergeProgressJson,
  importProgressJson,
  mergeProgress,
  recordLessonSession,
  toggleFavoriteLesson,
  toggleLessonCompleted,
  updateLessonPersonalBest,
} from '../storage';

describe('single-lesson progress storage helpers', () => {
  it('only raises personal best BPM per lesson', () => {
    let p = createEmptyProgress();
    p = updateLessonPersonalBest(p, 'CP-01-S1', 96);
    expect(p.personalBests['CP-01-S1']).toBe(96);

    p = updateLessonPersonalBest(p, 'CP-01-S1', 88);
    expect(p.personalBests['CP-01-S1']).toBe(96);

    p = updateLessonPersonalBest(p, 'CP-01-S1', 108);
    expect(p.personalBests['CP-01-S1']).toBe(108);
  });

  it('toggles single-lesson completion on and off and updates streak on check-off', () => {
    let p = createEmptyProgress();
    p = toggleLessonCompleted(p, 'CP-01-S1', new Date('2026-12-26T10:00:00'));
    expect(p.completedLessonIds).toEqual(['CP-01-S1']);
    expect(p.streakDays).toBe(1);
    expect(p.lastPracticeDate).toBe('2026-12-26');

    // Uncheck leaves streak intact and removes lesson id
    p = toggleLessonCompleted(p, 'CP-01-S1', new Date('2026-12-26T11:00:00'));
    expect(p.completedLessonIds).toEqual([]);
    expect(p.streakDays).toBe(1);

    // Next day check-off increments streak
    p = toggleLessonCompleted(p, 'CP-01-S2', new Date('2026-12-27T09:00:00'));
    expect(p.completedLessonIds).toEqual(['CP-01-S2']);
    expect(p.streakDays).toBe(2);
  });

  it('toggles favorite single lessons cleanly', () => {
    let p = createEmptyProgress();
    p = toggleFavoriteLesson(p, 'FP-01-S2');
    expect(p.favoriteLessonIds).toEqual(['FP-01-S2']);

    p = toggleFavoriteLesson(p, 'FP-01-S2');
    expect(p.favoriteLessonIds).toEqual([]);
  });

  it('records sessions, deduplicates completions, and updates streaks', () => {
    let p = createEmptyProgress();
    p = recordLessonSession(p, {
      lessonId: 'CP-01-S1',
      durationSec: 180,
      maxBpm: 96,
      markCompleted: true,
      now: new Date('2026-12-24T10:00:00'),
    });
    expect(p.completedLessonIds).toEqual(['CP-01-S1']);
    expect(p.totalPracticeSec).toBe(180);
    expect(p.streakDays).toBe(1);

    // Same day duplicate completion
    p = recordLessonSession(p, {
      lessonId: 'CP-01-S1',
      durationSec: 120,
      maxBpm: 104,
      markCompleted: true,
      now: new Date('2026-12-24T18:00:00'),
    });
    expect(p.completedLessonIds).toEqual(['CP-01-S1']);
    expect(p.personalBests['CP-01-S1']).toBe(104);
    expect(p.totalPracticeSec).toBe(300);
    expect(p.streakDays).toBe(1);

    // Partial practice without marking completed
    p = recordLessonSession(p, {
      lessonId: 'CP-01-S2',
      durationSec: 60,
      maxBpm: 112,
      markCompleted: false,
      now: new Date('2026-12-25T10:00:00'),
    });
    expect(p.completedLessonIds).toEqual(['CP-01-S1']);
    expect(p.streakDays).toBe(2);
    expect(p.personalBests['CP-01-S2']).toBe(112);
  });

  it('migrates legacy routine-level and FlatpickForge v1 backups cleanly without re-expanding empty arrays', () => {
    const migratedFromRoutine = mergeProgress({
      completedRoutineIds: ['CP-01'],
      favoriteRoutineIds: ['FP-01'],
      sessions: [
        {
          id: 'old-1',
          routineId: 'CP-01',
          dateIso: '2026-12-25',
          timestamp: 1234,
          durationSec: 600,
          maxBpm: 132,
          completedFull: true,
        },
      ],
    });
    expect(migratedFromRoutine.completedLessonIds).toEqual([
      'CP-01-S1',
      'CP-01-S2',
      'CP-01-S3',
      'CP-01-S4',
    ]);
    expect(migratedFromRoutine.favoriteLessonIds).toEqual(['FP-01-S1']);
    expect(migratedFromRoutine.sessions[0].lessonId).toBe('CP-01-S1');

    // Legacy FlatpickForge v1 shape (favorites, sessions[].completedAt/durationSeconds/peakBpm/rating, personalBests, preferences)
    const migratedV1 = mergeProgress({
      favorites: ['BV-01'],
      personalBests: { 'BV-01': 156 },
      preferences: { ...DEFAULT_PREFERENCES, pickingStyle: 'economy', metronomeSound: 'bluegrass-chop' },
      sessions: [
        {
          id: 'legacy-v1',
          routineId: 'BV-01',
          completedAt: '2026-12-25T15:00:00Z',
          durationSeconds: 600,
          peakBpm: 156,
          rating: 'clean',
        },
      ],
    });
    expect(migratedV1.completedLessonIds).toEqual([
      'BV-01-S1',
      'BV-01-S2',
      'BV-01-S3',
      'BV-01-S4',
    ]);
    expect(migratedV1.favoriteLessonIds).toEqual(['BV-01-S1']);
    expect(migratedV1.personalBests['BV-01-S4']).toBe(156);
    expect(migratedV1.totalPracticeSec).toBe(600);
    expect(migratedV1.sessions[0].lessonId).toBe('BV-01-S1');
    expect(migratedV1.sessions[0].maxBpm).toBe(156);
    expect(migratedV1.sessions[0].completedFull).toBe(true);
    expect(migratedV1.preferences.pickingStyle).toBe('economy');
    expect(migratedV1.preferences.metronomeSound).toBe('bluegrass-chop');

    // Empty completedLessonIds array must NOT re-trigger legacy expansion
    const uncheckedAll = mergeProgress({
      completedLessonIds: [],
      completedRoutineIds: ['CP-01'],
      sessions: [
        {
          id: 'old-2',
          routineId: 'BV-01',
          completedAt: '2026-12-25T15:00:00Z',
          durationSeconds: 600,
          peakBpm: 156,
          rating: 'clean',
        },
      ],
    });
    expect(uncheckedAll.completedLessonIds).toEqual([]);
  });

  it('resets streak after a missed day', () => {
    expect(computeUpdatedStreak('2026-12-20', 5, '2026-12-25')).toBe(1);
    expect(computeUpdatedStreak('2026-12-24', 5, '2026-12-25')).toBe(6);
  });

  it('round-trips JSON export and import', () => {
    let p = createEmptyProgress();
    p = updateLessonPersonalBest(p, 'PR-04-S3', 188);
    p = toggleFavoriteLesson(p, 'PR-04-S3');
    p = toggleLessonCompleted(p, 'PR-04-S3', new Date('2026-12-27T10:00:00'));
    const json = exportProgressJson(p);
    const restored = importProgressJson(json);
    expect(restored).toEqual(p);
  });

  it('smart-merges disjoint device backups idempotently, preserves local prefs, and unwraps unified Hub bundles', () => {
    let deviceA = createEmptyProgress();
    deviceA = {
      ...deviceA,
      preferences: { ...DEFAULT_PREFERENCES, pickingStyle: 'economy' },
    };
    deviceA = recordLessonSession(deviceA, {
      lessonId: 'CP-01-S1',
      durationSec: 180,
      maxBpm: 120,
      markCompleted: true,
      now: new Date('2026-12-26T10:00:00'),
    });

    let deviceB = createEmptyProgress();
    deviceB = updateLessonPersonalBest(deviceB, 'CP-01-S1', 140);
    deviceB = toggleFavoriteLesson(deviceB, 'FP-01-S1');
    deviceB = recordLessonSession(deviceB, {
      lessonId: 'FP-01-S1',
      durationSec: 240,
      maxBpm: 152,
      markCompleted: true,
      now: new Date('2026-12-27T10:00:00'),
    });

    const exportedB = exportProgressJson(deviceB);
    expect(JSON.parse(exportedB).appId).toBe('flatpickforge');

    const mergedOnce = importAndMergeProgressJson(deviceA, exportedB);
    expect(mergedOnce.completedLessonIds).toEqual(['CP-01-S1', 'FP-01-S1']);
    expect(mergedOnce.favoriteLessonIds).toEqual(['FP-01-S1']);
    expect(mergedOnce.personalBests['CP-01-S1']).toBe(140);
    expect(mergedOnce.totalPracticeSec).toBe(420);
    expect(mergedOnce.sessions).toHaveLength(2);
    expect(mergedOnce.preferences.pickingStyle).toBe('economy');
    expect(mergedOnce.streakDays).toBe(2);

    // Idempotent re-import
    const mergedTwice = importAndMergeProgressJson(mergedOnce, exportedB);
    expect(mergedTwice.totalPracticeSec).toBe(420);
    expect(mergedTwice.sessions).toHaveLength(2);

    // Unwraps unified Hub bundle
    const hubBundle = JSON.stringify({
      bundleType: 'guitar-practice-hub-backup',
      version: 1,
      apps: {
        flatpickforge: {
          completedLessonIds: ['BV-01-S1'],
          favoriteLessonIds: [],
          personalBests: { 'BV-01-S1': 160 },
          totalPracticeSec: 60,
          sessions: [],
          streakDays: 1,
          lastPracticeDate: '2026-12-28',
        },
      },
    });
    const fromBundle = importAndMergeProgressJson(mergedTwice, hubBundle);
    expect(fromBundle.completedLessonIds).toEqual(['CP-01-S1', 'FP-01-S1', 'BV-01-S1']);
    expect(fromBundle.streakDays).toBe(3);
  });
});
