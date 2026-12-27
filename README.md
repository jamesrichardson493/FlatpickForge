# Flatpick Forge

High-signal **single-lesson bluegrass flatpicking & crosspicking practice app** built for intermediate+ guitarists looking to build speed and precision one focused topic at a time.

## Features

- **96 Standalone Single Lessons (24 Series × 4 Parts)** across 6 pillars (`16` lessons per category):
  - **Crosspicking** (`CP-01` – `CP-04`) with **Strict (`D-U-D-U`) vs Economy (`D-D-U`)** pick-direction toggle
  - **Flatpicking Speed** (`FP-01` – `FP-04`) — Pareto speed bursts, USX string-crossing, fiddle cascades, and 200 BPM conditioning
  - **Bluegrass Vocabulary** (`BV-01` – `BV-04`) — G-runs, chromatics, slurs, and floating open-string licks
  - **Fiddle-Tune DNA** (`FT-01` – `FT-04`) — G Mixolydian, D, C, and modal A minor
  - **Rhythm & Lead Blend** (`RL-01` – `RL-04`) — boom-chuck, bass walks, fill-in licks, kickoffs, and tag endings
  - **Precision & Dynamics** (`PR-01` – `PR-04`) — string skipping, backbeat ghosting, 3-over-4 motifs, and the Audition Gauntlet
- **Independent Mastery Check-Off & Calm Progression**:
  - One focused topic per screen with direct **`Mark as Mastered` / `✓ Mastered`** toggle (`C`), inline checkboxes in the grouped Lesson Library, and **`← Prev` / `Next →`** navigation (`←`/`→`).
  - Elapsed focus timer with recommended target and post-mastery **`Next Lesson →`** banner (no forced multi-stage auto-jumps).
- **150° Sweeping Visual Pendulum Metronome**: Smooth 60fps mechanical arc sweeping `-75°` to `+75°` synced to a lookahead Web Audio engine with Woodblock, Rimclick, **2&4 Bluegrass Chop**, and Mute modes, plus dynamic BPM counterweight, Tap Tempo, 8th-note tick, 4-beat count-in, and Auto-Ramp (`+2/+4 BPM` every `4/8` bars).
- **Synchronized 6-String Tablature & Acoustic Guitar Reference**: Live playhead column highlighting paired with synthesized Karplus-Strong acoustic steel-string reference playback.
- **Progress Tracking & Legacy Migration**: Local-first Personal Best BPM per lesson, daily practice streaks, category mastery bars (`done/16`), clickable session log, JSON backup import/export, and automatic migration from legacy routine progress.

## Keyboard Shortcuts (Practice Studio)

`Space` Play/Pause · `C` Toggle Mastered · `←/→` Prev/Next Lesson · `R` Restart · `↑/↓` ±2 BPM · `G` Toggle Guitar Ref · `M` Mute/Unmute Click

## How to Run

```bash
npm install
npm run dev
```

- **Live App (GitHub Pages):** https://jamesrichardson493.github.io/FlatpickForge/
- **Repository:** https://github.com/jamesrichardson493/FlatpickForge
- **Local URL:** `http://localhost:5175`
- **Tests:** `npm test`
- **Production Build:** `npm run build`
