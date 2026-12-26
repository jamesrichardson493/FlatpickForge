import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, Flame, Gauge, Library, Music2 } from 'lucide-react';
import type { PracticeSessionLog, UserPreferences, UserProgress } from './types/practice';
import { ALL_ROUTINES, getRoutineById } from './data/routines';
import {
  computeStreakDays,
  getParetoRecommendation,
  loadProgress,
  recordSession,
  saveProgress,
  toggleFavorite,
} from './utils/storage';
import { RoutineLibrary } from './components/RoutineLibrary';
import { PracticeStudio } from './components/PracticeStudio';
import { StandaloneMetronome } from './components/StandaloneMetronome';
import { ProgressView } from './components/ProgressView';

type AppView = 'library' | 'studio' | 'metronome' | 'progress';

export default function App() {
  const [progress, setProgress] = useState<UserProgress>(() => loadProgress());
  const [activeView, setActiveView] = useState<AppView>('library');
  const [activeRoutineId, setActiveRoutineId] = useState<string>(ALL_ROUTINES[0].id);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  const activeRoutine = useMemo(
    () => getRoutineById(activeRoutineId) ?? ALL_ROUTINES[0],
    [activeRoutineId]
  );

  const nextRecommendation = useMemo(
    () => getParetoRecommendation(ALL_ROUTINES, progress).routine,
    [progress]
  );

  const streakDays = useMemo(
    () => computeStreakDays(progress.sessions),
    [progress.sessions]
  );

  const handleStartRoutine = useCallback((routineId: string) => {
    setActiveRoutineId(routineId);
    setActiveView('studio');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleToggleFavorite = useCallback((routineId: string) => {
    setProgress((prev) => toggleFavorite(prev, routineId));
  }, []);

  const handleUpdatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setProgress((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...patch },
    }));
  }, []);

  const handleSessionComplete = useCallback((log: PracticeSessionLog) => {
    setProgress((prev) => recordSession(prev, log));
  }, []);

  const navItems: { id: AppView; label: string; icon: React.ReactNode }[] = [
    { id: 'library', label: 'Routines (24)', icon: <Library className="h-4 w-4" /> },
    { id: 'studio', label: 'Practice Studio', icon: <Music2 className="h-4 w-4" /> },
    { id: 'metronome', label: '150° Metronome', icon: <Gauge className="h-4 w-4" /> },
    { id: 'progress', label: 'Progress', icon: <BarChart3 className="h-4 w-4" /> },
  ];

  return (
    <div className="luthier-bg min-h-screen bg-[#120f0d] text-[#f5efe6]">
      {/* Sticky top navigation bar */}
      <header className="sticky top-0 z-40 border-b border-[#261f1a] bg-[#120f0d]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          {/* Brand */}
          <button
            onClick={() => setActiveView('library')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/40 bg-gradient-to-br from-amber-500/25 to-orange-900/30 shadow-inner">
              <svg viewBox="0 0 24 24" className="h-5 w-5 text-amber-300" fill="none">
                <path
                  d="M12 3C7.5 3 4.5 6.3 4.5 10.2C4.5 14.8 9.2 19.6 12 21.5C14.8 19.6 19.5 14.8 19.5 10.2C19.5 6.3 16.5 3 12 3Z"
                  fill="currentColor"
                  fillOpacity="0.25"
                  stroke="currentColor"
                  strokeWidth="1.8"
                />
                <path
                  d="M12 7L12 15.5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <circle cx="12" cy="11.5" r="2" fill="currentColor" />
              </svg>
            </div>
            <div>
              <div className="font-display text-lg font-bold leading-none tracking-tight text-[#f5efe6]">
                Flatpick Forge
              </div>
              <div className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-amber-400/80">
                10-Min Bluegrass Engine
              </div>
            </div>
          </button>

          {/* Navigation tabs */}
          <nav className="flex flex-wrap items-center gap-1 rounded-xl border border-[#2a221c] bg-[#181310] p-1">
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveView(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-amber-500/20 text-amber-200 shadow-sm'
                      : 'text-[#9c8976] hover:bg-[#221b16] hover:text-[#f5efe6]'
                  }`}
                >
                  {item.icon}
                  <span className="hidden sm:inline">{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Streak indicator */}
          <div className="hidden items-center gap-2 md:flex">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#2d241e] bg-[#181310] px-3 py-1 font-mono text-xs font-semibold text-[#d6c5b0]">
              <Flame
                className={`h-3.5 w-3.5 ${streakDays > 0 ? 'text-orange-400' : 'text-[#6e5f52]'}`}
              />
              <span>{streakDays}d streak</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main content container */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeView === 'library' && (
          <RoutineLibrary
            routines={ALL_ROUTINES}
            progress={progress}
            onStartRoutine={handleStartRoutine}
            onToggleFavorite={handleToggleFavorite}
          />
        )}

        {activeView === 'studio' && (
          <PracticeStudio
            routine={activeRoutine}
            preferences={progress.preferences}
            personalBest={progress.personalBests[activeRoutine.id]}
            nextRecommendedRoutine={
              nextRecommendation.id !== activeRoutine.id ? nextRecommendation : undefined
            }
            onUpdatePreferences={handleUpdatePreferences}
            onSessionComplete={handleSessionComplete}
            onBackToLibrary={() => setActiveView('library')}
            onLaunchRoutine={handleStartRoutine}
          />
        )}

        {activeView === 'metronome' && (
          <StandaloneMetronome
            defaultSound={progress.preferences.metronomeSound}
            defaultEighthTick={progress.preferences.showEighthSubdivision}
            defaultVolume={progress.preferences.metronomeVolume}
            onSoundPrefChange={(metronomeSound) => handleUpdatePreferences({ metronomeSound })}
            onEighthPrefChange={(showEighthSubdivision) =>
              handleUpdatePreferences({ showEighthSubdivision })
            }
            onVolumePrefChange={(metronomeVolume) => handleUpdatePreferences({ metronomeVolume })}
          />
        )}

        {activeView === 'progress' && (
          <ProgressView
            routines={ALL_ROUTINES}
            progress={progress}
            onStartRoutine={handleStartRoutine}
            onImportProgress={(imported) => setProgress(imported)}
          />
        )}
      </main>
    </div>
  );
}
