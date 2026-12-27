import { useCallback, useEffect, useState } from 'react';
import { Flame, Gauge, Sparkles } from 'lucide-react';
import type { AutoRampConfig, MetronomeSound } from '../types/practice';
import type { PracticeAudioEngine } from '../audio/PracticeAudioEngine';
import { clampBpm } from '../audio/metronomeMath';
import { PendulumMetronome } from './PendulumMetronome';

interface StandaloneMetronomeProps {
  engine: PracticeAudioEngine;
  defaultSound: MetronomeSound;
  defaultEighthTick: boolean;
  defaultVolume: number;
  onSoundPrefChange: (sound: MetronomeSound) => void;
  onEighthPrefChange: (enabled: boolean) => void;
  onVolumePrefChange: (vol: number) => void;
}

const BLUEGRASS_PRESETS = [
  { label: 'Slow Roll', bpm: 92, desc: 'Tone & crosspick precision' },
  { label: 'Pocket Groove', bpm: 112, desc: 'Boom-chuck & clean G-runs' },
  { label: 'Jam Standard', bpm: 136, desc: 'Classic fiddle-tune circle' },
  { label: 'Driving', bpm: 164, desc: 'Festival momentum' },
  { label: 'Burner', bpm: 196, desc: 'High-velocity flatpicking' },
  { label: 'Warp Speed', bpm: 220, desc: 'Over-speed burst ceiling' },
];

export function StandaloneMetronome({
  engine,
  defaultSound,
  defaultEighthTick,
  defaultVolume,
  onSoundPrefChange,
  onEighthPrefChange,
  onVolumePrefChange,
}: StandaloneMetronomeProps) {
  const [bpm, setBpm] = useState(136);
  const [isPlaying, setIsPlaying] = useState(false);
  const [sound, setSound] = useState<MetronomeSound>(defaultSound);
  const [showEighthTick, setShowEighthTick] = useState(defaultEighthTick);
  const [countInEnabled, setCountInEnabled] = useState(false);
  const [volume, setVolume] = useState(defaultVolume);
  const [autoRamp, setAutoRamp] = useState<AutoRampConfig>({
    enabled: false,
    bpmStep: 2,
    everyBars: 4,
  });

  useEffect(() => {
    engine.stop();
    engine.setEnableGuitarRef(false);
    engine.setMeasures([]);
    engine.setBpm(136);
    engine.setSound(defaultSound);
    engine.setShowEighthTick(defaultEighthTick);
    engine.setMetronomeVolume(defaultVolume);
    engine.setCountInEnabled(false);
    engine.setCallbacks({
      onBpmAutoRamp: (nextBpm) => setBpm(nextBpm),
    });
    return () => {
      engine.stop();
    };
  }, [engine]);

  const handleTogglePlay = useCallback(async () => {
    if (isPlaying) {
      engine.stop();
      setIsPlaying(false);
    } else {
      await engine.start({ skipCountIn: !countInEnabled, bpm });
      setIsPlaying(true);
    }
  }, [isPlaying, engine, countInEnabled, bpm]);

  const handleBpmChange = useCallback(
    (next: number) => {
      const c = clampBpm(next);
      setBpm(c);
      engine.setBpm(c);
    },
    [engine]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        void handleTogglePlay();
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        handleBpmChange(bpm + 2);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        handleBpmChange(bpm - 2);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleTogglePlay, handleBpmChange, bpm]);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#f5efe6] sm:text-3xl">
            150° Sweeping Metronome
          </h1>
          <p className="mt-1 text-sm text-[#a89581]">
            Full -75° to +75° mechanical pendulum synced to a sample-accurate Web Audio clock.
            Space to play, ↑/↓ to nudge BPM.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-mono text-[11px] font-semibold text-amber-300">
          <Sparkles className="h-3.5 w-3.5" />
          Try &ldquo;2&amp;4 Chop&rdquo; for mandolin backbeat
        </div>
      </div>

      <PendulumMetronome
        engine={engine}
        bpm={bpm}
        isPlaying={isPlaying}
        sound={sound}
        showEighthTick={showEighthTick}
        countInEnabled={countInEnabled}
        autoRamp={autoRamp}
        metronomeVolume={volume}
        onTogglePlay={() => void handleTogglePlay()}
        onBpmChange={handleBpmChange}
        onSoundChange={(s) => {
          setSound(s);
          engine.setSound(s);
          onSoundPrefChange(s);
        }}
        onToggleEighthTick={() => {
          const next = !showEighthTick;
          setShowEighthTick(next);
          engine.setShowEighthTick(next);
          onEighthPrefChange(next);
        }}
        onToggleCountIn={() => {
          const next = !countInEnabled;
          setCountInEnabled(next);
          engine.setCountInEnabled(next);
        }}
        onAutoRampChange={(cfg) => {
          setAutoRamp(cfg);
          engine.setAutoRamp(cfg);
        }}
        onMetronomeVolumeChange={(v) => {
          setVolume(v);
          engine.setMetronomeVolume(v);
          onVolumePrefChange(v);
        }}
      />

      {/* Quick bluegrass tempo ladder */}
      <div className="rounded-2xl border border-[#2d241e] bg-[#181310] p-4">
        <div className="mb-3 flex items-center gap-2">
          <Gauge className="h-4 w-4 text-amber-400" />
          <h2 className="font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#c8b9a6]">
            Bluegrass Tempo Presets
          </h2>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {BLUEGRASS_PRESETS.map((preset) => {
            const active = bpm === preset.bpm;
            return (
              <button
                key={preset.bpm}
                type="button"
                onClick={() => handleBpmChange(preset.bpm)}
                className={`rounded-xl border p-3 text-left transition ${
                  active
                    ? 'border-amber-400/60 bg-amber-500/15'
                    : 'border-[#2d241e] bg-[#14100d] hover:border-amber-500/35 hover:bg-[#1b1511]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#f5efe6]">{preset.label}</span>
                  <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-amber-300">
                    {preset.bpm >= 190 && <Flame className="h-3 w-3 text-orange-400" />}
                    {preset.bpm}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#9c8976]">{preset.desc}</p>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
