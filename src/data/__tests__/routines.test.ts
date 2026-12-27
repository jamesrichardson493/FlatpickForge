import { describe, expect, it } from 'vitest';
import {
  ALL_LESSONS,
  ALL_MODULES,
  ALL_ROUTINES,
  CATEGORY_ORDER,
  getLessonById,
  getLessonsForModule,
  getNextLesson,
  getPrevLesson,
  pickNextLesson,
} from '../routines';
import { createEmptyProgress } from '../../utils/storage';
import { noteToMidi } from '../tabBuilder';

describe('Flatpick Forge 96 standalone single lessons', () => {
  it('flattens 24 module series × 4 into exactly 96 sequentially numbered unique lessons', () => {
    expect(ALL_ROUTINES).toHaveLength(24);
    expect(ALL_MODULES).toHaveLength(24);
    expect(ALL_LESSONS).toHaveLength(96);

    const ids = new Set(ALL_LESSONS.map((l) => l.id));
    expect(ids.size).toBe(96);

    ALL_LESSONS.forEach((lesson, idx) => {
      expect(lesson.lessonNumber).toBe(idx + 1);
      expect(lesson.measures.length).toBeGreaterThanOrEqual(2);
      expect(lesson.paretoCue.length).toBeGreaterThan(20);
      expect(lesson.recommendedDurationSec).toBeGreaterThan(0);
    });

    for (const cat of CATEGORY_ORDER) {
      const count = ALL_LESSONS.filter((l) => l.category === cat).length;
      expect(count).toBe(16);
    }
  });

  it('supports lookup, module grouping, prev/next navigation, and next-lesson picking', () => {
    const first = ALL_LESSONS[0];
    const second = ALL_LESSONS[1];
    const last = ALL_LESSONS[ALL_LESSONS.length - 1];

    expect(getLessonById(first.id)?.title).toBe(first.title);
    expect(getPrevLesson(first.id)).toBeUndefined();
    expect(getNextLesson(first.id)?.id).toBe(second.id);
    expect(getPrevLesson(second.id)?.id).toBe(first.id);
    expect(getNextLesson(last.id)).toBeUndefined();

    expect(getLessonsForModule('CP-01')).toHaveLength(4);

    const empty = createEmptyProgress();
    expect(pickNextLesson(empty).id).toBe(first.id);

    const withFirstDone = { ...empty, completedLessonIds: [first.id] };
    expect(pickNextLesson(withFirstDone).id).toBe(second.id);

    // When all 96 are mastered, cycle to least-recently practiced lesson
    const allDone = {
      ...empty,
      completedLessonIds: ALL_LESSONS.map((l) => l.id),
      sessions: [
        {
          id: 's1',
          lessonId: first.id,
          dateIso: '2026-12-27',
          timestamp: 999999,
          durationSec: 120,
          maxBpm: 96,
          completedFull: true,
        },
      ],
    };
    expect(pickNextLesson(allDone).id).toBe(second.id);
  });

  it('keeps source module BPM progressions valid (monotonic 1→4, 600s total per series)', () => {
    for (const routine of ALL_ROUTINES) {
      expect(routine.stages).toHaveLength(4);
      const totalSeconds = routine.stages.reduce((sum, st) => sum + st.durationSeconds, 0);
      expect(totalSeconds, `${routine.id} total seconds`).toBe(600);

      for (let i = 1; i < routine.stages.length; i++) {
        expect(
          routine.stages[i].targetBpm,
          `${routine.id} stage ${i + 1} BPM should be >= stage ${i}`
        ).toBeGreaterThanOrEqual(routine.stages[i - 1].targetBpm);
      }
    }
  });

  it('every lesson measure has exactly 8 eighth-note slots and valid notes', () => {
    for (const lesson of ALL_LESSONS) {
      for (const measure of lesson.measures) {
        expect(measure.chord.length).toBeGreaterThan(0);
        expect(measure.steps).toHaveLength(8);
        for (const step of measure.steps) {
          for (const note of step.notes) {
            expect(note.string).toBeGreaterThanOrEqual(1);
            expect(note.string).toBeLessThanOrEqual(6);
            expect(note.fret).toBeGreaterThanOrEqual(0);
            expect(note.fret).toBeLessThanOrEqual(15);
            const midi = noteToMidi(note.string, note.fret);
            expect(midi).toBeGreaterThanOrEqual(40);
            expect(midi).toBeLessThanOrEqual(79);
          }
        }
      }
    }
  });
});
