import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  Play,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Unlock,
} from 'lucide-react';
import type {
  AutoRampConfig,
  MetronomeSound,
  PickingStyle,
  PracticeSessionLog,
  Routine,
  SessionRating,
  UserPreferences,
} from '../types/practice';
import { CATEGORY_META, TIER_META } from '../data/routines';
import { PracticeAudioEngine, type AudioVisualSnapshot } from '../audio/PracticeAudioEngine';
import { clampBpm, formatTimeMMSS } from '../audio/metronomeMath';
import { PendulumMetronome } from './PendulumMetronome';
import { TablatureView } from './TablatureView';

interface PracticeStudioProps {
  routine: Routine;
  preferences: UserPreferences;
  personalBest?: number;
  nextRecommendedRoutine?: Routine;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onSessionComplete: (log: PracticeSessionLog) => void;
  onBackToLibrary: () => void;
  onLaunchRoutine: (routineId: string) => void;
}

export function PracticeStudio({
  routine,
  preferences,
  personalBest,
  nextRecommendedRoutine,
  onUpdatePreferences,
  onSessionComplete,
  onBackToLibrary,
  onLaunchRoutine,
}: PracticeStudioProps) {
  const engine = useMemo(() => new PracticeAudioEngine(), []);

  const [stageIndex, setStageIndex] = useState(0);
  const [stageRemainingSec, setStageRemainingSec] = useState<number>(
    routine.stages[0].durationSeconds
  );
  const [tempoOffset, setTempoOffset] = useState(0);
  const [stageLocked, setStageLocked] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [countInEnabled, setCountInEnabled] = useState(true);
  const [autoRamp, setAutoRamp] = useState<AutoRampConfig>({
    enabled: routine.stages[0].suggestedAutoRamp,
    bpmStep: 2,
    everyBars: 4,
  });

  const [bpm, setBpm] = useState(() => clampBpm(routine.stages[0].targetBpm));
  const [peakBpmReached, setPeakBpmReached] = useState(() =>
    clampBpm(routine.stages[0].targetBpm)
  );
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [stageUpBanner, setStageUpBanner] = useState<string | null>(null);
  const [showCompleteModal, setShowCompleteModal] = useState(false);
  const [rating, setRating] = useState<SessionRating>('clean');
  const [sessionNotes, setSessionNotes] = useState('');
  const [sessionSaved, setSessionSaved] = useState(false);

  // Sync playhead state without re-rendering 60 times a second (only when bar/slot changes!)
  const [playhead, setPlayhead] = useState({ bar: -1, slot: -1 });
  const lastPlayheadRef = useRef({ bar: -1, slot: -1 });
  const bannerTimerRef = useRef<number | null>(null);

  const activeStage = routine.stages[stageIndex];
  const categoryMeta = CATEGORY_META[routine.category];
  const tierMeta = TIER_META[routine.tier];

  // Reset studio state cleanly whenever user picks a different routine
  useEffect(() => {
    engine.stop();
    setIsPlaying(false);
    setStageIndex(0);
    setStageRemainingSec(routine.stages[0].durationSeconds);
    setTempoOffset(0);
    setStageLocked(false);
    const startBpm = clampBpm(routine.stages[0].targetBpm);
    setBpm(startBpm);
    setPeakBpmReached(startBpm);
    setElapsedSeconds(0);
    setShowCompleteModal(false);
    setSessionSaved(false);
    setRating('clean');
    setSessionNotes('');
    setPlayhead({ bar: -1, slot: -1 });
    lastPlayheadRef.current = { bar: -1, slot: -1 };
    const initRamp: AutoRampConfig = {
      enabled: routine.stages[0].suggestedAutoRamp,
      bpmStep: 2,
      everyBars: 4,
    };
    setAutoRamp(initRamp);

    engine.setMeasures(routine.stages[0].measures);
    engine.setBpm(startBpm);
    engine.setAutoRamp(initRamp);
  }, [routine, engine]);

  // Keep engine configured with latest preferences & callbacks
  useEffect(() => {
    engine.setSound(preferences.metronomeSound);
    engine.setShowEighthTick(preferences.showEighthSubdivision);
    engine.setEnableGuitarRef(preferences.enableGuitarRef);
    engine.setMetronomeVolume(preferences.metronomeVolume);
    engine.setGuitarVolume(preferences.guitarVolume);
    engine.setCountInEnabled(countInEnabled);
    engine.setCallbacks({
      onBpmAutoRamp: (nextBpm) => {
        setBpm(nextBpm);
        setPeakBpmReached((prev) => Math.max(prev, nextBpm));
      },
    });
  }, [engine, preferences, countInEnabled]);

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      engine.dispose();
    };
  }, [engine]);

  const showStageBanner = useCallback((label: string) => {
    setStageUpBanner(label);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setStageUpBanner(null), 2600);
  }, []);

  const switchToStage = useCallback(
    async (nextIdx: number, autoResume = isPlaying, offsetOverride = tempoOffset) => {
      const clampedIdx = Math.max(0, Math.min(3, nextIdx));
      const stage = routine.stages[clampedIdx];
      const nextBpm = clampBpm(stage.targetBpm + offsetOverride);
      const nextRamp: AutoRampConfig = {
        enabled: stage.suggestedAutoRamp,
        bpmStep: 2,
        everyBars: 4,
      };

      setStageIndex(clampedIdx);
      setStageRemainingSec(stage.durationSeconds);
      setBpm(nextBpm);
      setPeakBpmReached((prev) => Math.max(prev, nextBpm));
      setAutoRamp(nextRamp);
      setPlayhead({ bar: -1, slot: -1 });
      lastPlayheadRef.current = { bar: -1, slot: -1 };

      engine.setMeasures(stage.measures);
      engine.setAutoRamp(nextRamp);
      engine.setBpm(nextBpm);

      if (autoResume) {
        await engine.start({ skipCountIn: false, bpm: nextBpm, resetBarCount: true });
        setIsPlaying(true);
      }
    },
    [routine, isPlaying, tempoOffset, engine]
  );

  // 1-second timer countdown driving automatic 10-minute progression
  useEffect(() => {
    if (!isPlaying || showCompleteModal) return;

    const id = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
      setStageRemainingSec((prev) => {
        if (stageLocked) return prev;
        if (prev > 1) return prev - 1;

        // Stage reached 0:00!
        if (stageIndex < 3) {
          const nextIdx = stageIndex + 1;
          const nextStage = routine.stages[nextIdx];
          showStageBanner(`Stage ${nextIdx + 1}: ${nextStage.phaseLabel}`);
          void switchToStage(nextIdx, true);
          return nextStage.durationSeconds;
        } else {
          // Entire 10-minute routine completed!
          engine.stop();
          setIsPlaying(false);
          setShowCompleteModal(true);
          return 0;
        }
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [isPlaying, stageLocked, stageIndex, routine, switchToStage, engine, showCompleteModal]);

  const totalRemainingSec = useMemo(() => {
    let sum = stageRemainingSec;
    for (let i = stageIndex + 1; i < 4; i++) {
      sum += routine.stages[i].durationSeconds;
    }
    return sum;
  }, [stageIndex, stageRemainingSec, routine]);

  const totalProgressPct = Math.min(100, Math.max(0, ((600 - totalRemainingSec) / 600) * 100));

  const handleTogglePlay = useCallback(async () => {
    if (isPlaying) {
      engine.stop();
      setIsPlaying(false);
      setPlayhead({ bar: -1, slot: -1 });
      lastPlayheadRef.current = { bar: -1, slot: -1 };
    } else {
      engine.setMeasures(activeStage.measures);
      engine.setAutoRamp(autoRamp);
      await engine.start({ skipCountIn: !countInEnabled, bpm, resetBarCount: true });
      setIsPlaying(true);
    }
  }, [isPlaying, engine, activeStage, autoRamp, countInEnabled, bpm]);

  const handleBpmChange = useCallback(
    (nextBpm: number) => {
      const clamped = clampBpm(nextBpm);
      setBpm(clamped);
      setPeakBpmReached((prev) => Math.max(prev, clamped));
      engine.setBpm(clamped);
    },
    [engine]
  );

  const handleTempoOffsetChange = useCallback(
    (nextOffset: number) => {
      const clampedOffset = Math.max(-30, Math.min(40, nextOffset));
      setTempoOffset(clampedOffset);
      const nextBpm = clampBpm(activeStage.targetBpm + clampedOffset);
      setBpm(nextBpm);
      engine.setBpm(nextBpm);
    },
    [activeStage, engine]
  );

  const handleVisualFrame = useCallback((snap: AudioVisualSnapshot) => {
    const bar = snap.isRunning && !snap.isCountIn ? snap.currentBarIndex : -1;
    const slot = snap.isRunning && !snap.isCountIn ? snap.currentSlotIndex : -1;
    if (bar !== lastPlayheadRef.current.bar || slot !== lastPlayheadRef.current.slot) {
      lastPlayheadRef.current = { bar, slot };
      setPlayhead({ bar, slot });
    }
  }, []);

  const handleRestartStage = useCallback(async () => {
    setStageRemainingSec(activeStage.durationSeconds);
    const resetBpm = clampBpm(activeStage.targetBpm + tempoOffset);
    setBpm(resetBpm);
    engine.setBpm(resetBpm);
    if (isPlaying) {
      await engine.start({ skipCountIn: !countInEnabled, bpm: resetBpm, resetBarCount: true });
    }
  }, [activeStage, tempoOffset, engine, isPlaying, countInEnabled]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        showCompleteModal ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        void handleTogglePlay();
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        handleBpmChange(bpm + 2);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        handleBpmChange(bpm - 2);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        if (stageIndex > 0) void switchToStage(stageIndex - 1);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        if (stageIndex < 3) void switchToStage(stageIndex + 1);
      } else if (e.key === 'g' || e.key === 'G') {
        onUpdatePreferences({ enableGuitarRef: !preferences.enableGuitarRef });
      } else if (e.key === 'r' || e.key === 'R') {
        void handleRestartStage();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showCompleteModal,
    handleTogglePlay,
    handleBpmChange,
    bpm,
    stageIndex,
    switchToStage,
    preferences.enableGuitarRef,
    onUpdatePreferences,
    handleRestartStage,
  ]);

  const handleSaveSession = () => {
    if (sessionSaved) return;
    const log: PracticeSessionLog = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      routineId: routine.id,
      completedAt: new Date().toISOString(),
      durationSeconds: Math.max(60, elapsedSeconds || 600),
      peakBpm: peakBpmReached,
      tempoOffset,
      rating,
      notes: sessionNotes.trim() || undefined,
    };
    onSessionComplete(log);
    setSessionSaved(true);
  };

  return (
    <div className="space-y-5">
      {/* Top Routine Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <button
            onClick={() => {
              engine.stop();
              setIsPlaying(false);
              onBackToLibrary();
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#a89581] transition hover:text-amber-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All 24 Routines
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-bold text-amber-400">{routine.id}</span>
            <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${categoryMeta.badgeClass}`}>
              {categoryMeta.label}
            </span>
            <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${tierMeta.colorClass}`}>
              {tierMeta.label}
            </span>
            <span className="rounded-full border border-[#3a2e25] bg-[#1a1511] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#d6c5b0]">
              Key of {routine.key}
            </span>
            {personalBest && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                <Trophy className="h-3 w-3" />
                PB {personalBest}
              </span>
            )}
          </div>
          <h1 className="font-display text-2xl font-bold text-[#f5efe6] sm:text-3xl">
            {routine.title}
          </h1>
          <p className="text-sm text-[#a89581]">{routine.subtitle}</p>
        </div>

        {/* 10:00 Master Countdown + Finish button */}
        <div className="flex items-center gap-3 rounded-2xl border border-[#2d241e] bg-[#181310] px-4 py-3">
          <div>
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8d7a67]">
              <Clock className="h-3 w-3 text-amber-400" />
              Routine Clock
            </div>
            <div className="mt-0.5 font-mono text-2xl font-bold text-[#f5efe6] tabular-nums">
              {formatTimeMMSS(totalRemainingSec)}
              <span className="ml-1.5 text-xs font-normal text-[#7a6958]">/ 10:00</span>
            </div>
          </div>
          <button
            onClick={() => {
              engine.stop();
              setIsPlaying(false);
              setShowCompleteModal(true);
            }}
            className="rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
          >
            Finish &amp; Log
          </button>
        </div>
      </div>

      {/* Stage-Up transition toast */}
      {stageUpBanner && (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2.5 text-sm font-semibold text-amber-200 shadow-lg">
          <Sparkles className="h-4 w-4 text-amber-300" />
          <span>Advancing → {stageUpBanner}</span>
        </div>
      )}

      {/* 4-Stage Progressive Difficulty Stepper + Global Tempo Offset */}
      <div className="rounded-2xl border border-[#2d241e] bg-[#181310] p-3.5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#c8b9a6]">
              10-Min Difficulty Ramp
            </span>
            <span className="font-mono text-[11px] text-amber-300">
              {routine.stages[0].targetBpm + tempoOffset} →{' '}
              {routine.stages[3].targetBpm + tempoOffset} BPM
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Global Tempo Offset */}
            <div className="flex items-center gap-1.5 rounded-lg border border-[#2d241e] bg-[#120f0d] px-2.5 py-1">
              <span className="text-[11px] text-[#8d7a67]">Offset:</span>
              <button
                onClick={() => handleTempoOffsetChange(tempoOffset - 5)}
                className="rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#c8b9a6] hover:bg-[#241d18] hover:text-amber-200"
              >
                -5
              </button>
              <span
                className={`min-w-[38px] text-center font-mono text-xs font-bold ${
                  tempoOffset === 0
                    ? 'text-[#c8b9a6]'
                    : tempoOffset > 0
                    ? 'text-emerald-300'
                    : 'text-sky-300'
                }`}
              >
                {tempoOffset > 0 ? `+${tempoOffset}` : tempoOffset}
              </span>
              <button
                onClick={() => handleTempoOffsetChange(tempoOffset + 5)}
                className="rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#c8b9a6] hover:bg-[#241d18] hover:text-amber-200"
              >
                +5
              </button>
            </div>

            {/* Lock Stage toggle */}
            <button
              onClick={() => setStageLocked((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                stageLocked
                  ? 'border-amber-400/50 bg-amber-500/15 text-amber-200'
                  : 'border-[#2d241e] bg-[#120f0d] text-[#9c8976] hover:text-[#f5efe6]'
              }`}
              title="Freeze on current stage to loop a tricky passage"
            >
              {stageLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
              {stageLocked ? 'Stage Locked' : 'Auto-Advance'}
            </button>
          </div>
        </div>

        {/* 10-minute overall progress bar */}
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-[#241d18]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-amber-400 to-orange-500 transition-all duration-500"
            style={{ width: `${totalProgressPct}%` }}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
          {routine.stages.map((st, idx) => {
            const isActive = idx === stageIndex;
            const isDone = idx < stageIndex;
            const effectiveStageBpm = clampBpm(st.targetBpm + tempoOffset);
            return (
              <button
                key={st.stageNumber}
                onClick={() => void switchToStage(idx)}
                className={`rounded-xl border p-2.5 text-left transition ${
                  isActive
                    ? 'border-amber-400/65 bg-amber-500/12 shadow-[0_0_20px_rgba(245,158,11,0.1)]'
                    : isDone
                    ? 'border-emerald-500/25 bg-emerald-500/5 hover:border-emerald-500/45'
                    : 'border-[#261f1a] bg-[#14100d] hover:border-[#3e3127]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`font-mono text-[10px] font-bold uppercase tracking-wider ${
                      isActive
                        ? 'text-amber-300'
                        : isDone
                        ? 'text-emerald-300'
                        : 'text-[#8d7a67]'
                    }`}
                  >
                    {idx + 1}. {st.phaseLabel}
                  </span>
                  <span className="font-mono text-[10px] font-semibold text-[#d6c5b0]">
                    {effectiveStageBpm}
                  </span>
                </div>
                <div className="mt-1 truncate text-xs font-semibold text-[#f5efe6]">
                  {st.title}
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10px] text-[#8d7a67]">
                  <span className="font-mono">
                    {isActive
                      ? formatTimeMMSS(stageRemainingSec)
                      : formatTimeMMSS(st.durationSeconds)}
                  </span>
                  {st.suggestedAutoRamp && (
                    <span className="inline-flex items-center gap-0.5 text-emerald-300">
                      <TrendingUp className="h-2.5 w-2.5" />
                      Ramp
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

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
          onRestart={() => void handleRestartStage()}
          onVisualFrame={handleVisualFrame}
        />

        {/* Right: Tablature + High-Signal Pareto Coaching */}
        <div className="space-y-4">
          <TablatureView
            measures={activeStage.measures}
            pickingStyle={preferences.pickingStyle}
            supportsEconomyPicking={activeStage.supportsEconomyPicking}
            activeBarIndex={playhead.bar}
            activeSlotIndex={playhead.slot}
            onPickingStyleChange={(style: PickingStyle) =>
              onUpdatePreferences({ pickingStyle: style })
            }
          />

          {/* Stage Biomechanical Cue Card */}
          <div className="rounded-2xl border border-[#2d241e] bg-gradient-to-br from-[#1d1713] to-[#15110e] p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="h-4 w-4 text-amber-400" />
                <span className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-amber-300">
                  High-Signal Form Cue · Stage {activeStage.stageNumber}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={stageIndex === 0}
                  onClick={() => void switchToStage(stageIndex - 1)}
                  className="inline-flex h-7 items-center gap-0.5 rounded-lg border border-[#3a2e25] bg-[#1a1410] px-2 text-[11px] font-medium text-[#c8b9a6] transition hover:border-amber-500/40 hover:text-amber-200 disabled:opacity-35"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </button>
                <button
                  disabled={stageIndex === 3}
                  onClick={() => void switchToStage(stageIndex + 1)}
                  className="inline-flex h-7 items-center gap-0.5 rounded-lg border border-[#3a2e25] bg-[#1a1410] px-2 text-[11px] font-medium text-[#c8b9a6] transition hover:border-amber-500/40 hover:text-amber-200 disabled:opacity-35"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <p className="text-[15px] leading-relaxed text-[#f5efe6]">{activeStage.paretoCue}</p>

            <div className="mt-3 grid gap-3 border-t border-[#261f1a] pt-3 sm:grid-cols-2">
              <div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-emerald-300">
                  Clean Execution Target
                </span>
                <p className="mt-1 text-xs leading-relaxed text-[#c8b9a6]">
                  {activeStage.focusGoal}
                </p>
              </div>
              <div>
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#a89581]">
                  Why This Works (80/20 ROI)
                </span>
                <p className="mt-1 text-xs leading-relaxed text-[#9c8976]">{routine.paretoWhy}</p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#261f1a] pt-2.5 text-[11px] text-[#7a6958]">
              <span>Capo tip: {routine.capoNote}</span>
              <span className="font-mono">
                Keys: [Space] Play · [↑/↓] ±2 BPM · [←/→] Stage · [G] Gtr · [R] Restart
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Session Complete Modal */}
      {showCompleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-amber-500/35 bg-[#191410] p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-[#f5efe6]">
                  {totalRemainingSec === 0 ? '10-Minute Routine Complete!' : 'Log Practice Session'}
                </h2>
                <p className="text-xs text-[#a89581]">
                  {routine.id} · {routine.title}
                </p>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-[#2a221c] bg-[#130f0c] p-3">
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#8d7a67]">Peak BPM</span>
                <div className="font-mono text-2xl font-bold text-amber-300">{peakBpmReached}</div>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-wider text-[#8d7a67]">Time Logged</span>
                <div className="font-mono text-2xl font-bold text-[#f5efe6]">
                  {formatTimeMMSS(Math.max(elapsedSeconds, totalRemainingSec === 0 ? 600 : elapsedSeconds))}
                </div>
              </div>
            </div>

            {!sessionSaved ? (
              <>
                <div className="mt-4">
                  <label className="text-xs font-semibold text-[#c8b9a6]">
                    How clean was your precision at peak tempo?
                  </label>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'clean', label: 'Clean', active: 'border-emerald-400 bg-emerald-500/20 text-emerald-200' },
                        { id: 'mostly-clean', label: 'Mostly Clean', active: 'border-amber-400 bg-amber-500/20 text-amber-200' },
                        { id: 'needs-work', label: 'Needs Work', active: 'border-rose-400 bg-rose-500/20 text-rose-200' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => setRating(opt.id)}
                        className={`rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                          rating === opt.id
                            ? opt.active
                            : 'border-[#312720] bg-[#130f0c] text-[#9c8976] hover:text-[#f5efe6]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#7a6958]">
                    &ldquo;Clean&rdquo; and &ldquo;Mostly Clean&rdquo; update your Personal Best BPM.
                  </p>
                </div>

                <div className="mt-4">
                  <label className="text-xs font-semibold text-[#c8b9a6]">Quick note (optional)</label>
                  <textarea
                    value={sessionNotes}
                    onChange={(e) => setSessionNotes(e.target.value)}
                    placeholder="e.g., Upstroke cross on bar 3 felt super loose today..."
                    rows={2}
                    className="mt-1.5 w-full rounded-xl border border-[#312720] bg-[#130f0c] px-3 py-2 text-xs text-[#f5efe6] placeholder-[#6b5c4f] focus:border-amber-500/50 focus:outline-none"
                  />
                </div>

                <div className="mt-5 flex items-center gap-2.5">
                  <button
                    onClick={() => setShowCompleteModal(false)}
                    className="flex-1 rounded-xl border border-[#3a2e25] bg-[#1c1612] px-4 py-2.5 text-sm font-medium text-[#c8b9a6] transition hover:text-[#f5efe6]"
                  >
                    Keep Practicing
                  </button>
                  <button
                    onClick={handleSaveSession}
                    className="flex-1 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 px-4 py-2.5 text-sm font-bold text-[#120f0d] transition hover:from-amber-300 hover:to-amber-500"
                  >
                    Save Session
                  </button>
                </div>
              </>
            ) : (
              <div className="mt-5 space-y-3">
                <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-center text-sm font-semibold text-emerald-200">
                  Saved to your Practice Log!
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    onClick={onBackToLibrary}
                    className="flex-1 rounded-xl border border-[#3a2e25] bg-[#1c1612] px-4 py-2.5 text-sm font-medium text-[#c8b9a6] transition hover:text-[#f5efe6]"
                  >
                    Back to Library
                  </button>
                  {nextRecommendedRoutine && (
                    <button
                      onClick={() => onLaunchRoutine(nextRecommendedRoutine.id)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-amber-400 to-amber-600 px-4 py-2.5 text-sm font-bold text-[#120f0d] transition hover:from-amber-300 hover:to-amber-500"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Next: {nextRecommendedRoutine.id}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
