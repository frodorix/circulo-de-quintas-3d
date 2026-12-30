import { FifthsPitch, mod, pitchClass } from './pitch';

export interface VoiceMove {
  /** Nota que se deja, o `null` si la nueva simplemente se suma. */
  readonly from: FifthsPitch | null;
  readonly to: FifthsPitch;
  /** Camino más corto en semitonos; negativo es hacia abajo. */
  readonly semitones: number;
}

export interface ChordChange {
  /** Notas comunes, con la grafía del acorde nuevo. */
  readonly stay: readonly FifthsPitch[];
  readonly moves: readonly VoiceMove[];
}

/** Qué notas se mantienen y cuáles se mueven, por el camino más corto, de un acorde a otro. */
export function compareChords(
  from: readonly FifthsPitch[],
  to: readonly FifthsPitch[],
): ChordChange {
  const fromClasses = new Set(from.map(pitchClass));
  const toClasses = new Set(to.map(pitchClass));
  const leaving = from.filter((pitch) => !toClasses.has(pitchClass(pitch)));
  const entering = to.filter((pitch) => !fromClasses.has(pitchClass(pitch)));

  return {
    stay: to.filter((pitch) => fromClasses.has(pitchClass(pitch))),
    moves: pair(entering, leaving).moves,
  };
}

interface Pairing {
  readonly moves: readonly VoiceMove[];
  readonly cost: number;
}

/**
 * Reparto con el menor movimiento en conjunto: de C7 a F7, E baja a E♭ y G a F,
 * aunque E y F también estén a medio tono. Son seis notas como mucho.
 */
function pair(entering: readonly FifthsPitch[], leaving: readonly FifthsPitch[]): Pairing {
  const [to, ...rest] = entering;
  if (to === undefined) return { moves: [], cost: 0 };

  const options = leaving.map((from): Pairing => {
    const semitones = distance(from, to);
    const others = pair(
      rest,
      leaving.filter((pitch) => pitch !== from),
    );
    return {
      moves: [{ from, to, semitones }, ...others.moves],
      cost: Math.abs(semitones) + others.cost,
    };
  });
  // Solo se deja una nota sin pareja cuando llegan más de las que se van.
  if (entering.length > leaving.length) {
    const others = pair(rest, leaving);
    options.push({
      moves: [{ from: null, to, semitones: 0 }, ...others.moves],
      cost: others.cost,
    });
  }
  return options.reduce((best, option) => (option.cost < best.cost ? option : best));
}

/** Entre -5 y 6 semitonos. */
function distance(from: FifthsPitch, to: FifthsPitch): number {
  const up = mod(pitchClass(to) - pitchClass(from), 12);
  return up > 6 ? up - 12 : up;
}
