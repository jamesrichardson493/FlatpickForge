import { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Flame,
  Heart,
  Play,
  Search,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { FlatpickLesson, RoutineCategory, UserProgress } from '../types/practice';
import {
  ALL_LESSONS,
  ALL_MODULES,
  CATEGORY_META,
  CATEGORY_ORDER,
  TIER_META,
  pickNextLesson,
} from '../data/routines';
import { formatTimeMMSS } from '../audio/metronomeMath';

interface LessonLibraryProps {
  progress: UserProgress;
  onSelectLesson: (lesson: FlatpickLesson) => void;
  onToggleCompleted: (lessonId: string) => void;
  onToggleFavorite: (lessonId: string) => void;
}

type StatusFilter = 'all' | 'todo' | 'mastered' | 'saved';

export function LessonLibrary({
  progress,
  onSelectLesson,
  onToggleCompleted,
  onToggleFavorite,
}: LessonLibraryProps) {
  const [selectedCategory, setSelectedCategory] = useState<RoutineCategory | 'all'>('all');
  const [selectedDifficulty, setSelectedDifficulty] = useState<number | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');

  const completedSet = useMemo(
    () => new Set(progress.completedLessonIds),
    [progress.completedLessonIds]
  );
  const favoriteSet = useMemo(
    () => new Set(progress.favoriteLessonIds),
    [progress.favoriteLessonIds]
  );
  const nextLesson = useMemo(() => pickNextLesson(progress), [progress]);
  const nextCat = CATEGORY_META[nextLesson.category];

  const filteredLessons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_LESSONS.filter((lesson) => {
      if (selectedCategory !== 'all' && lesson.category !== selectedCategory) return false;
      if (selectedDifficulty !== 'all' && lesson.difficulty !== selectedDifficulty) return false;
      if (statusFilter === 'todo' && completedSet.has(lesson.id)) return false;
      if (statusFilter === 'mastered' && !completedSet.has(lesson.id)) return false;
      if (statusFilter === 'saved' && !favoriteSet.has(lesson.id)) return false;
      if (q) {
        const chords = lesson.measures.map((m) => m.chord).join(' ');
        const hay = `${lesson.id} ${lesson.title} ${lesson.moduleId} ${lesson.moduleTitle} ${lesson.focusTag} ${lesson.keyCenter} ${chords} ${lesson.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [selectedCategory, selectedDifficulty, statusFilter, search, completedSet, favoriteSet]);

  // Group filtered lessons cleanly under their parent module series headers
  const groupedModules = useMemo(() => {
    const map = new Map<string, FlatpickLesson[]>();
    for (const lesson of filteredLessons) {
      const list = map.get(lesson.moduleId);
      if (list) list.push(lesson);
      else map.set(lesson.moduleId, [lesson]);
    }
    return ALL_MODULES.filter((mod) => map.has(mod.id)).map((mod) => {
      const allModuleLessons = ALL_LESSONS.filter((l) => l.moduleId === mod.id);
      const moduleDone = allModuleLessons.filter((l) => completedSet.has(l.id)).length;
      return {
        module: mod,
        lessons: map.get(mod.id) ?? [],
        moduleDone,
        moduleTotal: allModuleLessons.length,
      };
    });
  }, [filteredLessons, completedSet]);

  const totalMastered = ALL_LESSONS.filter((l) => completedSet.has(l.id)).length;
  const overallPct = Math.round((totalMastered / ALL_LESSONS.length) * 100);

  return (
    <div className="space-y-6">
      {/* Next Lesson to Master Hero Card */}
      <section className="relative overflow-hidden rounded-3xl border border-amber-500/30 bg-gradient-to-br from-[#261c14] via-[#1b1510] to-[#14100d] p-5 shadow-2xl sm:p-6">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-amber-500/12 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-48 w-48 rounded-full bg-emerald-500/10 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-amber-300">
                <Sparkles className="h-3 w-3" />
                Next Lesson to Master
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${nextCat.badgeClass}`}>
                {nextCat.shortLabel}
              </span>
              <span className="font-mono text-[11px] font-semibold text-[#a89581]">
                Lesson #{nextLesson.lessonNumber} of {ALL_LESSONS.length} · {nextLesson.moduleId} ({nextLesson.partNumber}/4)
              </span>
            </div>

            <h1 className="font-display text-2xl font-bold tracking-tight text-[#f5efe6] sm:text-3xl">
              {nextLesson.title}
            </h1>
            <p className="max-w-2xl text-sm text-[#c8b9a6]">
              {nextLesson.moduleTitle} — {nextLesson.focusTag}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1 font-mono text-xs text-[#a89581]">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-amber-400" />
                ~{formatTimeMMSS(nextLesson.recommendedDurationSec)} focused drill
              </span>
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                <Flame className="h-3.5 w-3.5 text-orange-400" />
                {nextLesson.targetBpm} BPM
              </span>
              <span className="rounded-md border border-[#3a2e25] bg-[#14100d] px-2 py-0.5 text-[#e6d8c6]">
                Key of {nextLesson.keyCenter}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-[132px] rounded-2xl border border-[#3a2e25] bg-[#14100d]/90 px-4 py-2.5 text-center">
              <div className="font-mono text-xl font-bold text-[#f5efe6] tabular-nums">
                {totalMastered}/{ALL_LESSONS.length}
              </div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#9c8976]">
                {overallPct}% Mastered
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#241d18]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-500"
                  style={{ width: `${overallPct}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectLesson(nextLesson)}
              className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-b from-amber-400 to-amber-600 px-6 py-3.5 text-sm font-bold text-[#120f0d] shadow-xl shadow-amber-900/30 transition hover:from-amber-300 hover:to-amber-500 active:scale-[0.98]"
            >
              <Play className="h-4 w-4 fill-current" />
              Practice Lesson
            </button>
          </div>
        </div>
      </section>

      {/* Filters */}
      <section className="space-y-3">
        {/* Category Tabs with done/total counts */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`rounded-xl border px-3 py-1.5 font-mono text-xs font-semibold transition ${
              selectedCategory === 'all'
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                : 'border-[#2d241e] bg-[#181310] text-[#a89581] hover:border-[#42352c] hover:text-[#f5efe6]'
            }`}
          >
            All ({totalMastered}/{ALL_LESSONS.length})
          </button>
          {CATEGORY_ORDER.map((catId) => {
            const meta = CATEGORY_META[catId];
            const pLessons = ALL_LESSONS.filter((l) => l.category === catId);
            const pDone = pLessons.filter((l) => completedSet.has(l.id)).length;
            const active = selectedCategory === catId;
            return (
              <button
                key={catId}
                type="button"
                onClick={() => setSelectedCategory(catId)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-mono text-xs font-semibold transition ${
                  active
                    ? meta.badgeClass
                    : 'border-[#2d241e] bg-[#181310] text-[#a89581] hover:border-[#42352c] hover:text-[#f5efe6]'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: meta.dotColor }}
                />
                {meta.shortLabel} ({pDone}/{pLessons.length})
              </button>
            );
          })}
        </div>

        {/* Search + Status + Difficulty */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7a6958]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search single lessons, chords, keys, focus tags..."
              className="w-full rounded-xl border border-[#2d241e] bg-[#181310] py-2 pr-3 pl-9 text-xs text-[#f5efe6] placeholder-[#6e5f52] outline-none transition focus:border-amber-500/50"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1 rounded-xl border border-[#2d241e] bg-[#14100d] p-0.5">
              {([
                { id: 'all', label: 'All' },
                { id: 'todo', label: 'To Master' },
                { id: 'mastered', label: 'Mastered' },
                { id: 'saved', label: 'Saved' },
              ] as const).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setStatusFilter(item.id)}
                  className={`rounded-lg px-2.5 py-1 font-mono text-[10px] font-semibold transition ${
                    statusFilter === item.id
                      ? item.id === 'mastered'
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : item.id === 'saved'
                        ? 'bg-rose-500/20 text-rose-200'
                        : 'bg-[#2a211b] text-[#f5efe6]'
                      : 'text-[#8d7a67] hover:text-[#f5efe6]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 rounded-xl border border-[#2d241e] bg-[#14100d] p-0.5">
              {(['all', 1, 2, 3, 4] as const).map((diff) => (
                <button
                  key={diff}
                  type="button"
                  onClick={() => setSelectedDifficulty(diff)}
                  className={`rounded-lg px-2 py-1 font-mono text-[10px] font-semibold transition ${
                    selectedDifficulty === diff
                      ? 'bg-[#2a211b] text-amber-300'
                      : 'text-[#8d7a67] hover:text-[#f5efe6]'
                  }`}
                >
                  {diff === 'all' ? 'All ★' : `${diff}★`}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Grouped Single-Lesson Checklist */}
      {groupedModules.length === 0 ? (
        <div className="rounded-2xl border border-[#2d241e] bg-[#181310] p-10 text-center">
          <p className="text-sm text-[#c8b9a6]">No lessons match your current filters.</p>
          <button
            type="button"
            onClick={() => {
              setSelectedCategory('all');
              setSelectedDifficulty('all');
              setStatusFilter('all');
              setSearch('');
            }}
            className="mt-3 rounded-lg border border-amber-500/45 bg-amber-500/15 px-3 py-1.5 font-mono text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedModules.map(({ module, lessons, moduleDone, moduleTotal }) => {
            const cat = CATEGORY_META[module.category];
            const tier = TIER_META[module.tier];
            const modPct = Math.round((moduleDone / Math.max(1, moduleTotal)) * 100);
            const allDone = moduleDone === moduleTotal;

            return (
              <section
                key={module.id}
                className="overflow-hidden rounded-2xl border border-[#2d241e] bg-[#181310] shadow-lg"
              >
                {/* Module Series Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#261f1a] bg-[#1d1713] px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#2a211b] px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                      {module.id}
                    </span>
                    <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${cat.badgeClass}`}>
                      {cat.shortLabel}
                    </span>
                    <h2 className="font-display text-sm font-bold text-[#f5efe6] sm:text-base">
                      {module.title}
                    </h2>
                    <span className="rounded border border-[#3a2e25] bg-[#14100d] px-1.5 py-0.5 font-mono text-[10px] text-[#d6c5b0]">
                      Key of {module.key}
                    </span>
                    <span className={`rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${tier.colorClass}`}>
                      {tier.shortLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#241d18]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${modPct}%`,
                          backgroundColor: allDone ? '#34d399' : cat.dotColor,
                        }}
                      />
                    </div>
                    <span
                      className={`font-mono text-[10px] font-bold tabular-nums ${
                        allDone ? 'text-emerald-300' : 'text-[#9c8976]'
                      }`}
                    >
                      {moduleDone}/{moduleTotal} mastered
                    </span>
                  </div>
                </div>

                {/* Single-Lesson Rows */}
                <div className="divide-y divide-[#231c17]">
                  {lessons.map((lesson) => {
                    const isCompleted = completedSet.has(lesson.id);
                    const isFav = favoriteSet.has(lesson.id);
                    const pb = progress.personalBests[lesson.id];

                    return (
                      <div
                        key={lesson.id}
                        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition hover:bg-[#201914] ${
                          isCompleted ? 'bg-emerald-500/[0.03]' : ''
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          {/* Direct Mastery Checkbox */}
                          <button
                            type="button"
                            onClick={() => onToggleCompleted(lesson.id)}
                            aria-label={
                              isCompleted
                                ? `Unmark ${lesson.title} as mastered`
                                : `Mark ${lesson.title} as mastered`
                            }
                            title={
                              isCompleted
                                ? 'Mastered — click to uncheck'
                                : 'Check off as mastered'
                            }
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition ${
                              isCompleted
                                ? 'border-emerald-400 bg-emerald-500 text-[#120f0d] shadow-[0_0_10px_rgba(52,211,153,0.45)]'
                                : 'border-[#4a3c31] bg-[#120f0d] text-transparent hover:border-emerald-400/70'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </button>

                          <span className="w-8 shrink-0 font-mono text-[11px] font-bold text-[#7a6958] tabular-nums">
                            #{String(lesson.lessonNumber).padStart(2, '0')}
                          </span>

                          <button
                            type="button"
                            onClick={() => onSelectLesson(lesson)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`truncate text-sm font-semibold transition ${
                                  isCompleted
                                    ? 'text-emerald-100/85'
                                    : 'text-[#f5efe6] hover:text-amber-200'
                                }`}
                              >
                                {lesson.title}
                              </span>
                              <span className="rounded bg-[#261f19] px-1.5 py-0.5 font-mono text-[9px] font-medium text-[#b5a28e]">
                                {lesson.focusTag}
                              </span>
                              {lesson.supportsEconomyPicking && (
                                <span className="rounded bg-sky-500/10 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-sky-300">
                                  Strict/Econ
                                </span>
                              )}
                            </div>
                          </button>
                        </div>

                        <div className="flex shrink-0 items-center gap-3">
                          <span className="hidden font-mono text-[10px] tracking-tighter text-amber-400 sm:inline">
                            {'★'.repeat(lesson.difficulty)}
                            <span className="text-[#3a2f27]">
                              {'★'.repeat(4 - lesson.difficulty)}
                            </span>
                          </span>

                          <span className="w-16 text-right font-mono text-[11px] font-semibold text-[#d6c5b0] tabular-nums">
                            {lesson.targetBpm} BPM
                          </span>

                          {pb ? (
                            <span className="hidden items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 md:inline-flex">
                              <Trophy className="h-2.5 w-2.5" />
                              {pb}
                            </span>
                          ) : null}

                          <button
                            type="button"
                            onClick={() => onToggleFavorite(lesson.id)}
                            className="rounded-md p-1 text-[#7a6958] transition hover:text-rose-400"
                            title={isFav ? 'Remove from saved' : 'Save lesson'}
                          >
                            <Heart
                              className={`h-3.5 w-3.5 ${isFav ? 'fill-rose-400 text-rose-400' : ''}`}
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() => onSelectLesson(lesson)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/12 px-2.5 py-1.5 font-mono text-[10px] font-bold text-amber-200 transition hover:bg-amber-400 hover:text-[#120f0d]"
                          >
                            <Play className="h-2.5 w-2.5 fill-current" />
                            Practice
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
