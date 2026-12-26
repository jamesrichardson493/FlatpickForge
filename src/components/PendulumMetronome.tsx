import { useEffect, useMemo, useRef } from 'react';
import {
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Volume2,
  VolumeX,
  Guitar,
  TrendingUp,
} from 'lucide-react';
import type { AutoRampConfig, MetronomeSound } from '../types/practice';
import {
  clampBpm,
  computeBeatFlash,
  computePendulumAngle,
  computeWeightPosition,
  PENDULUM_MAX_ANGLE_DEG,
  PENDULUM_TOTAL_SWEEP_DEG,
} from '../audio/metronomeMath';
import type { AudioVisualSnapshot, PracticeAudioEngine } from '../audio/PracticeAudioEngine';

interface PendulumMetronomeProps {
  engine: PracticeAudioEngine;
  bpm: number;
  isPlaying: boolean;
  sound: MetronomeSound;
  showEighthTick: boolean;
  countInEnabled: boolean;
  autoRamp: AutoRampConfig;
  enableGuitarRef?: boolean;
  showGuitarControls?: boolean;
  metronomeVolume: number;
  guitarVolume?: number;
  compact?: boolean;
  onTogglePlay: () => void;
  onBpmChange: (nextBpm: number) => void;
  onSoundChange: (sound: MetronomeSound) => void;
  onToggleEighthTick: () => void;
  onToggleCountIn: () => void;
  onAutoRampChange: (config: AutoRampConfig) => void;
  onToggleGuitarRef?: () => void;
  onMetronomeVolumeChange: (vol: number) => void;
  onGuitarVolumeChange?: (vol: number) => void;
  onRestart?: () => void;
  onVisualFrame?: (snapshot: AudioVisualSnapshot) => void;
}

const SOUND_OPTIONS: { id: MetronomeSound; label: string }[] = [
  { id: 'woodblock', label: 'Wood' },
  { id: 'rimclick', label: 'Rim' },
  { id: 'bluegrass-chop', label: '2&4 Chop' },
  { id: 'muted', label: 'Mute' },
];

const AUTO_RAMP_PRESETS: { id: string; label: string; config: AutoRampConfig }[] = [
  { id: 'off', label: 'Off', config: { enabled: false, bpmStep: 2, everyBars: 4 } },
  { id: '2-4', label: '+2 / 4 bars', config: { enabled: true, bpmStep: 2, everyBars: 4 } },
  { id: '4-4', label: '+4 / 4 bars', config: { enabled: true, bpmStep: 4, everyBars: 4 } },
  { id: '2-8', label: '+2 / 8 bars', config: { enabled: true, bpmStep: 2, everyBars: 8 } },
];

// SVG geometry centered at pivot (200, 232)
const PIVOT_X = 200;
const PIVOT_Y = 232;
const ARC_RADIUS = 178;
const ROD_LENGTH = 186;

function polarToSvg(angleDeg: number, radius: number): { x: number; y: number } {
  // 0 deg = straight up (12 o'clock)
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: PIVOT_X + radius * Math.sin(rad),
    y: PIVOT_Y - radius * Math.cos(rad),
  };
}

function buildArcPath(startDeg: number, endDeg: number, radius: number): string {
  const s = polarToSvg(startDeg, radius);
  const e = polarToSvg(endDeg, radius);
  return `M ${s.x.toFixed(2)} ${s.y.toFixed(2)} A ${radius} ${radius} 0 0 1 ${e.x.toFixed(2)} ${e.y.toFixed(2)}`;
}

export function PendulumMetronome({
  engine,
  bpm,
  isPlaying,
  sound,
  showEighthTick,
  countInEnabled,
  autoRamp,
  enableGuitarRef = false,
  showGuitarControls = false,
  metronomeVolume,
  guitarVolume = 0.55,
  compact = false,
  onTogglePlay,
  onBpmChange,
  onSoundChange,
  onToggleEighthTick,
  onToggleCountIn,
  onAutoRampChange,
  onToggleGuitarRef,
  onMetronomeVolumeChange,
  onGuitarVolumeChange,
  onRestart,
  onVisualFrame,
}: PendulumMetronomeProps) {
  const armRef = useRef<SVGGElement | null>(null);
  const leftGlowRef = useRef<SVGCircleElement | null>(null);
  const rightGlowRef = useRef<SVGCircleElement | null>(null);
  const centerGlowRef = useRef<SVGCircleElement | null>(null);
  const beatDotRefs = useRef<(HTMLDivElement | null)[]>([null, null, null, null]);
  const countInBadgeRef = useRef<HTMLDivElement | null>(null);
  const tapTimesRef = useRef<number[]>([]);
  const onVisualFrameRef = useRef(onVisualFrame);
  onVisualFrameRef.current = onVisualFrame;

  // Build exact 150-degree graduated tick marks once
  const ticks = useMemo(() => {
    const items: { angle: number; major: boolean; label?: string }[] = [];
    for (let deg = -PENDULUM_MAX_ANGLE_DEG; deg <= PENDULUM_MAX_ANGLE_DEG; deg += 5) {
      const major = deg % 15 === 0;
      const showLabel = deg === -75 || deg === -45 || deg === 0 || deg === 45 || deg === 75;
      items.push({
        angle: deg,
        major,
        label: showLabel ? (deg === 0 ? '0°' : `${deg > 0 ? '+' : ''}${deg}°`) : undefined,
      });
    }
    return items;
  }, []);

  const sweepArcPath = useMemo(
    () => buildArcPath(-PENDULUM_MAX_ANGLE_DEG, PENDULUM_MAX_ANGLE_DEG, ARC_RADIUS),
    []
  );
  const innerArcPath = useMemo(
    () => buildArcPath(-PENDULUM_MAX_ANGLE_DEG, PENDULUM_MAX_ANGLE_DEG, ARC_RADIUS - 14),
    []
  );
  const leftApex = useMemo(() => polarToSvg(-PENDULUM_MAX_ANGLE_DEG, ARC_RADIUS), []);
  const rightApex = useMemo(() => polarToSvg(PENDULUM_MAX_ANGLE_DEG, ARC_RADIUS), []);
  const centerApex = useMemo(() => polarToSvg(0, ARC_RADIUS), []);

  // Physical counterweight bob slides downward along rod as BPM climbs
  const weightNorm = computeWeightPosition(bpm);
  const bobY = PIVOT_Y - ROD_LENGTH * (1 - weightNorm);

  // 60fps requestAnimationFrame loop mutating SVG refs directly (zero React re-renders!)
  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      const snap = engine.getVisualSnapshot();
      const angle = snap.isRunning ? snap.angleDeg : computePendulumAngle(0);

      if (armRef.current) {
        armRef.current.setAttribute('transform', `rotate(${angle.toFixed(2)} ${PIVOT_X} ${PIVOT_Y})`);
      }

      if (snap.isRunning) {
        const flash = computeBeatFlash(snap.continuousBeat, 4);
        if (leftGlowRef.current) {
          leftGlowRef.current.setAttribute('opacity', (0.12 + flash.leftIntensity * 0.88).toFixed(2));
          leftGlowRef.current.setAttribute(
            'fill',
            flash.isBeatOne && flash.leftIntensity > 0.1 ? '#34d399' : '#f59e0b'
          );
        }
        if (rightGlowRef.current) {
          rightGlowRef.current.setAttribute('opacity', (0.12 + flash.rightIntensity * 0.88).toFixed(2));
          rightGlowRef.current.setAttribute('fill', '#f59e0b');
        }
        if (centerGlowRef.current) {
          centerGlowRef.current.setAttribute(
            'opacity',
            (0.18 + flash.centerIntensity * 0.72).toFixed(2)
          );
        }

        // Beat indicator dots
        for (let i = 0; i < 4; i++) {
          const el = beatDotRefs.current[i];
          if (!el) continue;
          const active = snap.isCountIn ? snap.countInBeat - 1 === i : snap.currentBeatInBar === i;
          if (active) {
            el.style.transform = 'scale(1.22)';
            el.style.backgroundColor = snap.isCountIn
              ? '#38bdf8'
              : i === 0
              ? '#34d399'
              : '#f59e0b';
            el.style.boxShadow = snap.isCountIn
              ? '0 0 12px rgba(56,189,248,0.8)'
              : i === 0
              ? '0 0 12px rgba(52,211,153,0.85)'
              : '0 0 12px rgba(245,158,11,0.75)';
          } else {
            el.style.transform = 'scale(1)';
            el.style.backgroundColor = '#2d241e';
            el.style.boxShadow = 'none';
          }
        }

        if (countInBadgeRef.current) {
          if (snap.isCountIn) {
            countInBadgeRef.current.textContent = `COUNT-IN  ${snap.countInBeat}`;
            countInBadgeRef.current.style.opacity = '1';
          } else {
            countInBadgeRef.current.style.opacity = '0';
          }
        }
      } else {
        if (leftGlowRef.current) leftGlowRef.current.setAttribute('opacity', '0.18');
        if (rightGlowRef.current) rightGlowRef.current.setAttribute('opacity', '0.18');
        if (centerGlowRef.current) centerGlowRef.current.setAttribute('opacity', '0.22');
        for (let i = 0; i < 4; i++) {
          const el = beatDotRefs.current[i];
          if (!el) continue;
          el.style.transform = 'scale(1)';
          el.style.backgroundColor = '#2d241e';
          el.style.boxShadow = 'none';
        }
        if (countInBadgeRef.current) {
          countInBadgeRef.current.style.opacity = '0';
        }
      }

      onVisualFrameRef.current?.(snap);
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [engine]);

  const handleTapTempo = () => {
    const now = performance.now();
    const recent = tapTimesRef.current.filter((t) => now - t < 2400);
    recent.push(now);
    tapTimesRef.current = recent;

    if (recent.length >= 2) {
      const diffs: number[] = [];
      for (let i = 1; i < recent.length; i++) {
        diffs.push(recent[i] - recent[i - 1]);
      }
      const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      if (avgMs > 200) {
        onBpmChange(clampBpm(60000 / avgMs));
      }
    }
  };

  const activeRampId =
    !autoRamp.enabled ? 'off' : `${autoRamp.bpmStep}-${autoRamp.everyBars}`;

  return (
    <div className="rounded-2xl border border-[#2d241e] bg-gradient-to-b from-[#1e1814] to-[#15110e] p-4 shadow-2xl">
      {/* Header badge */}
      <div className="mb-1 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.8)]" />
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-amber-300/90">
            {PENDULUM_TOTAL_SWEEP_DEG}° Sweep Metronome
          </span>
        </div>
        <div
          ref={countInBadgeRef}
          className="rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 font-mono text-[11px] font-bold tracking-wider text-sky-300 transition-opacity duration-150"
          style={{ opacity: 0 }}
        >
          COUNT-IN 1
        </div>
      </div>

      {/* Hero 150-degree sweeping SVG dial */}
      <div className={`relative mx-auto w-full ${compact ? 'max-w-[390px]' : 'max-w-[520px]'}`}>
        <svg viewBox="0 0 400 264" className="h-auto w-full overflow-visible select-none">
          <defs>
            <linearGradient id="brassRod" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#92400e" />
              <stop offset="35%" stopColor="#fde68a" />
              <stop offset="65%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
            <linearGradient id="bobGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="50%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
            <radialGradient id="housingGlow" cx="50%" cy="85%" r="65%">
              <stop offset="0%" stopColor="rgba(245, 158, 11, 0.14)" />
              <stop offset="100%" stopColor="rgba(245, 158, 11, 0)" />
            </radialGradient>
            <filter id="softGlow" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Subtle warm radial chamber */}
          <path
            d={`M ${PIVOT_X} ${PIVOT_Y} L ${leftApex.x} ${leftApex.y} A ${ARC_RADIUS} ${ARC_RADIUS} 0 0 1 ${rightApex.x} ${rightApex.y} Z`}
            fill="url(#housingGlow)"
          />

          {/* Outer & inner 150-degree arcs */}
          <path
            d={sweepArcPath}
            fill="none"
            stroke="#3a2e25"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d={innerArcPath}
            fill="none"
            stroke="#2a211b"
            strokeWidth="1.5"
            strokeDasharray="3 5"
          />

          {/* Sector guide lines at -75° and +75° */}
          <line
            x1={PIVOT_X}
            y1={PIVOT_Y}
            x2={leftApex.x}
            y2={leftApex.y}
            stroke="#2d241e"
            strokeWidth="1"
            strokeDasharray="4 6"
          />
          <line
            x1={PIVOT_X}
            y1={PIVOT_Y}
            x2={rightApex.x}
            y2={rightApex.y}
            stroke="#2d241e"
            strokeWidth="1"
            strokeDasharray="4 6"
          />
          <line
            x1={PIVOT_X}
            y1={PIVOT_Y}
            x2={centerApex.x}
            y2={centerApex.y}
            stroke="#2d241e"
            strokeWidth="1"
            strokeDasharray="2 5"
          />

          {/* Degree tick marks across exact 150° sweep */}
          {ticks.map((t) => {
            const outer = polarToSvg(t.angle, ARC_RADIUS + (t.major ? 4 : 0));
            const inner = polarToSvg(t.angle, ARC_RADIUS - (t.major ? 14 : 7));
            const labelPos = polarToSvg(t.angle, ARC_RADIUS - 28);
            return (
              <g key={t.angle}>
                <line
                  x1={inner.x}
                  y1={inner.y}
                  x2={outer.x}
                  y2={outer.y}
                  stroke={t.angle === 0 ? '#38bdf8' : t.major ? '#c8b9a6' : '#57473a'}
                  strokeWidth={t.major ? 2 : 1}
                  strokeLinecap="round"
                />
                {t.label && (
                  <text
                    x={labelPos.x}
                    y={labelPos.y + 3}
                    textAnchor="middle"
                    fill={t.angle === 0 ? '#7dd3fc' : '#a89581'}
                    className="font-mono text-[9px] font-semibold"
                  >
                    {t.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Beat strike lanterns at -75°, 0°, and +75° */}
          <g>
            <circle
              ref={leftGlowRef}
              cx={leftApex.x}
              cy={leftApex.y}
              r="11"
              fill="#f59e0b"
              opacity="0.18"
              filter="url(#softGlow)"
            />
            <circle
              cx={leftApex.x}
              cy={leftApex.y}
              r="4.5"
              fill="#120f0d"
              stroke="#fbbf24"
              strokeWidth="1.5"
            />
            <text
              x={leftApex.x}
              y={leftApex.y + 22}
              textAnchor="middle"
              fill="#d6c5b0"
              className="font-mono text-[9px] font-bold tracking-wider"
            >
              1 · 3
            </text>
          </g>

          <g>
            <circle
              ref={centerGlowRef}
              cx={centerApex.x}
              cy={centerApex.y}
              r="7.5"
              fill="#38bdf8"
              opacity="0.22"
              filter="url(#softGlow)"
            />
            <circle
              cx={centerApex.x}
              cy={centerApex.y}
              r="3"
              fill="#38bdf8"
              opacity="0.8"
            />
            <text
              x={centerApex.x}
              y={centerApex.y - 12}
              textAnchor="middle"
              fill="#7dd3fc"
              className="font-mono text-[8.5px] font-semibold uppercase tracking-[0.14em]"
            >
              &amp; upstroke
            </text>
          </g>

          <g>
            <circle
              ref={rightGlowRef}
              cx={rightApex.x}
              cy={rightApex.y}
              r="11"
              fill="#f59e0b"
              opacity="0.18"
              filter="url(#softGlow)"
            />
            <circle
              cx={rightApex.x}
              cy={rightApex.y}
              r="4.5"
              fill="#120f0d"
              stroke="#fbbf24"
              strokeWidth="1.5"
            />
            <text
              x={rightApex.x}
              y={rightApex.y + 22}
              textAnchor="middle"
              fill="#d6c5b0"
              className="font-mono text-[9px] font-bold tracking-wider"
            >
              2 · 4
            </text>
          </g>

          {/* Animated brass pendulum arm & dynamic BPM counterweight */}
          <g
            ref={armRef}
            transform={`rotate(${computePendulumAngle(0)} ${PIVOT_X} ${PIVOT_Y})`}
          >
            {/* Subtle shadow behind rod */}
            <line
              x1={PIVOT_X}
              y1={PIVOT_Y + 12}
              x2={PIVOT_X}
              y2={PIVOT_Y - ROD_LENGTH}
              stroke="rgba(0,0,0,0.45)"
              strokeWidth="7"
              strokeLinecap="round"
            />
            {/* Tapered brass rod */}
            <polygon
              points={`${PIVOT_X - 3.6},${PIVOT_Y + 8} ${PIVOT_X + 3.6},${PIVOT_Y + 8} ${PIVOT_X + 1.4},${PIVOT_Y - ROD_LENGTH} ${PIVOT_X - 1.4},${PIVOT_Y - ROD_LENGTH}`}
              fill="url(#brassRod)"
            />
            {/* Tip jewel */}
            <circle cx={PIVOT_X} cy={PIVOT_Y - ROD_LENGTH} r="4" fill="#fef3c7" stroke="#b45309" strokeWidth="1" />
            {/* Movable trapezoidal counterweight bob (lower = faster BPM) */}
            <g transform={`translate(${PIVOT_X}, ${bobY})`}>
              <path
                d="M -17 -12 L 17 -12 L 12 13 L -12 13 Z"
                fill="url(#bobGrad)"
                stroke="#fef3c7"
                strokeWidth="0.9"
                opacity="0.96"
              />
              <line x1="-11" y1="-2" x2="11" y2="-2" stroke="#78350f" strokeWidth="1.4" />
              <line x1="-9" y1="5" x2="9" y2="5" stroke="#fef3c7" strokeWidth="0.8" opacity="0.5" />
            </g>
          </g>

          {/* Machined ebony/brass pivot cap */}
          <circle cx={PIVOT_X} cy={PIVOT_Y} r="15" fill="#1a1410" stroke="#d97706" strokeWidth="2.5" />
          <circle cx={PIVOT_X} cy={PIVOT_Y} r="6" fill="#fbbf24" />
          <circle cx={PIVOT_X} cy={PIVOT_Y} r="2.2" fill="#78350f" />
        </svg>
      </div>

      {/* Live BPM & beat dots */}
      <div className="mt-1 flex flex-col items-center">
        <div className="flex items-baseline gap-2">
          <span className="font-mono text-4xl font-bold tracking-tight text-[#f5efe6] tabular-nums">
            {bpm}
          </span>
          <span className="font-mono text-xs font-semibold uppercase tracking-[0.18em] text-amber-400/90">
            BPM
          </span>
          {autoRamp.enabled && (
            <span className="ml-1 inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
              <TrendingUp className="h-3 w-3" />+{autoRamp.bpmStep}/{autoRamp.everyBars}b
            </span>
          )}
        </div>

        {/* 4-beat LED dots */}
        <div className="mt-2.5 flex items-center gap-3.5">
          {[1, 2, 3, 4].map((beat, idx) => (
            <div key={beat} className="flex flex-col items-center gap-1">
              <div
                ref={(el) => {
                  beatDotRefs.current[idx] = el;
                }}
                className="h-3 w-3 rounded-full bg-[#2d241e] transition-transform duration-75"
              />
              <span className="font-mono text-[10px] text-[#8d7a67]">{beat}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Primary transport controls */}
      <div className="mt-4 flex items-center justify-center gap-2">
        <button
          onClick={() => onBpmChange(clampBpm(bpm - 5))}
          className="flex h-9 w-10 items-center justify-center rounded-lg border border-[#3a2e25] bg-[#1b1511] font-mono text-xs font-semibold text-[#c8b9a6] transition hover:border-amber-500/40 hover:text-amber-200 active:scale-95"
          title="Decrease 5 BPM"
        >
          -5
        </button>
        <button
          onClick={() => onBpmChange(clampBpm(bpm - 1))}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#3a2e25] bg-[#1b1511] text-[#c8b9a6] transition hover:border-amber-500/40 hover:text-amber-200 active:scale-95"
          title="Decrease 1 BPM"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <button
          onClick={onTogglePlay}
          className={`flex h-11 min-w-[118px] items-center justify-center gap-2 rounded-xl px-5 font-semibold shadow-lg transition active:scale-[0.98] ${
            isPlaying
              ? 'border border-amber-400/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/25'
              : 'bg-gradient-to-b from-amber-400 to-amber-600 text-[#120f0d] hover:from-amber-300 hover:to-amber-500'
          }`}
        >
          {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
          <span>{isPlaying ? 'Pause' : 'Play'}</span>
        </button>

        <button
          onClick={() => onBpmChange(clampBpm(bpm + 1))}
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#3a2e25] bg-[#1b1511] text-[#c8b9a6] transition hover:border-amber-500/40 hover:text-amber-200 active:scale-95"
          title="Increase 1 BPM"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={() => onBpmChange(clampBpm(bpm + 5))}
          className="flex h-9 w-10 items-center justify-center rounded-lg border border-[#3a2e25] bg-[#1b1511] font-mono text-xs font-semibold text-[#c8b9a6] transition hover:border-amber-500/40 hover:text-amber-200 active:scale-95"
          title="Increase 5 BPM"
        >
          +5
        </button>
      </div>

      {/* BPM slider */}
      <div className="mt-3.5 px-1">
        <input
          type="range"
          min={50}
          max={240}
          value={bpm}
          onChange={(e) => onBpmChange(Number(e.target.value))}
          className="brass-slider w-full"
          aria-label="Tempo BPM"
        />
        <div className="mt-1 flex justify-between font-mono text-[10px] text-[#7a6958]">
          <span>50</span>
          <span>Jam 136</span>
          <span>Burner 196</span>
          <span>240</span>
        </div>
      </div>

      {/* Utility row: Tap, Restart, Sound, Options */}
      <div className="mt-3.5 space-y-2.5 border-t border-[#261f1a] pt-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {SOUND_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              onClick={() => onSoundChange(opt.id)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                sound === opt.id
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                  : 'border-[#2d241e] bg-[#181310] text-[#9c8976] hover:text-[#f5efe6]'
              }`}
            >
              {opt.label}
            </button>
          ))}
          <button
            onClick={handleTapTempo}
            className="ml-auto rounded-lg border border-[#3a2e25] bg-[#1b1511] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#c8b9a6] transition hover:border-amber-500/40 hover:text-amber-200 active:scale-95"
          >
            TAP
          </button>
          {onRestart && (
            <button
              onClick={onRestart}
              className="rounded-lg border border-[#3a2e25] bg-[#1b1511] p-1.5 text-[#c8b9a6] transition hover:border-amber-500/40 hover:text-amber-200"
              title="Restart stage (R)"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={onToggleEighthTick}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              showEighthTick
                ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                : 'border-[#2d241e] bg-[#181310] text-[#9c8976] hover:text-[#f5efe6]'
            }`}
          >
            8th &amp; Tick
          </button>
          <button
            onClick={onToggleCountIn}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              countInEnabled
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                : 'border-[#2d241e] bg-[#181310] text-[#9c8976] hover:text-[#f5efe6]'
            }`}
          >
            4-Beat Count-In
          </button>
          {showGuitarControls && onToggleGuitarRef && (
            <button
              onClick={onToggleGuitarRef}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                enableGuitarRef
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                  : 'border-[#2d241e] bg-[#181310] text-[#9c8976] hover:text-[#f5efe6]'
              }`}
            >
              <Guitar className="h-3 w-3" />
              Guitar Ref
            </button>
          )}
        </div>

        {/* Auto-Ramp selector */}
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium text-[#8d7a67]">Auto-Ramp:</span>
          <div className="flex flex-wrap gap-1">
            {AUTO_RAMP_PRESETS.map((preset) => (
              <button
                key={preset.id}
                onClick={() => onAutoRampChange(preset.config)}
                className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-medium transition ${
                  activeRampId === preset.id
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#2d241e] bg-[#181310] text-[#8d7a67] hover:text-[#e6d8c6]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Volume controls */}
        <div className="grid grid-cols-1 gap-2 pt-1 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-[11px] text-[#9c8976]">
            {metronomeVolume === 0 || sound === 'muted' ? (
              <VolumeX className="h-3.5 w-3.5 shrink-0 text-[#7a6958]" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            )}
            <span className="w-9 shrink-0">Click</span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={metronomeVolume}
              onChange={(e) => onMetronomeVolumeChange(Number(e.target.value))}
              className="brass-slider flex-1"
            />
          </label>
          {showGuitarControls && onGuitarVolumeChange && (
            <label className="flex items-center gap-2 text-[11px] text-[#9c8976]">
              <Guitar className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
              <span className="w-9 shrink-0">Gtr</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={guitarVolume}
                onChange={(e) => onGuitarVolumeChange(Number(e.target.value))}
                className="brass-slider flex-1"
              />
            </label>
          )}
        </div>
      </div>
    </div>
  );
}
