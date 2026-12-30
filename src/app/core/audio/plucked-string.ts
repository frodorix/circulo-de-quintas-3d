/** Dónde ataca la púa, como fracción de la cuerda. */
const PICK_POSITION = 0.17;

/**
 * Cuerda pulsada por el método de Karplus-Strong: un golpe de ruido que da
 * vueltas en una línea de retardo tan larga como el periodo de la nota.
 */
export function pluckString(
  sampleRate: number,
  midi: number,
  seconds: number,
): Float32Array<ArrayBuffer> {
  const frequency = 440 * 2 ** ((midi - 69) / 12);
  const period = sampleRate / frequency;
  // Las graves suenan más tiempo y más oscuras que las agudas.
  const sustain = 4.6 - ((midi - 40) / 40) * 2.6;
  const loss = 10 ** (-3 / (frequency * sustain));
  const damping = 0.32;

  // El filtro retrasa `damping` muestras; el resto lo ponen el retardo y el pasa-todo.
  const target = period - damping;
  let length = Math.floor(target);
  let fraction = target - length;
  if (fraction < 0.2) {
    length -= 1;
    fraction += 1;
  }
  const allpass = (1 - fraction) / (1 + fraction);

  const line = excitation(length, midi);
  const output = new Float32Array(Math.floor(sampleRate * seconds));
  let index = 0;
  let lastLine = 0;
  let lastIn = 0;
  let lastOut = 0;
  let peak = 0;
  for (let sample = 0; sample < output.length; sample++) {
    const current = line[index];
    const filtered = loss * ((1 - damping) * current + damping * lastLine);
    lastLine = current;
    const tuned = allpass * filtered + lastIn - allpass * lastOut;
    lastIn = filtered;
    lastOut = tuned;
    line[index] = tuned;
    index = (index + 1) % length;
    output[sample] = current;
    peak = Math.max(peak, Math.abs(current));
  }

  // Volumen parejo entre cuerdas y final sin corte.
  const fade = Math.floor(output.length * 0.15);
  for (let sample = 0; sample < output.length; sample++) {
    const tail = Math.min(1, (output.length - 1 - sample) / fade);
    output[sample] = (output[sample] / peak) * tail;
  }
  return output;
}

/** Ruido suavizado, sin componente continua y con el hueco propio del punto de ataque. */
function excitation(length: number, seed: number): Float32Array {
  // Generador fijo: la misma nota suena siempre igual.
  let state = (seed * 2654435761) >>> 0 || 1;
  const noise = new Float32Array(length);
  let smooth = 0;
  for (let index = 0; index < length; index++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    smooth += 0.5 * ((state / 2 ** 32) * 2 - 1 - smooth);
    noise[index] = smooth;
  }
  const offset = Math.max(1, Math.round(length * PICK_POSITION));
  const picked = noise.map((value, index) => value - noise[(index + length - offset) % length]);
  const mean = picked.reduce((sum, value) => sum + value, 0) / length;
  return picked.map((value) => value - mean);
}
