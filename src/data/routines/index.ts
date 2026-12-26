import type { CategoryMeta, DifficultyTier, Routine, RoutineCategory, TierMeta } from '../../types/practice';
import { CROSSPICKING_ROUTINES } from './crosspicking';
import { FLATPICKING_ROUTINES } from './flatpicking';
import { VOCABULARY_ROUTINES } from './vocabulary';
import { FIDDLE_TUNE_ROUTINES } from './fiddleTunes';
import { RHYTHM_LEAD_ROUTINES } from './rhythmLead';
import { PRECISION_ROUTINES } from './precision';

export const ALL_ROUTINES: Routine[] = [
  ...CROSSPICKING_ROUTINES,
  ...FLATPICKING_ROUTINES,
  ...VOCABULARY_ROUTINES,
  ...FIDDLE_TUNE_ROUTINES,
  ...RHYTHM_LEAD_ROUTINES,
  ...PRECISION_ROUTINES,
];

export const CATEGORY_META: Record<RoutineCategory, CategoryMeta> = {
  crosspicking: {
    id: 'crosspicking',
    label: 'Crosspicking',
    shortLabel: 'Crosspick',
    description: '3-string rolling patterns, chord-melody separation, and economy vs strict picking.',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    dotColor: '#f59e0b',
  },
  flatpicking: {
    id: 'flatpicking',
    label: 'Flatpicking Speed',
    shortLabel: 'Speed',
    description: 'Pareto speed bursts, USX string-crossing mechanics, and fiddle scale cascades.',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    dotColor: '#fb923c',
  },
  vocabulary: {
    id: 'vocabulary',
    label: 'Bluegrass Vocabulary',
    shortLabel: 'Vocab',
    description: 'G-runs, chromatic enclosures, crisp slurs, and floating open-string licks.',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    dotColor: '#34d399',
  },
  'fiddle-tunes': {
    id: 'fiddle-tunes',
    label: 'Fiddle-Tune DNA',
    shortLabel: 'Fiddle',
    description: 'High-leverage licks across G Mixolydian, D, C, and modal minor jam keys.',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    dotColor: '#38bdf8',
  },
  'rhythm-lead': {
    id: 'rhythm-lead',
    label: 'Rhythm & Lead Blend',
    shortLabel: 'Rhythm',
    description: 'Boom-chuck pocket, bass walks, fill-in licks, kickoffs, and tag endings.',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    dotColor: '#a78bfa',
  },
  precision: {
    id: 'precision',
    label: 'Precision & Dynamics',
    shortLabel: 'Precision',
    description: 'String skipping, dynamic ghosting, polymetric 3-over-4 motifs, and the gauntlet.',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    dotColor: '#fb7185',
  },
};

export const CATEGORY_ORDER: RoutineCategory[] = [
  'crosspicking',
  'flatpicking',
  'vocabulary',
  'fiddle-tunes',
  'rhythm-lead',
  'precision',
];

export const TIER_META: Record<DifficultyTier, TierMeta> = {
  1: {
    tier: 1,
    label: 'Intermediate+',
    shortLabel: 'Tier 1',
    description: 'Clean mechanics & foundational speed ramps (96–156 BPM)',
    colorClass: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10',
  },
  2: {
    tier: 2,
    label: 'Driving Jam',
    shortLabel: 'Tier 2',
    description: 'Circle-ready tempo, dynamics, and fluid key shifts (104–166 BPM)',
    colorClass: 'text-sky-300 border-sky-500/30 bg-sky-500/10',
  },
  3: {
    tier: 3,
    label: 'Bluegrass Burner',
    shortLabel: 'Tier 3',
    description: 'Fast string-crossing, polymetrics, and floating lines (112–176 BPM)',
    colorClass: 'text-amber-300 border-amber-500/30 bg-amber-500/10',
  },
  4: {
    tier: 4,
    label: 'Master Precision',
    shortLabel: 'Tier 4',
    description: 'Festival velocity, endurance, and high-pressure tags (132–204 BPM)',
    colorClass: 'text-rose-300 border-rose-500/30 bg-rose-500/10',
  },
};

export function getRoutineById(id: string): Routine | undefined {
  return ALL_ROUTINES.find((r) => r.id === id);
}
