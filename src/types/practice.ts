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

export type SessionRating = 'clean' | 'mostly-clean' | 'needs-work';

export interface PracticeSessionLog {
  id: string;
  routineId: string;
  completedAt: string;
  durationSeconds: number;
  peakBpm: number;
  tempoOffset: number;
  rating: SessionRating;
  notes?: string;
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
  sessions: PracticeSessionLog[];
  personalBests: Record<string, number>;
  favorites: string[];
  preferences: UserPreferences;
}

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
