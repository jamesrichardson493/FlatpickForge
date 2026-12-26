import type { PracticeSessionLog, Routine, UserPreferences, UserProgress } from '../types/practice';

const STORAGE_KEY = 'flatpick-forge-progress-v1';

export const DEFAULT_PREFERENCES: UserPreferences = {
  metronomeSound: 'woodblock',
  showEighthSubdivision: false,
  enableGuitarRef: true,
  pickingStyle: 'strict',
  metronomeVolume: 0.85,
  guitarVolume: 0.55,
};

export function createEmptyProgress(): UserProgress {
  return {
    sessions: [],
    personalBests: {},
    favorites: [],
    preferences: { ...DEFAULT_PREFERENCES },
  };
}

export function loadProgress(): UserProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyProgress();
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    return {
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      personalBests:
        parsed.personalBests && typeof parsed.personalBests === 'object'
          ? parsed.personalBests
          : {},
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      preferences: {
        ...DEFAULT_PREFERENCES,
        ...(parsed.preferences ?? {}),
      },
    };
  } catch {
    return createEmptyProgress();
  }
}

export function saveProgress(progress: UserProgress): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function recordSession(progress: UserProgress, log: PracticeSessionLog): UserProgress {
  const nextSessions = [log, ...progress.sessions].slice(0, 500);
  const nextPBs = { ...progress.personalBests };

  // Only update Personal Best on clean or mostly-clean executions
  if (log.rating !== 'needs-work') {
    const prior = nextPBs[log.routineId] ?? 0;
    if (log.peakBpm > prior) {
      nextPBs[log.routineId] = log.peakBpm;
    }
  }

  return {
    ...progress,
    sessions: nextSessions,
    personalBests: nextPBs,
  };
}

export function toggleFavorite(progress: UserProgress, routineId: string): UserProgress {
  const exists = progress.favorites.includes(routineId);
  return {
    ...progress,
    favorites: exists
      ? progress.favorites.filter((id) => id !== routineId)
      : [...progress.favorites, routineId],
  };
}

function toLocalDayKey(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function computeStreakDays(
  sessions: PracticeSessionLog[],
  referenceDate: Date = new Date()
): number {
  if (sessions.length === 0) return 0;

  const uniqueDays = new Set(sessions.map((s) => toLocalDayKey(s.completedAt)));
  const cursor = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  const todayKey = toLocalDayKey(cursor);
  // If user hasn't practiced today yet, allow streak starting from yesterday
  if (!uniqueDays.has(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!uniqueDays.has(toLocalDayKey(cursor))) {
      return 0;
    }
  }

  let streak = 0;
  while (uniqueDays.has(toLocalDayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/**
 * Selects the highest-ROI 10-minute routine for the user's next session:
 *  1. Prioritizes categories with the fewest completed sessions (Pareto balance).
 *  2. Avoids repeating the most recently played routine.
 *  3. Nudges gently toward Tier 1–2 early, unlocking Tier 3–4 as experience grows.
 */
export function getParetoRecommendation(
  routines: Routine[],
  progress: UserProgress
): { routine: Routine; reason: string } {
  if (routines.length === 0) {
    throw new Error('No routines available for recommendation');
  }

  const lastRoutineId = progress.sessions[0]?.routineId;
  const routineMap = new Map(routines.map((r) => [r.id, r]));

  const categoryCounts: Record<string, number> = {};
  const routineCounts: Record<string, number> = {};
  let cleanHighTierCount = 0;

  for (const s of progress.sessions) {
    routineCounts[s.routineId] = (routineCounts[s.routineId] ?? 0) + 1;
    const r = routineMap.get(s.routineId);
    if (r) {
      categoryCounts[r.category] = (categoryCounts[r.category] ?? 0) + 1;
      if (s.rating === 'clean' && r.tier >= 2) {
        cleanHighTierCount += 1;
      }
    }
  }

  // Determine ideal starting tier
  const targetTier =
    progress.sessions.length < 3 ? 1 : cleanHighTierCount >= 4 ? 3 : 2;

  let best = routines[0];
  let bestScore = -Infinity;
  let bestReason = 'Highest-leverage foundation routine for balanced bluegrass speed & tone.';

  for (const r of routines) {
    let score = 0;
    const catCount = categoryCounts[r.category] ?? 0;
    const rCount = routineCounts[r.id] ?? 0;

    // Heavily favor unpracticed categories
    score += (10 - Math.min(catCount, 10)) * 5;
    // Favor unpracticed routines
    score += rCount === 0 ? 18 : Math.max(0, 8 - rCount * 3);
    // Avoid repeating immediately previous session
    if (r.id === lastRoutineId) score -= 50;
    // Gently reward matching target tier
    const tierGap = Math.abs(r.tier - targetTier);
    score += Math.max(0, 12 - tierGap * 5);

    // Slight bonus for crosspicking/flatpicking core Pareto ROI on day 1
    if (progress.sessions.length === 0 && r.id === 'CP-01') {
      score += 10;
    }

    if (score > bestScore) {
      bestScore = score;
      best = r;
      if (progress.sessions.length === 0) {
        bestReason = 'Ideal Day-1 Pareto anchor: one roll pattern powers 80% of bluegrass crosspicking.';
      } else if (catCount === 0) {
        bestReason = `Unexplored pillar (${r.category.replace('-', ' ')}): fills the biggest gap in your playing right now.`;
      } else if (rCount === 0) {
        bestReason = `Fresh Tier ${r.tier} challenge calibrated to push your clean speed ceiling higher.`;
      } else {
        bestReason = `Best next rotation pick to consolidate speed and clean upstroke accuracy.`;
      }
    }
  }

  return { routine: best, reason: bestReason };
}

export function exportProgressJson(progress: UserProgress): string {
  return JSON.stringify(progress, null, 2);
}

export function importProgressJson(jsonText: string): UserProgress {
  const parsed = JSON.parse(jsonText) as Partial<UserProgress>;
  if (!Array.isArray(parsed.sessions)) {
    throw new Error('Invalid backup file: missing sessions array.');
  }
  return {
    sessions: parsed.sessions,
    personalBests:
      parsed.personalBests && typeof parsed.personalBests === 'object' ? parsed.personalBests : {},
    favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
    preferences: {
      ...DEFAULT_PREFERENCES,
      ...(parsed.preferences ?? {}),
    },
  };
}
