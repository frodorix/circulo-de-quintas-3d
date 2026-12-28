import { FifthsPitch, mod, pitchClass } from '../theory/pitch';
import { ScaleNote } from '../theory/chord-scale';

/** Afinación estándar, de la primera cuerda (aguda) a la sexta. */
export const STANDARD_TUNING: readonly FifthsPitch[] = [4, 5, 1, 2, 3, 4];

export const LAST_FRET = 15;
/** Trastes que abarca una posición de la mano. */
export const ZONE_SIZE = 5;
export const LAST_ZONE_START = LAST_FRET - ZONE_SIZE + 1;

export interface FrettedNote extends ScaleNote {
  /** 0 = primera cuerda, la más aguda. */
  readonly string: number;
  /** 0 = al aire. */
  readonly fret: number;
}

/** Todos los lugares del mástil, entre dos trastes, donde suenan las notas dadas. */
export function locateNotes(
  notes: readonly ScaleNote[],
  firstFret: number,
  lastFret: number,
  tuning: readonly FifthsPitch[] = STANDARD_TUNING,
): FrettedNote[] {
  const byClass = new Map(notes.map((note) => [pitchClass(note.pitch), note]));
  return tuning.flatMap((open, string) => {
    const found: FrettedNote[] = [];
    for (let fret = firstFret; fret <= lastFret; fret++) {
      const note = byClass.get(mod(pitchClass(open) + fret, 12));
      if (note) found.push({ ...note, string, fret });
    }
    return found;
  });
}
