import type { PracticeSessionRecord, UserPreferences, UserProgress } from '../types/practice';

export const STORAGE_KEY = 'flatpick-forge-progress-v1';
export const APP_ID = 'flatpickforge';

function computeStreakEndingAt(dateKeys: Set<string>, endDate: string | null): number {
  if (!endDate || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return 0;
  const valid = new Set(Array.from(dateKeys).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)));
  if (!valid.has(endDate)) return 0;
  const [y, m, d] = endDate.split('-').map(Number);
  const cursor = new Date(y, m - 1, d);
  let streak = 0;
  while (valid.has(getTodayIso(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function sessionKey(s: PracticeSessionRecord): string {
  return s.id && s.id.trim() !== '' ? s.id : `${s.lessonId}|${s.timestamp}`;
}

export function mergeProgressStates(
  existing: UserProgress,
  incoming: UserProgress
): UserProgress {
  const completedLessonIds = Array.from(
    new Set([...existing.completedLessonIds, ...incoming.completedLessonIds])
  );
  const favoriteLessonIds = Array.from(
    new Set([...existing.favoriteLessonIds, ...incoming.favoriteLessonIds])
  );

  const personalBests: Record<string, number> = {};
  for (const src of [existing.personalBests, incoming.personalBests]) {
    for (const [key, val] of Object.entries(src)) {
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        personalBests[key] = Math.max(personalBests[key] ?? 0, Math.round(val));
      }
    }
  }

  const sessionMap = new Map<string, PracticeSessionRecord>();
  const existingKeys = new Set<string>();
  for (const s of existing.sessions) {
    const k = sessionKey(s);
    existingKeys.add(k);
    sessionMap.set(k, s);
  }

  let addedSec = 0;
  for (const s of incoming.sessions) {
    const k = sessionKey(s);
    const prev = sessionMap.get(k);
    if (!prev) {
      sessionMap.set(k, s);
      if (!existingKeys.has(k)) {
        addedSec += Math.max(0, Math.floor(s.durationSec));
      }
    } else {
      sessionMap.set(k, {
        ...prev,
        durationSec: Math.max(prev.durationSec, s.durationSec),
        maxBpm: Math.max(prev.maxBpm, s.maxBpm),
        completedFull: prev.completedFull || s.completedFull,
        timestamp: Math.max(prev.timestamp, s.timestamp),
        dateIso: prev.dateIso >= s.dateIso ? prev.dateIso : s.dateIso,
      });
    }
  }

  const sessions = Array.from(sessionMap.values())
    .sort((a, b) => {
      if (b.timestamp !== a.timestamp) return b.timestamp - a.timestamp;
      return b.dateIso.localeCompare(a.dateIso);
    })
    .slice(0, 120);

  const totalPracticeSec = Math.max(
    existing.totalPracticeSec + addedSec,
    incoming.totalPracticeSec
  );

  const dateKeys = new Set<string>();
  if (existing.lastPracticeDate) dateKeys.add(existing.lastPracticeDate);
  if (incoming.lastPracticeDate) dateKeys.add(incoming.lastPracticeDate);
  for (const s of sessionMap.values()) {
    if (s.dateIso) dateKeys.add(s.dateIso);
  }

  const validDates = Array.from(dateKeys)
    .filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k))
    .sort();
  const lastPracticeDate = validDates.length > 0 ? validDates[validDates.length - 1] : null;
  const computedStreak = computeStreakEndingAt(dateKeys, lastPracticeDate);
  const streakDays = Math.max(existing.streakDays, incoming.streakDays, computedStreak);

  return {
    personalBests,
    completedLessonIds,
    favoriteLessonIds,
    totalPracticeSec,
    sessions,
    streakDays,
    lastPracticeDate,
    preferences: {
      ...DEFAULT_PREFERENCES,
      ...incoming.preferences,
      ...existing.preferences,
    },
  };
}

const STAGE_SUFFIXES = ['S1', 'S2', 'S3', 'S4'] as const;

export const DEFAULT_PREFERENCES: UserPreferences = {
  metronomeSound: 'woodblock',
  showEighthSubdivision: false,
  enableGuitarRef: true,
  pickingStyle: 'strict',
  metronomeVolume: 0.85,
  guitarVolume: 0.55,
};

interface LegacySessionRecord {
  id?: string;
  lessonId?: string;
  routineId?: string;
  dateIso?: string;
  completedAt?: string;
  timestamp?: number;
  durationSec?: number;
  durationSeconds?: number;
  maxBpm?: number;
  peakBpm?: number;
  completedFull?: boolean;
  rating?: 'clean' | 'mostly-clean' | 'needs-work';
}

interface LegacyProgressInput {
  personalBests?: Record<string, number>;
  completedLessonIds?: string[];
  completedRoutineIds?: string[];
  favoriteLessonIds?: string[];
  favoriteRoutineIds?: string[];
  favorites?: string[];
  totalPracticeSec?: number;
  sessions?: LegacySessionRecord[];
  streakDays?: number;
  lastPracticeDate?: string | null;
  preferences?: Partial<UserPreferences>;
}

function isStageLessonId(id: string): boolean {
  return /-S[1-4]$/.test(id);
}

function expandLegacyIds(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const out: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== 'string') continue;
    if (isStageLessonId(raw)) {
      out.push(raw);
    } else {
      for (const suffix of STAGE_SUFFIXES) {
        out.push(`${raw}-${suffix}`);
      }
    }
  }
  return Array.from(new Set(out));
}

function isoToDayKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return getTodayIso();
  return getTodayIso(d);
}

export function createEmptyProgress(): UserProgress {
  return {
    personalBests: {},
    completedLessonIds: [],
    favoriteLessonIds: [],
    totalPracticeSec: 0,
    sessions: [],
    streakDays: 0,
    lastPracticeDate: null,
    preferences: { ...DEFAULT_PREFERENCES },
  };
}

export function getTodayIso(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeUpdatedStreak(
  lastPracticeDate: string | null,
  currentStreak: number,
  todayIso: string
): number {
  if (!lastPracticeDate) return 1;
  if (lastPracticeDate === todayIso) return Math.max(1, currentStreak);

  const prev = new Date(`${lastPracticeDate}T00:00:00`);
  const today = new Date(`${todayIso}T00:00:00`);
  const diffDays = Math.round((today.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 1) return Math.max(1, currentStreak) + 1;
  return 1;
}

export function loadProgress(): UserProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw) as LegacyProgressInput;
    return mergeProgress(parsed);
  } catch {
    return createEmptyProgress();
  }
}

export function mergeProgress(parsed: LegacyProgressInput): UserProgress {
  // Backwards-compatible migration: ONLY expand legacy routine IDs when completedLessonIds is absent.
  // If completedLessonIds is an array (even []), never re-run legacy expansion.
  let completedLessonIds: string[];
  if (Array.isArray(parsed.completedLessonIds)) {
    completedLessonIds = Array.from(
      new Set(parsed.completedLessonIds.filter((id): id is string => typeof id === 'string'))
    );
  } else if (Array.isArray(parsed.completedRoutineIds)) {
    completedLessonIds = expandLegacyIds(parsed.completedRoutineIds);
  } else if (Array.isArray(parsed.sessions)) {
    const legacyCompletedParentIds = parsed.sessions
      .filter(
        (s): s is LegacySessionRecord =>
          Boolean(s && typeof s === 'object' && typeof s.routineId === 'string') &&
          s.rating !== 'needs-work'
      )
      .map((s) => s.routineId as string);
    completedLessonIds = expandLegacyIds(legacyCompletedParentIds);
  } else {
    completedLessonIds = [];
  }

  let favoriteLessonIds: string[];
  if (Array.isArray(parsed.favoriteLessonIds)) {
    favoriteLessonIds = Array.from(
      new Set(parsed.favoriteLessonIds.filter((id): id is string => typeof id === 'string'))
    );
  } else {
    const legacyFavs = Array.isArray(parsed.favoriteRoutineIds)
      ? parsed.favoriteRoutineIds
      : Array.isArray(parsed.favorites)
      ? parsed.favorites
      : [];
    favoriteLessonIds = Array.from(
      new Set(
        legacyFavs
          .filter((id): id is string => typeof id === 'string')
          .map((id) => (isStageLessonId(id) ? id : `${id}-S1`))
      )
    );
  }

  const sessions: PracticeSessionRecord[] = Array.isArray(parsed.sessions)
    ? parsed.sessions
        .filter((s): s is LegacySessionRecord => Boolean(s && typeof s === 'object'))
        .map((s) => {
          const rawId =
            typeof s.lessonId === 'string'
              ? s.lessonId
              : typeof s.routineId === 'string'
              ? isStageLessonId(s.routineId)
                ? s.routineId
                : `${s.routineId}-S1`
              : '';

          const dateIso =
            typeof s.dateIso === 'string'
              ? s.dateIso
              : typeof s.completedAt === 'string'
              ? isoToDayKey(s.completedAt)
              : getTodayIso();

          const timestamp =
            typeof s.timestamp === 'number' && Number.isFinite(s.timestamp)
              ? s.timestamp
              : typeof s.completedAt === 'string' && !Number.isNaN(new Date(s.completedAt).getTime())
              ? new Date(s.completedAt).getTime()
              : 0;

          const rawDuration =
            typeof s.durationSec === 'number'
              ? s.durationSec
              : typeof s.durationSeconds === 'number'
              ? s.durationSeconds
              : 0;

          const rawBpm =
            typeof s.maxBpm === 'number'
              ? s.maxBpm
              : typeof s.peakBpm === 'number'
              ? s.peakBpm
              : 0;

          const completedFull =
            typeof s.completedFull === 'boolean'
              ? s.completedFull
              : s.rating !== undefined
              ? s.rating !== 'needs-work'
              : false;

          return {
            id: typeof s.id === 'string' ? s.id : `${rawId}-${timestamp}`,
            lessonId: rawId,
            dateIso,
            timestamp,
            durationSec: Number.isFinite(rawDuration) ? Math.max(0, Math.floor(rawDuration)) : 0,
            maxBpm: Number.isFinite(rawBpm) ? Math.round(rawBpm) : 0,
            completedFull,
          };
        })
        .filter((s) => s.lessonId !== '')
        .slice(0, 120)
    : [];

  // Preserve stage-keyed PBs and map legacy parent keys (e.g. 'CP-01') to 'CP-01-S4' if not already set
  const personalBests: Record<string, number> = {};
  if (parsed.personalBests && typeof parsed.personalBests === 'object') {
    for (const [key, val] of Object.entries(parsed.personalBests)) {
      if (typeof val !== 'number' || !Number.isFinite(val)) continue;
      const rounded = Math.round(val);
      if (isStageLessonId(key)) {
        personalBests[key] = Math.max(personalBests[key] ?? 0, rounded);
      } else {
        const mapped = `${key}-S4`;
        if (personalBests[mapped] === undefined) {
          personalBests[mapped] = rounded;
        }
      }
    }
  }

  const fallbackTotalSec = sessions.reduce((acc, s) => acc + s.durationSec, 0);
  const totalPracticeSec =
    typeof parsed.totalPracticeSec === 'number' && Number.isFinite(parsed.totalPracticeSec)
      ? Math.max(0, Math.floor(parsed.totalPracticeSec))
      : fallbackTotalSec;

  return {
    personalBests,
    completedLessonIds,
    favoriteLessonIds,
    totalPracticeSec,
    sessions,
    streakDays:
      typeof parsed.streakDays === 'number' && Number.isFinite(parsed.streakDays)
        ? Math.max(0, Math.floor(parsed.streakDays))
        : 0,
    lastPracticeDate:
      typeof parsed.lastPracticeDate === 'string'
        ? parsed.lastPracticeDate
        : sessions[0]?.dateIso ?? null,
    preferences: {
      ...DEFAULT_PREFERENCES,
      ...(parsed.preferences ?? {}),
    },
  };
}

export function saveProgress(state: UserProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function updateLessonPersonalBest(
  state: UserProgress,
  lessonId: string,
  bpm: number
): UserProgress {
  const rounded = Math.round(bpm);
  const existing = state.personalBests[lessonId] ?? 0;
  if (rounded <= existing) return state;
  return {
    ...state,
    personalBests: {
      ...state.personalBests,
      [lessonId]: rounded,
    },
  };
}

export function toggleFavoriteLesson(state: UserProgress, lessonId: string): UserProgress {
  const exists = state.favoriteLessonIds.includes(lessonId);
  const nextFavorites = exists
    ? state.favoriteLessonIds.filter((id) => id !== lessonId)
    : [...state.favoriteLessonIds, lessonId];
  return {
    ...state,
    favoriteLessonIds: nextFavorites,
  };
}

export function toggleLessonCompleted(
  state: UserProgress,
  lessonId: string,
  now = new Date()
): UserProgress {
  const exists = state.completedLessonIds.includes(lessonId);
  if (exists) {
    return {
      ...state,
      completedLessonIds: state.completedLessonIds.filter((id) => id !== lessonId),
    };
  }
  const todayIso = getTodayIso(now);
  return {
    ...state,
    completedLessonIds: [...state.completedLessonIds, lessonId],
    streakDays: computeUpdatedStreak(state.lastPracticeDate, state.streakDays, todayIso),
    lastPracticeDate: todayIso,
  };
}

export function recordLessonSession(
  state: UserProgress,
  params: {
    lessonId: string;
    durationSec: number;
    maxBpm: number;
    markCompleted: boolean;
    now?: Date;
  }
): UserProgress {
  const now = params.now ?? new Date();
  const todayIso = getTodayIso(now);
  const cleanDuration = Math.max(0, Math.floor(params.durationSec));
  const cleanBpm = Math.round(params.maxBpm);

  const session: PracticeSessionRecord = {
    id: `${params.lessonId}-${now.getTime()}`,
    lessonId: params.lessonId,
    dateIso: todayIso,
    timestamp: now.getTime(),
    durationSec: cleanDuration,
    maxBpm: cleanBpm,
    completedFull: params.markCompleted,
  };

  const nextCompleted =
    params.markCompleted && !state.completedLessonIds.includes(params.lessonId)
      ? [...state.completedLessonIds, params.lessonId]
      : state.completedLessonIds;

  const existingPb = state.personalBests[params.lessonId] ?? 0;
  const nextPersonalBests =
    cleanBpm > existingPb
      ? { ...state.personalBests, [params.lessonId]: cleanBpm }
      : state.personalBests;

  return {
    ...state,
    personalBests: nextPersonalBests,
    completedLessonIds: nextCompleted,
    totalPracticeSec: state.totalPracticeSec + cleanDuration,
    sessions: [session, ...state.sessions].slice(0, 120),
    streakDays: computeUpdatedStreak(state.lastPracticeDate, state.streakDays, todayIso),
    lastPracticeDate: todayIso,
  };
}

export function exportProgressJson(state: UserProgress): string {
  return JSON.stringify({ ...state, appId: APP_ID }, null, 2);
}

export function importProgressJson(jsonText: string): UserProgress {
  const parsed = JSON.parse(jsonText) as Record<string, unknown>;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid backup JSON');
  }
  if (parsed.bundleType === 'guitar-practice-hub-backup') {
    const apps = parsed.apps;
    if (!apps || typeof apps !== 'object' || Array.isArray(apps)) {
      throw new Error('Invalid Guitar Practice Hub backup file.');
    }
    const slice = (apps as Record<string, unknown>)[APP_ID];
    if (!slice || typeof slice !== 'object' || Array.isArray(slice)) {
      throw new Error('This Hub backup does not contain FlatpickForge progress.');
    }
    return mergeProgress(slice as LegacyProgressInput);
  }
  return mergeProgress(parsed as LegacyProgressInput);
}

export function importAndMergeProgressJson(
  existing: UserProgress,
  jsonText: string
): UserProgress {
  return mergeProgressStates(existing, importProgressJson(jsonText));
}
