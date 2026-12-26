import { useMemo, useState } from 'react';
import { Clock, Play, Search, Sparkles, Star, TrendingUp, Trophy } from 'lucide-react';
import type { DifficultyTier, Routine, RoutineCategory, UserProgress } from '../types/practice';
import { CATEGORY_META, CATEGORY_ORDER, TIER_META } from '../data/routines';
import { getParetoRecommendation } from '../utils/storage';

interface RoutineLibraryProps {
  routines: Routine[];
  progress: UserProgress;
  onStartRoutine: (routineId: string) => void;
  onToggleFavorite: (routineId: string) => void;
}

export function RoutineLibrary({
  routines,
  progress,
  onStartRoutine,
  onToggleFavorite,
}: RoutineLibraryProps) {
  const [selectedCategory, setSelectedCategory] = useState<RoutineCategory | 'all'>('all');
  const [selectedTier, setSelectedTier] = useState<DifficultyTier | 'all'>('all');
  const [selectedKey, setSelectedKey] = useState<string>('all');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [search, setSearch] = useState('');

  const recommendation = useMemo(
    () => getParetoRecommendation(routines, progress),
    [routines, progress]
  );

  const availableKeys = useMemo(
    () => Array.from(new Set(routines.map((r) => r.key))).sort(),
    [routines]
  );

  const completionCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of progress.sessions) {
      map[s.routineId] = (map[s.routineId] ?? 0) + 1;
    }
    return map;
  }, [progress.sessions]);

  const filteredRoutines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return routines.filter((r) => {
      if (selectedCategory !== 'all' && r.category !== selectedCategory) return false;
      if (selectedTier !== 'all' && r.tier !== selectedTier) return false;
      if (selectedKey !== 'all' && r.key !== selectedKey) return false;
      if (onlyFavorites && !progress.favorites.includes(r.id)) return false;
      if (q) {
        const hay = `${r.id} ${r.title} ${r.subtitle} ${r.category} ${r.key} ${r.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [routines, selectedCategory, selectedTier, selectedKey, onlyFavorites, search, progress.favorites]);

  const recCat = CATEGORY_META[recommendation.routine.category];
  const recTier = TIER_META[recommendation.routine.tier];

  return (
    <div className="space-y-6">
      {/* Hero Pareto Pick Banner */}
      <div className="relative overflow-hidden rounded-3xl border border-amber-500/30 bg-gradient-to-br from-[#261c14] via-[#1b1510] to-[#14100d] p-5 shadow-2xl sm:p-6">
        <div className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-amber-500/12 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-0.5 font-mono text-[11px] font-bold uppercase tracking-[0.12em] text-amber-300">
                <Sparkles className="h-3 w-3" />
                Today&rsquo;s High-Signal 10-Min Pick
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${recCat.badgeClass}`}>
                {recCat.label}
              </span>
              <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${recTier.colorClass}`}>
                {recTier.label}
              </span>
            </div>

            <h1 className="font-display text-2xl font-bold text-[#f5efe6] sm:text-3xl">
              {recommendation.routine.id}: {recommendation.routine.title}
            </h1>
            <p className="text-sm leading-relaxed text-[#c8b9a6]">{recommendation.reason}</p>
            <div className="flex flex-wrap items-center gap-4 pt-1 font-mono text-xs text-[#a89581]">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-amber-400" />
                10:00 (4 progressive stages)
              </span>
              <span className="inline-flex items-center gap-1.5 text-amber-300">
                <TrendingUp className="h-3.5 w-3.5" />
                {recommendation.routine.stages[0].targetBpm} →{' '}
                {recommendation.routine.stages[3].targetBpm} BPM
              </span>
              <span>Key of {recommendation.routine.key}</span>
            </div>
          </div>

          <button
            onClick={() => onStartRoutine(recommendation.routine.id)}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-amber-400 to-amber-600 px-6 py-3.5 text-sm font-bold text-[#120f0d] shadow-xl shadow-amber-900/30 transition hover:from-amber-300 hover:to-amber-500 active:scale-[0.98]"
          >
            <Play className="h-4 w-4 fill-current" />
            Start 10-Min Routine
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="space-y-3">
        {/* Category pills */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              selectedCategory === 'all'
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200'
                : 'border-[#2d241e] bg-[#181310] text-[#a89581] hover:text-[#f5efe6]'
            }`}
          >
            All ({routines.length})
          </button>
          {CATEGORY_ORDER.map((catId) => {
            const meta = CATEGORY_META[catId];
            const count = routines.filter((r) => r.category === catId).length;
            const active = selectedCategory === catId;
            return (
              <button
                key={catId}
                onClick={() => setSelectedCategory(catId)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? meta.badgeClass
                    : 'border-[#2d241e] bg-[#181310] text-[#a89581] hover:text-[#f5efe6]'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: meta.dotColor }}
                />
                {meta.shortLabel} ({count})
              </button>
            );
          })}
        </div>

        {/* Secondary filters row */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#7a6958]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search G-run, crosspicking, Salt Creek, burner..."
              className="w-full rounded-xl border border-[#2d241e] bg-[#181310] py-2 pr-3 pl-9 text-xs text-[#f5efe6] placeholder-[#6e5f52] focus:border-amber-500/50 focus:outline-none"
            />
          </div>

          <select
            value={selectedTier}
            onChange={(e) =>
              setSelectedTier(e.target.value === 'all' ? 'all' : (Number(e.target.value) as DifficultyTier))
            }
            className="rounded-xl border border-[#2d241e] bg-[#181310] px-3 py-2 text-xs font-medium text-[#d6c5b0] focus:border-amber-500/50 focus:outline-none"
          >
            <option value="all">All Difficulty Tiers</option>
            <option value="1">Tier 1 · Intermediate+</option>
            <option value="2">Tier 2 · Driving Jam</option>
            <option value="3">Tier 3 · Bluegrass Burner</option>
            <option value="4">Tier 4 · Master Precision</option>
          </select>

          <select
            value={selectedKey}
            onChange={(e) => setSelectedKey(e.target.value)}
            className="rounded-xl border border-[#2d241e] bg-[#181310] px-3 py-2 text-xs font-medium text-[#d6c5b0] focus:border-amber-500/50 focus:outline-none"
          >
            <option value="all">All Keys</option>
            {availableKeys.map((k) => (
              <option key={k} value={k}>
                Key of {k}
              </option>
            ))}
          </select>

          <button
            onClick={() => setOnlyFavorites((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              onlyFavorites
                ? 'border-amber-400/55 bg-amber-500/15 text-amber-200'
                : 'border-[#2d241e] bg-[#181310] text-[#9c8976] hover:text-[#f5efe6]'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${onlyFavorites ? 'fill-amber-300' : ''}`} />
            Favorites
          </button>
        </div>
      </div>

      {/* Results count */}
      <div className="flex items-center justify-between text-xs text-[#8d7a67]">
        <span>
          Showing <strong className="text-[#f5efe6]">{filteredRoutines.length}</strong> routines ·{' '}
          {filteredRoutines.length * 4} progressive exercises
        </span>
        {(selectedCategory !== 'all' ||
          selectedTier !== 'all' ||
          selectedKey !== 'all' ||
          onlyFavorites ||
          search) && (
          <button
            onClick={() => {
              setSelectedCategory('all');
              setSelectedTier('all');
              setSelectedKey('all');
              setOnlyFavorites(false);
              setSearch('');
            }}
            className="font-medium text-amber-300 hover:underline"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Routine cards grid */}
      {filteredRoutines.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#3a2e25] p-12 text-center">
          <p className="text-sm text-[#c8b9a6]">No routines match those filters.</p>
          <p className="mt-1 text-xs text-[#7a6958]">Try clearing your search or category filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredRoutines.map((routine) => {
            const cat = CATEGORY_META[routine.category];
            const tier = TIER_META[routine.tier];
            const isFav = progress.favorites.includes(routine.id);
            const pb = progress.personalBests[routine.id];
            const count = completionCounts[routine.id] ?? 0;
            const startBpm = routine.stages[0].targetBpm;
            const endBpm = routine.stages[3].targetBpm;
            const hasEconomy = routine.stages.some((st) => st.supportsEconomyPicking);

            return (
              <div
                key={routine.id}
                className="group flex flex-col rounded-2xl border border-[#2d241e] bg-gradient-to-b from-[#1b1511] to-[#15110e] p-4 transition hover:border-amber-500/40 hover:shadow-xl hover:shadow-black/40"
              >
                {/* Top badges + star */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold text-amber-400">
                      {routine.id}
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${cat.badgeClass}`}>
                      {cat.shortLabel}
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${tier.colorClass}`}>
                      {tier.shortLabel}
                    </span>
                    <span className="rounded-full border border-[#32271f] bg-[#14100d] px-2 py-0.5 font-mono text-[10px] text-[#c8b9a6]">
                      {routine.key}
                    </span>
                  </div>
                  <button
                    onClick={() => onToggleFavorite(routine.id)}
                    className="rounded-lg p-1 text-[#6e5f52] transition hover:bg-[#241d18] hover:text-amber-300"
                    title={isFav ? 'Remove favorite' : 'Favorite routine'}
                  >
                    <Star className={`h-4 w-4 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`} />
                  </button>
                </div>

                {/* Title & Pareto line */}
                <h3 className="mt-2.5 font-display text-lg font-bold leading-snug text-[#f5efe6] transition group-hover:text-amber-100">
                  {routine.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#a89581]">{routine.subtitle}</p>
                <p className="mt-2.5 line-clamp-2 border-l-2 border-amber-500/35 pl-2.5 text-[11px] leading-relaxed text-[#8d7a67]">
                  {routine.paretoWhy}
                </p>

                {/* Meta chips */}
                <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                  <span className="inline-flex items-center gap-1 rounded-md bg-[#221b16] px-2 py-0.5 text-amber-300">
                    <TrendingUp className="h-3 w-3" />
                    {startBpm} → {endBpm} BPM
                  </span>
                  {hasEconomy && (
                    <span className="rounded-md bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-300">
                      Strict / Economy
                    </span>
                  )}
                  {pb && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-emerald-300">
                      <Trophy className="h-3 w-3" />
                      PB {pb}
                    </span>
                  )}
                </div>

                {/* Footer CTA */}
                <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                  <span className="font-mono text-[10px] text-[#7a6958]">
                    {count > 0 ? `Played ${count}×` : '10:00 · 4 exercises'}
                  </span>
                  <button
                    onClick={() => onStartRoutine(routine.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/12 px-3.5 py-2 text-xs font-bold text-amber-200 transition hover:bg-amber-400 hover:text-[#120f0d]"
                  >
                    <Play className="h-3 w-3 fill-current" />
                    Start 10-Min
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
