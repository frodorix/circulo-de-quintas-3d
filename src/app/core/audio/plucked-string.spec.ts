import { pluckString } from './plucked-string';

const SAMPLE_RATE = 48000;

/** Frecuencia medida por autocorrelación, con interpolación entre muestras. */
function measure(samples: Float32Array, expected: number): number {
  const start = Math.floor(SAMPLE_RATE * 0.25);
  const size = 6000;
  const period = SAMPLE_RATE / expected;
  // Varios periodos a la vez afinan la medida en las notas agudas.
  const cycles = Math.max(1, Math.floor(1500 / period));
  const correlate = (lag: number) => {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += samples[start + i] * samples[start + i + lag];
    return sum;
  };
  const center = Math.round(period * cycles);
  const spread = Math.ceil(period * 0.3);
  let best = center;
  for (let lag = center - spread; lag <= center + spread; lag++) {
    if (correlate(lag) > correlate(best)) best = lag;
  }
  const [left, middle, right] = [correlate(best - 1), correlate(best), correlate(best + 1)];
  const shift = (left - right) / (2 * (left - 2 * middle + right));
  return (SAMPLE_RATE * cycles) / (best + shift);
}

describe('pluckString', () => {
  it.each([40, 45, 50, 55, 59, 64, 69, 76, 79])('afina la nota MIDI %i', (midi) => {
    const expected = 440 * 2 ** ((midi - 69) / 12);
    const cents = 1200 * Math.log2(measure(pluckString(SAMPLE_RATE, midi, 1), expected) / expected);
    expect(Math.abs(cents)).toBeLessThan(6);
  });

  it('suena parejo, se apaga y siempre es igual', () => {
    const samples = pluckString(SAMPLE_RATE, 55, 3);
    const energy = (from: number, to: number) =>
      Math.sqrt(
        samples
          .slice(from * SAMPLE_RATE, to * SAMPLE_RATE)
          .reduce((sum, value) => sum + value * value, 0) /
          ((to - from) * SAMPLE_RATE),
      );
    expect(samples.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0)).toBeCloseTo(1, 5);
    expect(samples.every(Number.isFinite)).toBe(true);
    expect(energy(2, 2.5)).toBeLessThan(energy(0, 0.5) / 4);
    expect(Math.abs(samples[samples.length - 1])).toBeLessThan(1e-6);
    expect(pluckString(SAMPLE_RATE, 55, 3)).toEqual(samples);
  });
});
