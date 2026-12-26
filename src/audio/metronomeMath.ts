/**
 * Exact 150-degree sweeping pendulum metronome math.
 * Total sweep = 150° (-75° left apex on Beats 1 & 3, +75° right apex on Beats 2 & 4).
 */
export const PENDULUM_MAX_ANGLE_DEG = 75;
export const PENDULUM_TOTAL_SWEEP_DEG = PENDULUM_MAX_ANGLE_DEG * 2; // 150°

/**
 * Returns the exact pendulum rotation angle in degrees for a continuous beat index.
 *  - beat 0.0 (Beat 1) -> -75° (left strike apex)
 *  - beat 0.5 (1 &)    ->   0° (vertical center crossing)
 *  - beat 1.0 (Beat 2) -> +75° (right strike apex)
 *  - beat 1.5 (2 &)    ->   0° (vertical center crossing)
 *  - beat 2.0 (Beat 3) -> -75° (left strike apex)
 *  - beat 3.0 (Beat 4) -> +75° (right strike apex)
 */
export function computePendulumAngle(continuousBeat: number): number {
  const angle = -PENDULUM_MAX_ANGLE_DEG * Math.cos(Math.PI * continuousBeat);
  // Normalize -0 to 0
  return Object.is(angle, -0) ? 0 : angle;
}

export interface BeatFlashState {
  leftIntensity: number;
  rightIntensity: number;
  centerIntensity: number;
  isBeatOne: boolean;
}

/**
 * Computes decaying glow intensities for the left (-75°), right (+75°),
 * and center (0° eighth-note crossing) lanterns based on continuous beat time.
 */
export function computeBeatFlash(continuousBeat: number, beatsPerBar = 4): BeatFlashState {
  if (continuousBeat < 0) {
    return { leftIntensity: 0, rightIntensity: 0, centerIntensity: 0, isBeatOne: false };
  }

  const floorBeat = Math.floor(continuousBeat);
  const beatFrac = continuousBeat - floorBeat; // 0..1 within current beat
  const decay = Math.exp(-beatFrac * 7.5);
  const isLeftBeat = floorBeat % 2 === 0;
  const isBeatOne = floorBeat % beatsPerBar === 0;

  // Eighth-note crossing peak near beatFrac === 0.5
  const distFromCenter = Math.abs(beatFrac - 0.5);
  const centerIntensity = distFromCenter < 0.25 ? Math.exp(-distFromCenter * 18) : 0;

  return {
    leftIntensity: isLeftBeat ? decay : 0,
    rightIntensity: isLeftBeat ? 0 : decay,
    centerIntensity,
    isBeatOne,
  };
}

/**
 * Maps BPM (40..240) to the mechanical counterweight bob position along the pendulum rod.
 * Normalized from 0 (near top tip, slow BPM) to 1 (near bottom pivot, fast BPM).
 * Returns value clamped in [0.18, 0.76].
 */
export function computeWeightPosition(bpm: number): number {
  const clamped = Math.max(40, Math.min(240, bpm));
  const t = (clamped - 40) / (240 - 40);
  // Slight curve for authentic visual spread across 90..200 BPM bluegrass range
  return 0.18 + Math.pow(t, 0.85) * 0.58;
}

export function clampBpm(bpm: number): number {
  return Math.max(40, Math.min(240, Math.round(bpm)));
}

export function formatTimeMMSS(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
