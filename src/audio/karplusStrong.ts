/**
 * Warm acoustic steel-string pluck synthesizer using damped Karplus-Strong synthesis.
 * Buffers are cached per MIDI note + slur variant for zero-latency playback.
 */
const bufferCache = new Map<string, AudioBuffer>();

function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function getPluckedGuitarBuffer(
  ctx: AudioContext,
  midiNote: number,
  isSlur = false
): AudioBuffer {
  const cacheKey = `${ctx.sampleRate}:${midiNote}:${isSlur ? 's' : 'p'}`;
  const existing = bufferCache.get(cacheKey);
  if (existing) return existing;

  const sampleRate = ctx.sampleRate;
  const durationSec = isSlur ? 1.15 : 1.55;
  const totalSamples = Math.floor(sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
  const data = buffer.getChannelData(0);

  const freq = midiToFrequency(midiNote);
  const period = Math.max(2, Math.floor(sampleRate / freq));

  // Build deterministic-ish warm pick excitation burst
  const ring = new Float32Array(period);
  let seed = (midiNote * 2654435761) >>> 0;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  // Shape excitation for warm dreadnought acoustic tone
  const brightness = isSlur ? 0.35 : 0.62;
  let prevNoise = 0;
  for (let i = 0; i < period; i++) {
    const raw = rand();
    // Simple low-pass on noise burst so high strings don't sound harsh
    const filtered = prevNoise * (1 - brightness) + raw * brightness;
    prevNoise = filtered;
    // Slight pick-position comb notch for authentic guitar character
    const env = Math.sin((Math.PI * i) / period);
    ring[i] = filtered * (0.45 + 0.55 * env);
  }

  // Higher strings decay slightly faster naturally
  const damping = 0.9962 - Math.max(0, midiNote - 50) * 0.00014;
  let idx = 0;
  let prev = ring[period - 1];

  // Gentle body warmth one-pole filter
  let bodyState = 0;
  const bodyAlpha = 0.62;

  for (let i = 0; i < totalSamples; i++) {
    const current = ring[idx];
    // Classic Karplus-Strong two-point averaging filter
    const next = damping * 0.5 * (current + prev);
    prev = current;
    ring[idx] = next;
    idx = (idx + 1) % period;

    bodyState = bodyState + bodyAlpha * (current - bodyState);
    // Smooth fade out at the tail
    const tailProgress = i / totalSamples;
    const tailFade = tailProgress > 0.78 ? (1 - tailProgress) / 0.22 : 1;
    data[i] = bodyState * tailFade * (isSlur ? 0.72 : 0.9);
  }

  bufferCache.set(cacheKey, buffer);
  return buffer;
}

export function clearGuitarBufferCache(): void {
  bufferCache.clear();
}
