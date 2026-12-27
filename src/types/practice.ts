export type RoutineCategory =
  | 'crosspicking'
  | 'flatpicking'
  | 'vocabulary'
  | 'fiddle-tunes'
  | 'rhythm-lead'
  | 'precision';

export type DifficultyTier = 1 | 2 | 3 | 4;

export type PickStroke = 'D' | 'U' | 'H' | 'P' | 'S';

export type PickingStyle = 'strict' | 'economy';

export type MetronomeSound = 'woodblock' | 'rimclick' | 'bluegrass-chop' | 'muted';

export type AutoRampConfig = {
  enabled: boolean;
  bpmStep: 2 | 4;
  everyBars: 4 | 8;
};

export interface FretNote {
  string: 1 | 2 | 3 | 4 | 5 | 6;
  fret: number;
}

export interface TabStep {
  notes: FretNote[];
  pick?: PickStroke;
  economyPick?: PickStroke;
  accent?: boolean;
  isHold?: boolean;
  isRest?: boolean;
}

export interface Measure {
  chord: string;
  steps: TabStep[];
}

export type StagePhaseLabel =
  | 'Ignition & Tone'
  | 'Core Mechanics'
  | 'Speed Push'
  | 'Musical Integration';

export interface RoutineStage {
  stageNumber: 1 | 2 | 3 | 4;
  phaseLabel: StagePhaseLabel;
  title: string;
  durationSeconds: 120 | 150 | 180 | 150;
  targetBpm: number;
  suggestedAutoRamp: boolean;
  paretoCue: string;
  focusGoal: string;
  supportsEconomyPicking: boolean;
  measures: Measure[];
}

/**
 * Authoring/grouping container for a 4-part module series (24 series × 4 = 96 standalone lessons).
 */
export interface Routine {
  id: string;
  title: string;
  subtitle: string;
  category: RoutineCategory;
  tier: DifficultyTier;
  key: string;
  capoNote: string;
  paretoWhy: string;
  tags: string[];
  stages: [RoutineStage, RoutineStage, RoutineStage, RoutineStage];
}

/**
 * Standalone single-topic lesson — one focused screen, independently checkable as mastered.
 */
export interface FlatpickLesson {
  id: string; // e.g. 'CP-01-S1'
  lessonNumber: number; // 1..96
  moduleId: string; // e.g. 'CP-01'
  moduleTitle: string;
  moduleSubtitle: string;
  partNumber: 1 | 2 | 3 | 4;
  phaseLabel: StagePhaseLabel;
  category: RoutineCategory;
  tier: DifficultyTier;
  difficulty: 1 | 2 | 3 | 4;
  title: string;
  keyCenter: string;
  capoNote: string;
  paretoWhy: string;
  targetBpm: number;
  recommendedDurationSec: number;
  suggestedAutoRamp: boolean;
  focusTag: string;
  paretoCue: string;
  focusGoal: string;
  supportsEconomyPicking: boolean;
  tags: string[];
  measures: Measure[];
}

export interface PracticeSessionRecord {
  id: string;
  lessonId: string;
  dateIso: string; // YYYY-MM-DD
  timestamp: number;
  durationSec: number;
  maxBpm: number;
  completedFull: boolean;
}

export interface UserPreferences {
  metronomeSound: MetronomeSound;
  showEighthSubdivision: boolean;
  enableGuitarRef: boolean;
  pickingStyle: PickingStyle;
  metronomeVolume: number;
  guitarVolume: number;
}

export interface UserProgress {
  personalBests: Record<string, number>;
  completedLessonIds: string[];
  favoriteLessonIds: string[];
  totalPracticeSec: number;
  sessions: PracticeSessionRecord[];
  streakDays: number;
  lastPracticeDate: string | null;
  preferences: UserPreferences;
}

export type AppView = 'library' | 'studio' | 'metronome' | 'progress';

export interface CategoryMeta {
  id: RoutineCategory;
  label: string;
  shortLabel: string;
  description: string;
  badgeClass: string;
  dotColor: string;
}

export interface TierMeta {
  tier: DifficultyTier;
  label: string;
  shortLabel: string;
  description: string;
  colorClass: string;
}
