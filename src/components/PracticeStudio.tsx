import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Heart,
  RotateCcw,
  Target,
  Timer,
  Trophy,
} from 'lucide-react';
import type {
  AutoRampConfig,
  FlatpickLesson,
  MetronomeSound,
  PickingStyle,
  UserPreferences,
} from '../types/practice';
import { CATEGORY_META, TIER_META } from '../data/routines';
import type { AudioVisualSnapshot, PracticeAudioEngine } from '../audio/PracticeAudioEngine';
import { clampBpm, formatTimeMMSS } from '../audio/metronomeMath';
import { PendulumMetronome } from './PendulumMetronome';
import { TablatureView } from './TablatureView';

interface PracticeStudioProps {
  engine: PracticeAudioEngine;
  lesson: FlatpickLesson;
  totalLessonCount: number;
  isCompleted: boolean;
  isFavorite: boolean;
  personalBestBpm?: number;
  prevLesson?: FlatpickLesson;
  nextLesson?: FlatpickLesson;
  preferences: UserPreferences;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onBack: () => void;
  onSelectLesson: (lesson: FlatpickLesson) => void;
  onToggleCompleted: () => void;
  onToggleFavorite: () => void;
  onSavePersonalBest: (bpm: number) => void;
  onLogSession: (params: { durationSec: number; maxBpm: number; markCompleted: boolean }) => void;
}

export function PracticeStudio({
  engine,
  lesson,
  totalLessonCount,
  isCompleted,
  isFavorite,
  personalBestBpm,
  prevLesson,
  nextLesson,
  preferences,
  onUpdatePreferences,
  onBack,
  onSelectLesson,
  onToggleCompleted,
  onToggleFavorite,
  onSavePersonalBest,
  onLogSession,
}: PracticeStudioProps) {
  const categoryMeta = CATEGORY_META[lesson.category];
  const tierMeta = TIER_META[lesson.tier];

  const [isPlaying, setIsPlaying] = useState(false);
  const [bpm, setBpm] = useState(() => clampBpm(lesson.targetBpm));
  const [countInEnabled, setCountInEnabled] = useState(true);
  const [autoRamp, setAutoRamp] = useState<AutoRampConfig>({
    enabled: lesson.suggestedAutoRamp,
    bpmStep: 2,
    everyBars: 4,
  });

  // Sync playhead state without re-rendering 60 times a second (only when bar/slot changes)
  const [playhead, setPlayhead] = useState({ bar: -1, slot: -1 });
  const lastPlayheadRef = useRef({ bar: -1, slot: -1 });

  // Single-lesson elapsed focus timer (counts up while playing; never auto-advances)
  const [elapsedSec, setElapsedSec] = useState(0);
  const [justMasteredBanner, setJustMasteredBanner] = useState(false);
  const [pbSavedToast, setPbSavedToast] = useState(false);
  const maxBpmReachedRef = useRef(clampBpm(lesson.targetBpm));
  const lastNonMutedSoundRef = useRef<MetronomeSound>(
    preferences.metronomeSound === 'muted' ? 'woodblock' : preferences.metronomeSound
  );

  useEffect(() => {
    if (preferences.metronomeSound !== 'muted') {
      lastNonMutedSoundRef.current = preferences.metronomeSound;
    }
  }, [preferences.metronomeSound]);

  // Reset studio state cleanly whenever the active single lesson changes
  useEffect(() => {
    engine.stop();
    setIsPlaying(false);
    setElapsedSec(0);
    setJustMasteredBanner(false);
    setPbSavedToast(false);
    setPlayhead({ bar: -1, slot: -1 });
    lastPlayheadRef.current = { bar: -1, slot: -1 };

    const startBpm = clampBpm(lesson.targetBpm);
    const initRamp: AutoRampConfig = {
      enabled: lesson.suggestedAutoRamp,
      bpmStep: 2,
      everyBars: 4,
    };
    setBpm(startBpm);
    setAutoRamp(initRamp);
    maxBpmReachedRef.current = startBpm;

    engine.setMeasures(lesson.measures);
    engine.setBpm(startBpm);
    engine.setAutoRamp(initRamp);
  }, [engine, lesson]);

  // Keep engine configured with latest preferences & callbacks
  useEffect(() => {
    engine.setSound(preferences.metronomeSound);
    engine.setShowEighthTick(preferences.showEighthSubdivision);
    engine.setEnableGuitarRef(preferences.enableGuitarRef);
    engine.setMetronomeVolume(preferences.metronomeVolume);
    engine.setGuitarVolume(preferences.guitarVolume);
    engine.setCountInEnabled(countInEnabled);
    engine.setAutoRamp(autoRamp);
    engine.setCallbacks({
      onBpmAutoRamp: (nextBpm) => {
        setBpm(nextBpm);
        maxBpmReachedRef.current = Math.max(maxBpmReachedRef.current, nextBpm);
      },
    });
  }, [engine, preferences, countInEnabled, autoRamp]);

  // 1-second elapsed timer while playing
  useEffect(() => {
    if (!isPlaying) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isPlaying]);

  const flushSessionIfPracticed = useCallback(() => {
    if (elapsedSec >= 15) {
      onLogSession({
        durationSec: elapsedSec,
        maxBpm: Math.max(maxBpmReachedRef.current, bpm),
        markCompleted: false,
      });
    }
  }, [elapsedSec, bpm, onLogSession]);

  const handleTogglePlay = useCallback(async () => {
    if (isPlaying) {
      engine.stop();
      setIsPlaying(false);
      setPlayhead({ bar: -1, slot: -1 });
      lastPlayheadRef.current = { bar: -1, slot: -1 };
    } else {
      engine.setMeasures(lesson.measures);
      engine.setAutoRamp(autoRamp);
      await engine.start({ skipCountIn: !countInEnabled, bpm, resetBarCount: true });
      setIsPlaying(true);
    }
  }, [isPlaying, engine, lesson.measures, autoRamp, countInEnabled, bpm]);

  const handleRestart = useCallback(async () => {
    engine.setMeasures(lesson.measures);
    engine.setAutoRamp(autoRamp);
    await engine.start({ skipCountIn: !countInEnabled, bpm, resetBarCount: true });
    setIsPlaying(true);
  }, [engine, lesson.measures, autoRamp, countInEnabled, bpm]);

  const handleBpmChange = useCallback(
    (nextBpm: number) => {
      const clamped = clampBpm(nextBpm);
      setBpm(clamped);
      maxBpmReachedRef.current = Math.max(maxBpmReachedRef.current, clamped);
      engine.setBpm(clamped);
    },
    [engine]
  );

  const handleVisualFrame = useCallback((snap: AudioVisualSnapshot) => {
    const bar = snap.isRunning && !snap.isCountIn ? snap.currentBarIndex : -1;
    const slot = snap.isRunning && !snap.isCountIn ? snap.currentSlotIndex : -1;
    if (bar !== lastPlayheadRef.current.bar || slot !== lastPlayheadRef.current.slot) {
      lastPlayheadRef.current = { bar, slot };
      setPlayhead({ bar, slot });
    }
  }, []);

  const handleMasteryClick = useCallback(() => {
    if (!isCompleted) {
      if (elapsedSec >= 5) {
        onLogSession({
          durationSec: elapsedSec,
          maxBpm: Math.max(maxBpmReachedRef.current, bpm),
          markCompleted: true,
        });
      } else {
        onToggleCompleted();
      }
      setJustMasteredBanner(true);
    } else {
      onToggleCompleted();
      setJustMasteredBanner(false);
    }
  }, [isCompleted, elapsedSec, bpm, onLogSession, onToggleCompleted]);

  const handleSavePb = () => {
    onSavePersonalBest(bpm);
    setPbSavedToast(true);
    window.setTimeout(() => setPbSavedToast(false), 1800);
  };

  const handleNavigateLesson = useCallback(
    (target: FlatpickLesson) => {
      engine.stop();
      setIsPlaying(false);
      flushSessionIfPracticed();
      onSelectLesson(target);
    },
    [engine, flushSessionIfPracticed, onSelectLesson]
  );

  const handleBackClick = useCallback(() => {
    engine.stop();
    setIsPlaying(false);
    flushSessionIfPracticed();
    onBack();
  }, [engine, flushSessionIfPracticed, onBack]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        void handleTogglePlay();
      } else if (e.key === 'c' || e.key === 'C') {
        handleMasteryClick();
      } else if (e.key === 'ArrowLeft' && prevLesson) {
        e.preventDefault();
        handleNavigateLesson(prevLesson);
      } else if (e.key === 'ArrowRight' && nextLesson) {
        e.preventDefault();
        handleNavigateLesson(nextLesson);
      } else if (e.key === 'r' || e.key === 'R') {
        void handleRestart();
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        handleBpmChange(bpm + 2);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        handleBpmChange(bpm - 2);
      } else if (e.key === 'g' || e.key === 'G') {
        onUpdatePreferences({ enableGuitarRef: !preferences.enableGuitarRef });
      } else if (e.key === 'm' || e.key === 'M') {
        onUpdatePreferences({
          metronomeSound:
            preferences.metronomeSound === 'muted' ? lastNonMutedSoundRef.current : 'muted',
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const recPct = Math.min(100, (elapsedSec / Math.max(1, lesson.recommendedDurationSec)) * 100);

  return (
    <div className="space-y-5">
      {/* Focused Single-Lesson Header */}
      <div className="rounded-2xl border border-[#2d241e] bg-[#181310] p-4 shadow-xl sm:p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={handleBackClick}
              className="mt-0.5 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-[#3a2e25] bg-[#120f0d] px-2.5 font-mono text-[11px] font-semibold text-[#c8b9a6] transition hover:border-amber-500/50 hover:text-[#f5efe6]"
              title="Back to Lessons"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Lessons</span>
            </button>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[#2a211b] px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300 tabular-nums">
                  Lesson #{lesson.lessonNumber} of {totalLessonCount}
                </span>
                <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${categoryMeta.badgeClass}`}>
                  {categoryMeta.label}
                </span>
                <span className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold ${tierMeta.colorClass}`}>
                  {tierMeta.label}
                </span>
                <span className="font-mono text-[10px] text-[#9c8976]">
                  {lesson.moduleId} · {lesson.moduleTitle} ({lesson.partNumber}/4)
                </span>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                <h1 className="font-display text-2xl font-bold tracking-tight text-[#f5efe6] sm:text-3xl">
                  {lesson.title}
                </h1>
                <span className="rounded-md border border-[#3a2e25] bg-[#120f0d] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#d6c5b0]">
                  Key of {lesson.keyCenter}
                </span>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#9c8976]">
                <span
                  className="tracking-tighter text-amber-400"
                  title={`Difficulty ${lesson.difficulty}/4`}
                >
                  {'★'.repeat(lesson.difficulty)}
                  <span className="text-[#3f332a]">{'★'.repeat(4 - lesson.difficulty)}</span>
                </span>
                <span>{lesson.focusTag}</span>
                <span>·</span>
                <span className="text-[#e6d8c6]">Target {lesson.targetBpm} BPM</span>
                <span>·</span>
                <span>{lesson.capoNote}</span>
              </div>
            </div>
          </div>

          {/* Primary Single-Lesson Actions: Mastery Toggle & Prev/Next */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleMasteryClick}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                isCompleted
                  ? 'bg-emerald-500 text-[#120f0d] shadow-[0_0_20px_rgba(52,211,153,0.4)] hover:bg-emerald-400'
                  : 'border border-emerald-400/55 bg-emerald-500/12 text-emerald-200 hover:bg-emerald-500/25'
              }`}
              title="Check off this lesson as mastered (C)"
            >
              {isCompleted ? (
                <>
                  <Check className="h-4 w-4 stroke-[3]" />
                  Mastered
                </>
              ) : (
                <>
                  <Circle className="h-4 w-4" />
                  Mark as Mastered
                </>
              )}
            </button>

            <div className="flex items-center gap-1 rounded-xl border border-[#3a2e25] bg-[#120f0d] p-0.5">
              <button
                type="button"
                disabled={!prevLesson}
                onClick={() => prevLesson && handleNavigateLesson(prevLesson)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-mono text-[10px] font-semibold text-[#c8b9a6] transition hover:bg-[#241d18] hover:text-[#f5efe6] disabled:cursor-not-allowed disabled:opacity-35"
                title={prevLesson ? `Previous: ${prevLesson.title} (←)` : 'First lesson'}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={!nextLesson}
                onClick={() => nextLesson && handleNavigateLesson(nextLesson)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-mono text-[10px] font-semibold text-[#c8b9a6] transition hover:bg-[#241d18] hover:text-[#f5efe6] disabled:cursor-not-allowed disabled:opacity-35"
                title={nextLesson ? `Next: ${nextLesson.title} (→)` : 'Last lesson'}
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Slim Secondary Bar: Elapsed Focus Timer, Save PB, Favorite */}
        <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[#261f1a] pt-3">
          <div className="flex min-w-[210px] flex-1 items-center gap-3">
            <Timer className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <div className="flex items-baseline gap-1.5 font-mono text-xs tabular-nums">
              <span className="font-bold text-[#f5efe6]">{formatTimeMMSS(elapsedSec)}</span>
              <span className="text-[10px] text-[#8d7a67]">
                / rec {formatTimeMMSS(lesson.recommendedDurationSec)}
              </span>
            </div>
            <div className="h-1.5 max-w-[220px] flex-1 overflow-hidden rounded-full bg-[#241d18]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-500"
                style={{ width: `${recPct}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => setElapsedSec(0)}
              title="Reset timer"
              className="rounded p-1 text-[#8d7a67] transition hover:text-[#f5efe6]"
            >
              <RotateCcw className="h-3 w-3" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSavePb}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/12 px-2.5 py-1 font-mono text-[10px] font-bold text-amber-200 transition hover:bg-amber-500/20"
              title="Save current BPM as personal best for this lesson"
            >
              <Trophy className="h-3 w-3" />
              {pbSavedToast
                ? 'Saved!'
                : personalBestBpm
                ? `PB ${personalBestBpm} BPM`
                : 'Save PB'}
            </button>

            <button
              type="button"
              onClick={onToggleFavorite}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#3a2e25] bg-[#120f0d] text-[#8d7a67] transition hover:text-rose-400"
              title={isFavorite ? 'Remove from saved' : 'Save this lesson'}
            >
              <Heart className={`h-3.5 w-3.5 ${isFavorite ? 'fill-rose-400 text-rose-400' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Post-Mastery Banner with Direct Next Lesson CTA */}
      {justMasteredBanner && isCompleted && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/45 bg-emerald-500/12 px-4 py-3 text-sm text-emerald-100">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            <span>
              <strong>{lesson.title}</strong> checked off as mastered!
            </span>
          </div>
          {nextLesson ? (
            <button
              type="button"
              onClick={() => handleNavigateLesson(nextLesson)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-1.5 font-mono text-xs font-bold text-[#120f0d] transition hover:bg-emerald-400"
            >
              Next: {nextLesson.title}
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleBackClick}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/25 px-3 py-1.5 font-mono text-xs font-bold text-emerald-100 hover:bg-emerald-500/35"
            >
              Back to All Lessons
            </button>
          )}
        </div>
      )}

      {/* Main 2-column Studio Workspace */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[420px_minmax(0,1fr)]">
        {/* Left: 150° Pendulum Metronome */}
        <PendulumMetronome
          engine={engine}
          bpm={bpm}
          isPlaying={isPlaying}
          sound={preferences.metronomeSound}
          showEighthTick={preferences.showEighthSubdivision}
          countInEnabled={countInEnabled}
          autoRamp={autoRamp}
          enableGuitarRef={preferences.enableGuitarRef}
          showGuitarControls
          metronomeVolume={preferences.metronomeVolume}
          guitarVolume={preferences.guitarVolume}
          compact
          onTogglePlay={() => void handleTogglePlay()}
          onBpmChange={handleBpmChange}
          onSoundChange={(sound: MetronomeSound) => onUpdatePreferences({ metronomeSound: sound })}
          onToggleEighthTick={() =>
            onUpdatePreferences({ showEighthSubdivision: !preferences.showEighthSubdivision })
          }
          onToggleCountIn={() => setCountInEnabled((v) => !v)}
          onAutoRampChange={(cfg) => {
            setAutoRamp(cfg);
            engine.setAutoRamp(cfg);
          }}
          onToggleGuitarRef={() =>
            onUpdatePreferences({ enableGuitarRef: !preferences.enableGuitarRef })
          }
          onMetronomeVolumeChange={(vol) => onUpdatePreferences({ metronomeVolume: vol })}
          onGuitarVolumeChange={(vol) => onUpdatePreferences({ guitarVolume: vol })}
          onRestart={() => void handleRestart()}
          onVisualFrame={handleVisualFrame}
        />

        {/* Right: Tablature + High-Signal Pareto Focus Cue */}
        <div className="space-y-4">
          <TablatureView
            measures={lesson.measures}
            pickingStyle={preferences.pickingStyle}
            supportsEconomyPicking={lesson.supportsEconomyPicking}
            activeBarIndex={playhead.bar}
            activeSlotIndex={playhead.slot}
            onPickingStyleChange={(style: PickingStyle) =>
              onUpdatePreferences({ pickingStyle: style })
            }
          />

          {/* Single-Lesson Biomechanical Cue Card */}
          <div className="rounded-2xl border border-[#2d241e] bg-gradient-to-br from-[#1d1713] to-[#15110e] p-4">
            <div className="mb-2.5 flex items-center gap-2">
              <Target className="h-4 w-4 text-amber-400" />
              <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-amber-300">
                High-Signal Form Cue · {lesson.focusTag}
              </span>
            </div>

            <p className="text-[15px] leading-relaxed text-[#f5efe6]">{lesson.paretoCue}</p>

            <div className="mt-3 grid gap-3 border-t border-[#261f1a] pt-3 sm:grid-cols-2">
              <div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                  Clean Execution Target
                </span>
                <p className="mt-1 text-xs leading-relaxed text-[#c8b9a6]">{lesson.focusGoal}</p>
              </div>
              <div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#a89581]">
                  Why This Works (80/20 ROI)
                </span>
                <p className="mt-1 text-xs leading-relaxed text-[#9c8976]">{lesson.paretoWhy}</p>
              </div>
            </div>
          </div>

          {/* Keyboard Shortcuts Strip */}
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 rounded-xl border border-[#261f1a] bg-[#14100d] px-4 py-2 font-mono text-[10px] text-[#8d7a67]">
            <span>
              <kbd className="rounded border border-[#3a2e25] bg-[#1e1814] px-1.5 py-0.5 text-[#d6c5b0]">
                Space
              </kbd>{' '}
              Play/Pause
            </span>
            <span>
              <kbd className="rounded border border-[#3a2e25] bg-[#1e1814] px-1.5 py-0.5 text-[#d6c5b0]">
                C
              </kbd>{' '}
              Toggle Mastered
            </span>
            <span>
              <kbd className="rounded border border-[#3a2e25] bg-[#1e1814] px-1.5 py-0.5 text-[#d6c5b0]">
                ←/→
              </kbd>{' '}
              Prev/Next
            </span>
            <span>
              <kbd className="rounded border border-[#3a2e25] bg-[#1e1814] px-1.5 py-0.5 text-[#d6c5b0]">
                R
              </kbd>{' '}
              Restart
            </span>
            <span>
              <kbd className="rounded border border-[#3a2e25] bg-[#1e1814] px-1.5 py-0.5 text-[#d6c5b0]">
                ↑/↓
              </kbd>{' '}
              ±2 BPM
            </span>
            <span>
              <kbd className="rounded border border-[#3a2e25] bg-[#1e1814] px-1.5 py-0.5 text-[#d6c5b0]">
                G
              </kbd>{' '}
              Guitar Ref
            </span>
            <span>
              <kbd className="rounded border border-[#3a2e25] bg-[#1e1814] px-1.5 py-0.5 text-[#d6c5b0]">
                M
              </kbd>{' '}
              Mute Click
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
