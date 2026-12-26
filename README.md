# Flatpick Forge

High-signal **10-minute bluegrass flatpicking & crosspicking practice app** built for intermediate+ guitarists looking to maximize speed and precision per minute (Pareto 80/20 design).

## Features

- **24 Progressive 10-Minute Routines (96 Unique Exercises)** across 6 pillars:
  - Crosspicking (`CP-01` – `CP-04`) with **Strict (`D-U-D-U`) vs Economy (`D-D-U`)** pick-direction toggle
  - Flatpicking Speed (`FP-01` – `FP-04`) including Pareto speed bursts, USX string-crossing, and 200 BPM conditioning
  - Bluegrass Vocabulary (`BV-01` – `BV-04`) — G-runs, chromatics, slurs, and floating open-string licks
  - Fiddle-Tune DNA (`FT-01` – `FT-04`) — G Mixolydian, D, C, and modal A minor
  - Rhythm & Lead Blend (`RL-01` – `RL-04`) — boom-chuck, bass walks, fill-ins, kickoffs, and tag endings
  - Precision & Dynamics (`PR-01` – `PR-04`) — string skipping, backbeat ghosting, 3-over-4 motifs, and the Audition Gauntlet
- **150° Sweeping Visual Pendulum Metronome**: Smooth 60fps mechanical arc sweeping `-75°` to `+75°` synced to a lookahead Web Audio engine with Woodblock, Rimclick, and **2&4 Bluegrass Chop** sounds, plus dynamic BPM counterweight, Tap Tempo, 8th-note tick, 4-beat count-in, and Auto-Ramp (`+2/+4 BPM` every 4/8 bars).
- **Synchronized 6-String Tablature & Acoustic Guitar Reference**: Live playhead column highlighting paired with synthesized Karplus-Strong acoustic steel-string reference playback.
- **Progress Tracking & Pareto Daily Picker**: Local-first Personal Best BPM tracking, daily practice streaks, category mastery bars, favorites, and JSON backup import/export.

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
