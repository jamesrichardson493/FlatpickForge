import type { FretNote, Measure, PickStroke, TabStep } from '../types/practice';

/** Standard guitar tuning MIDI note numbers: 1=high e4, 6=low E2 */
export const STRING_BASE_MIDI: Record<1 | 2 | 3 | 4 | 5 | 6, number> = {
  1: 64, // E4
  2: 59, // B3
  3: 55, // G3
  4: 50, // D3
  5: 45, // A2
  6: 40, // E2
};

export const STRING_LABELS: Record<1 | 2 | 3 | 4 | 5 | 6, string> = {
  1: 'e',
  2: 'B',
  3: 'G',
  4: 'D',
  5: 'A',
  6: 'E',
};

const VALID_PICKS = new Set<string>(['D', 'U', 'H', 'P', 'S']);

export function noteToMidi(stringNum: 1 | 2 | 3 | 4 | 5 | 6, fret: number): number {
  if (stringNum < 1 || stringNum > 6) {
    throw new Error(`Invalid string number: ${stringNum}`);
  }
  if (fret < 0 || fret > 24) {
    throw new Error(`Invalid fret number: ${fret}`);
  }
  return STRING_BASE_MIDI[stringNum] + fret;
}

function parseSingleNote(raw: string, chord: string, index: number): FretNote {
  const parts = raw.split(':');
  if (parts.length !== 2) {
    throw new Error(`Malformed note "${raw}" in chord "${chord}" slot ${index}`);
  }
  const s = Number(parts[0]);
  const f = Number(parts[1]);
  if (!Number.isInteger(s) || s < 1 || s > 6) {
    throw new Error(`String out of range "${raw}" in chord "${chord}" slot ${index}`);
  }
  if (!Number.isInteger(f) || f < 0 || f > 15) {
    throw new Error(`Fret out of range "${raw}" in chord "${chord}" slot ${index}`);
  }
  return { string: s as 1 | 2 | 3 | 4 | 5 | 6, fret: f };
}

/**
 * Parses 8 space-separated eighth-note tokens for a 4/4 measure.
 *
 * Token syntax:
 *  - `.`            → hold / sustain previous note
 *  - `~`            → rest
 *  - `s:f`          → single note (string 1..6, fret 0..15), default strict D/U alternation
 *  - `s:f+s2:f2`    → double-stop or chord strum
 *  - `:P` or `:P/E` → explicit pick/slur stroke (`D`, `U`, `H`, `P`, `S`) and optional economy pick override
 *  - trailing `!`   → accented note
 */
export function parseMeasure(chord: string, pattern: string): Measure {
  const tokens = pattern.trim().split(/\s+/).filter(Boolean);
  if (tokens.length !== 8) {
    throw new Error(
      `Expected 8 eighth-note tokens for chord "${chord}", got ${tokens.length}: "${pattern}"`
    );
  }

  const steps: TabStep[] = tokens.map((rawToken, index) => {
    if (rawToken === '.') {
      return { notes: [], isHold: true };
    }
    if (rawToken === '~') {
      return { notes: [], isRest: true };
    }

    let token = rawToken;
    let accent = false;
    if (token.endsWith('!')) {
      accent = true;
      token = token.slice(0, -1);
    }

    // Separate optional `:P` or `:P/E` suffix.
    // Note tokens themselves have `s:f` (joined by `+`), so split carefully.
    let pick: PickStroke | undefined;
    let economyPick: PickStroke | undefined;

    const lastColonMatch = token.match(/:([DUHPS])(?:\/([DUHPS]))?$/);
    if (lastColonMatch) {
      const p1 = lastColonMatch[1];
      const p2 = lastColonMatch[2];
      if (!VALID_PICKS.has(p1)) {
        throw new Error(`Invalid pick stroke "${p1}" in "${rawToken}"`);
      }
      pick = p1 as PickStroke;
      if (p2) {
        if (!VALID_PICKS.has(p2)) {
          throw new Error(`Invalid economy pick stroke "${p2}" in "${rawToken}"`);
        }
        economyPick = p2 as PickStroke;
      }
      token = token.slice(0, token.length - lastColonMatch[0].length);
    } else {
      pick = index % 2 === 0 ? 'D' : 'U';
    }

    const noteTokens = token.split('+').filter(Boolean);
    if (noteTokens.length === 0) {
      throw new Error(`Empty note token "${rawToken}" in chord "${chord}"`);
    }

    const notes = noteTokens.map((nt) => parseSingleNote(nt, chord, index));

    const step: TabStep = { notes, pick };
    if (economyPick) step.economyPick = economyPick;
    if (accent) step.accent = true;
    return step;
  });

  return { chord, steps };
}
