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

  const pairs = entering
    .flatMap((target) =>
      leaving.map((source) => ({ from: source, to: target, semitones: distance(source, target) })),
    )
    .sort((a, b) => Math.abs(a.semitones) - Math.abs(b.semitones));
  const moves = new Map<FifthsPitch, VoiceMove>();
  const used = new Set<FifthsPitch>();
  for (const pair of pairs) {
    if (moves.has(pair.to) || used.has(pair.from)) continue;
    moves.set(pair.to, pair);
    used.add(pair.from);
  }
  return {
    stay: to.filter((pitch) => fromClasses.has(pitchClass(pitch))),
    moves: entering.map((pitch) => moves.get(pitch) ?? { from: null, to: pitch, semitones: 0 }),
  };
}

/** Entre -5 y 6 semitonos. */
function distance(from: FifthsPitch, to: FifthsPitch): number {
  const up = mod(pitchClass(to) - pitchClass(from), 12);
  return up > 6 ? up - 12 : up;
}
