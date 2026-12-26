import { describe, expect, it } from 'vitest';
import { ALL_ROUTINES, CATEGORY_ORDER } from '../routines';
import { noteToMidi } from '../tabBuilder';

describe('Flatpick Forge routines library', () => {
  it('contains exactly 24 unique high-signal routines covering all 6 categories', () => {
    expect(ALL_ROUTINES).toHaveLength(24);
    const ids = new Set(ALL_ROUTINES.map((r) => r.id));
    expect(ids.size).toBe(24);

    for (const cat of CATEGORY_ORDER) {
      const count = ALL_ROUTINES.filter((r) => r.category === cat).length;
      expect(count).toBeGreaterThanOrEqual(4);
    }
  });

  it('every routine has 4 progressive stages totaling exactly 600 seconds (10:00)', () => {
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

  it('every exercise measure has exactly 8 eighth-note slots and valid notes', () => {
    for (const routine of ALL_ROUTINES) {
      for (const stage of routine.stages) {
        expect(stage.measures.length, `${routine.id} S${stage.stageNumber}`).toBeGreaterThanOrEqual(2);
        for (const measure of stage.measures) {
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
    }
  });
});
