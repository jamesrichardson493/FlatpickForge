import type { Measure, PickingStyle, PickStroke } from '../types/practice';
import { STRING_LABELS } from '../data/tabBuilder';

interface TablatureViewProps {
  measures: Measure[];
  pickingStyle: PickingStyle;
  supportsEconomyPicking: boolean;
  activeBarIndex: number;
  activeSlotIndex: number;
  onPickingStyleChange: (style: PickingStyle) => void;
}

const STRING_ORDER: (1 | 2 | 3 | 4 | 5 | 6)[] = [1, 2, 3, 4, 5, 6];
const BEAT_LABELS = ['1', '&', '2', '&', '3', '&', '4', '&'];

function renderPickGlyph(stroke: PickStroke | undefined): {
  symbol: string;
  title: string;
  className: string;
} {
  switch (stroke) {
    case 'D':
      return { symbol: '⊓', title: 'Downstroke', className: 'text-amber-300 font-bold' };
    case 'U':
      return { symbol: '∨', title: 'Upstroke', className: 'text-sky-300 font-bold' };
    case 'H':
      return { symbol: 'H', title: 'Hammer-on', className: 'text-emerald-300 font-bold text-[10px]' };
    case 'P':
      return { symbol: 'P', title: 'Pull-off', className: 'text-emerald-300 font-bold text-[10px]' };
    case 'S':
      return { symbol: 'S', title: 'Slide', className: 'text-violet-300 font-bold text-[10px]' };
    default:
      return { symbol: '·', title: '', className: 'text-[#4a3e35]' };
  }
}

export function TablatureView({
  measures,
  pickingStyle,
  supportsEconomyPicking,
  activeBarIndex,
  activeSlotIndex,
  onPickingStyleChange,
}: TablatureViewProps) {
  // Split measures into clean 2-bar rows
  const rows: { measure: Measure; globalIndex: number }[][] = [];
  for (let i = 0; i < measures.length; i += 2) {
    const chunk: { measure: Measure; globalIndex: number }[] = [
      { measure: measures[i], globalIndex: i },
    ];
    if (measures[i + 1]) {
      chunk.push({ measure: measures[i + 1], globalIndex: i + 1 });
    }
    rows.push(chunk);
  }

  return (
    <div className="rounded-2xl border border-[#2d241e] bg-[#181310] p-4 shadow-xl">
      {/* Header + pick legend + economy toggle */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#261f1a] pb-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-[#c8b9a6]">
            6-String Tablature
          </span>
          <div className="flex items-center gap-2.5 text-[11px] text-[#9c8976]">
            <span className="inline-flex items-center gap-1">
              <span className="font-mono font-bold text-amber-300">⊓</span> Down
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="font-mono font-bold text-sky-300">∨</span> Up
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="font-mono font-bold text-emerald-300">H/P</span> Slur
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-sm border border-amber-400 bg-amber-500/25" />
              Accent
            </span>
          </div>
        </div>

        {supportsEconomyPicking && (
          <div className="flex items-center rounded-lg border border-[#3a2e25] bg-[#120f0d] p-0.5">
            <button
              onClick={() => onPickingStyleChange('strict')}
              className={`rounded-md px-2.5 py-1 font-mono text-[10px] font-semibold transition ${
                pickingStyle === 'strict'
                  ? 'bg-amber-500/20 text-amber-200'
                  : 'text-[#8d7a67] hover:text-[#e6d8c6]'
              }`}
            >
              Strict D-U-D-U
            </button>
            <button
              onClick={() => onPickingStyleChange('economy')}
              className={`rounded-md px-2.5 py-1 font-mono text-[10px] font-semibold transition ${
                pickingStyle === 'economy'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-[#8d7a67] hover:text-[#e6d8c6]'
              }`}
            >
              Economy D-D-U
            </button>
          </div>
        )}
      </div>

      {/* Measure rows */}
      <div className="space-y-5 overflow-x-auto pb-1">
        {rows.map((row, rowIdx) => (
          <div key={rowIdx} className="grid min-w-[540px] grid-cols-1 gap-4 lg:grid-cols-2">
            {row.map(({ measure, globalIndex }) => {
              const isActiveBar = activeBarIndex === globalIndex;
              return (
                <div
                  key={globalIndex}
                  className={`rounded-xl border p-3 transition-colors ${
                    isActiveBar
                      ? 'border-amber-500/45 bg-[#201914]'
                      : 'border-[#261f1a] bg-[#14100d]'
                  }`}
                >
                  {/* Bar header with chord symbol */}
                  <div className="mb-2 flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-bold text-amber-300">
                        {measure.chord}
                      </span>
                      <span className="font-mono text-[10px] text-[#7a6958]">
                        Bar {globalIndex + 1}
                      </span>
                    </div>
                    {isActiveBar && (
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(245,158,11,0.9)]" />
                    )}
                  </div>

                  {/* Beat ruler */}
                  <div className="grid grid-cols-[22px_repeat(8,minmax(0,1fr))] items-center gap-x-0.5 pb-1">
                    <span />
                    {BEAT_LABELS.map((b, sIdx) => {
                      const isColActive = isActiveBar && activeSlotIndex === sIdx;
                      return (
                        <div
                          key={sIdx}
                          className={`text-center font-mono text-[10px] transition-colors ${
                            isColActive
                              ? 'font-bold text-amber-300'
                              : sIdx % 2 === 0
                              ? 'font-semibold text-[#c8b9a6]'
                              : 'text-[#6e5f52]'
                          }`}
                        >
                          {b}
                        </div>
                      );
                    })}
                  </div>

                  {/* 6 Guitar Strings */}
                  <div className="relative space-y-0">
                    {STRING_ORDER.map((stringNum) => (
                      <div
                        key={stringNum}
                        className="relative grid h-[22px] grid-cols-[22px_repeat(8,minmax(0,1fr))] items-center gap-x-0.5"
                      >
                        {/* String name */}
                        <span className="font-mono text-[10px] font-semibold text-[#8d7a67]">
                          {STRING_LABELS[stringNum]}
                        </span>

                        {/* Continuous horizontal string line */}
                        <div
                          className="pointer-events-none absolute right-0 left-[20px] top-1/2 -translate-y-1/2"
                          style={{
                            height: stringNum >= 4 ? '1.5px' : '1px',
                            backgroundColor:
                              stringNum >= 5 ? '#4e4034' : stringNum >= 3 ? '#3f342a' : '#332922',
                          }}
                        />

                        {measure.steps.map((step, slotIdx) => {
                          const note = step.notes.find((n) => n.string === stringNum);
                          const isColActive = isActiveBar && activeSlotIndex === slotIdx;
                          const isHold = step.isHold;
                          const isSlur =
                            step.pick === 'H' || step.pick === 'P' || step.pick === 'S';

                          return (
                            <div
                              key={slotIdx}
                              className={`relative z-10 flex h-full items-center justify-center rounded-sm transition-colors ${
                                isColActive ? 'bg-amber-400/15' : ''
                              }`}
                            >
                              {note !== undefined && (
                                <span
                                  className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded px-0.5 font-mono text-[11px] font-bold leading-none transition-transform ${
                                    isColActive
                                      ? 'scale-110 bg-amber-400 text-[#120f0d] shadow-[0_0_10px_rgba(245,158,11,0.7)]'
                                      : step.accent
                                      ? 'border border-amber-400/80 bg-[#2d2115] text-amber-200'
                                      : isSlur
                                      ? 'border border-emerald-400/50 bg-[#15241f] text-emerald-200'
                                      : 'border border-[#47382c] bg-[#1e1814] text-[#f5efe6]'
                                  }`}
                                >
                                  {note.fret}
                                </span>
                              )}
                              {note === undefined && isHold && stringNum === 3 && (
                                <span className="font-mono text-[10px] text-[#6a5b4d]">—</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  {/* Pick-direction row */}
                  <div className="mt-1.5 grid grid-cols-[22px_repeat(8,minmax(0,1fr))] items-center gap-x-0.5 border-t border-[#241d18] pt-1.5">
                    <span className="font-mono text-[9px] text-[#6e5f52]">pk</span>
                    {measure.steps.map((step, slotIdx) => {
                      const isColActive = isActiveBar && activeSlotIndex === slotIdx;
                      const activePick =
                        supportsEconomyPicking && pickingStyle === 'economy' && step.economyPick
                          ? step.economyPick
                          : step.pick;
                      const glyph = renderPickGlyph(activePick);
                      const showEconDiff =
                        supportsEconomyPicking &&
                        pickingStyle === 'economy' &&
                        step.economyPick &&
                        step.economyPick !== step.pick;

                      return (
                        <div
                          key={slotIdx}
                          title={glyph.title}
                          className={`flex h-5 items-center justify-center rounded font-mono text-xs leading-none transition ${
                            isColActive ? 'bg-amber-400/20' : ''
                          } ${glyph.className} ${
                            showEconDiff ? 'underline decoration-sky-400/80 underline-offset-2' : ''
                          }`}
                        >
                          {step.isHold || step.isRest ? (
                            <span className="text-[10px] text-[#4d4137]">
                              {step.isRest ? '𝄽' : '·'}
                            </span>
                          ) : (
                            glyph.symbol
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
