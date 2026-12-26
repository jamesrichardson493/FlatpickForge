import { useRef, useState } from 'react';
import { Award, Clock, Download, Flame, Play, Trophy, Upload } from 'lucide-react';
import type { Routine, UserProgress } from '../types/practice';
import { CATEGORY_META, CATEGORY_ORDER, getRoutineById } from '../data/routines';
import { computeStreakDays, exportProgressJson, importProgressJson } from '../utils/storage';

interface ProgressViewProps {
  routines: Routine[];
  progress: UserProgress;
  onStartRoutine: (routineId: string) => void;
  onImportProgress: (next: UserProgress) => void;
}

const RATING_BADGES = {
  clean: 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300',
  'mostly-clean': 'border-amber-500/35 bg-amber-500/15 text-amber-300',
  'needs-work': 'border-rose-500/35 bg-rose-500/15 text-rose-300',
};

const RATING_LABELS = {
  clean: 'Clean',
  'mostly-clean': 'Mostly Clean',
  'needs-work': 'Needs Work',
};

export function ProgressView({
  routines,
  progress,
  onStartRoutine,
  onImportProgress,
}: ProgressViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const totalMinutes = Math.round(
    progress.sessions.reduce((acc, s) => acc + s.durationSeconds, 0) / 60
  );
  const streak = computeStreakDays(progress.sessions);
  const uniqueCompleted = new Set(progress.sessions.map((s) => s.routineId)).size;
  const highestPB = Object.values(progress.personalBests).reduce(
    (max, v) => Math.max(max, v),
    0
  );

  const handleExport = () => {
    const json = exportProgressJson(progress);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flatpick-forge-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Backup exported.');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = importProgressJson(String(reader.result));
        onImportProgress(parsed);
        setStatusMsg(`Imported ${parsed.sessions.length} sessions successfully.`);
      } catch (err) {
        setStatusMsg(err instanceof Error ? err.message : 'Could not parse backup file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#f5efe6] sm:text-3xl">
            Practice Progress &amp; Personal Bests
          </h1>
          <p className="mt-1 text-sm text-[#a89581]">
            Track clean speed milestones across all 24 routines. Stored locally in your browser.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#3a2e25] bg-[#1b1511] px-3 py-1.5 text-xs font-medium text-[#c8b9a6] transition hover:border-amber-500/40 hover:text-amber-200"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#3a2e25] bg-[#1b1511] px-3 py-1.5 text-xs font-medium text-[#c8b9a6] transition hover:border-amber-500/40 hover:text-amber-200"
          >
            <Upload className="h-3.5 w-3.5" />
            Import
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImport}
            className="hidden"
          />
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-200">
          {statusMsg}
        </div>
      )}

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#2d241e] bg-[#181310] p-4">
          <div className="flex items-center gap-2 text-xs text-[#9c8976]">
            <Clock className="h-4 w-4 text-amber-400" />
            Total Minutes
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-[#f5efe6] tabular-nums">
            {totalMinutes}
          </div>
          <p className="mt-0.5 text-[11px] text-[#7a6958]">{progress.sessions.length} sessions logged</p>
        </div>
        <div className="rounded-2xl border border-[#2d241e] bg-[#181310] p-4">
          <div className="flex items-center gap-2 text-xs text-[#9c8976]">
            <Flame className="h-4 w-4 text-orange-400" />
            Current Streak
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-[#f5efe6] tabular-nums">
            {streak}
            <span className="ml-1 text-base font-normal text-[#8d7a67]">days</span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#7a6958]">10 min/day compounds fast</p>
        </div>
        <div className="rounded-2xl border border-[#2d241e] bg-[#181310] p-4">
          <div className="flex items-center gap-2 text-xs text-[#9c8976]">
            <Award className="h-4 w-4 text-emerald-400" />
            Routines Completed
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-[#f5efe6] tabular-nums">
            {uniqueCompleted}
            <span className="ml-1 text-base font-normal text-[#8d7a67]">/ {routines.length}</span>
          </div>
          <p className="mt-0.5 text-[11px] text-[#7a6958]">
            {Math.round((uniqueCompleted / Math.max(1, routines.length)) * 100)}% library coverage
          </p>
        </div>
        <div className="rounded-2xl border border-[#2d241e] bg-[#181310] p-4">
          <div className="flex items-center gap-2 text-xs text-[#9c8976]">
            <Trophy className="h-4 w-4 text-sky-400" />
            Highest Clean BPM
          </div>
          <div className="mt-2 font-mono text-3xl font-bold text-[#f5efe6] tabular-nums">
            {highestPB > 0 ? highestPB : '—'}
          </div>
          <p className="mt-0.5 text-[11px] text-[#7a6958]">Clean or mostly-clean runs</p>
        </div>
      </div>

      {/* Category Mastery bars */}
      <div className="rounded-2xl border border-[#2d241e] bg-[#181310] p-5">
        <h2 className="mb-4 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#c8b9a6]">
          Category Mastery (Pareto Balance)
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CATEGORY_ORDER.map((catId) => {
            const meta = CATEGORY_META[catId];
            const catRoutines = routines.filter((r) => r.category === catId);
            const completedCount = catRoutines.filter((r) =>
              progress.sessions.some((s) => s.routineId === r.id)
            ).length;
            const pct = Math.round((completedCount / Math.max(1, catRoutines.length)) * 100);
            const catBest = catRoutines.reduce(
              (m, r) => Math.max(m, progress.personalBests[r.id] ?? 0),
              0
            );

            return (
              <div key={catId} className="rounded-xl border border-[#261f1a] bg-[#14100d] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#f5efe6]">{meta.label}</span>
                  <span className="font-mono text-xs text-[#a89581]">
                    {completedCount}/{catRoutines.length}
                  </span>
                </div>
                <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#241d18]">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, backgroundColor: meta.dotColor }}
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] text-[#8d7a67]">
                  <span>{pct}% explored</span>
                  <span>{catBest > 0 ? `Peak ${catBest} BPM` : 'Not started'}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent session log */}
      <div className="rounded-2xl border border-[#2d241e] bg-[#181310] p-5">
        <h2 className="mb-4 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#c8b9a6]">
          Recent Practice Log
        </h2>
        {progress.sessions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#3a2e25] p-8 text-center">
            <p className="text-sm text-[#a89581]">No sessions logged yet.</p>
            <p className="mt-1 text-xs text-[#7a6958]">
              Complete your first 10-minute routine to start building your speed timeline and streak.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {progress.sessions.slice(0, 20).map((s) => {
              const routine = getRoutineById(s.routineId);
              const dateLabel = new Date(s.completedAt).toLocaleDateString(undefined, {
                month: 'short',
                day: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
              });
              return (
                <div
                  key={s.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#261f1a] bg-[#14100d] px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[11px] font-bold text-amber-300">
                        {s.routineId}
                      </span>
                      <span className="truncate text-sm font-semibold text-[#f5efe6]">
                        {routine?.title ?? 'Unknown Routine'}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${RATING_BADGES[s.rating]}`}
                      >
                        {RATING_LABELS[s.rating]}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-[#8d7a67]">
                      <span>{dateLabel}</span>
                      <span className="font-mono text-[#c8b9a6]">{s.peakBpm} BPM peak</span>
                      <span>{Math.max(1, Math.round(s.durationSeconds / 60))} min</span>
                      {s.tempoOffset !== 0 && (
                        <span className="font-mono">
                          Offset {s.tempoOffset > 0 ? `+${s.tempoOffset}` : s.tempoOffset}
                        </span>
                      )}
                    </div>
                    {s.notes && (
                      <p className="mt-1 text-xs italic text-[#a89581]">&ldquo;{s.notes}&rdquo;</p>
                    )}
                  </div>
                  {routine && (
                    <button
                      onClick={() => onStartRoutine(routine.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#3a2e25] bg-[#1b1511] px-2.5 py-1.5 text-xs font-medium text-[#c8b9a6] transition hover:border-amber-500/40 hover:text-amber-200"
                    >
                      <Play className="h-3 w-3" />
                      Repeat
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
