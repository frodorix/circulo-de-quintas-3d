import { NoteNaming } from '../graph/graph.model';

/** Nota como índice en la línea de quintas: C = 0, G = 1, F = -1, F♯ = 6, G♭ = -6. */
export type FifthsPitch = number;

const LETTERS = ['F', 'C', 'G', 'D', 'A', 'E', 'B'];
const SOLFEGE = ['Fa', 'Do', 'Sol', 'Re', 'La', 'Mi', 'Si'];

/** Módulo siempre positivo. */
export function mod(value: number, size: number): number {
  return ((value % size) + size) % size;
}

export function pitchName(p: FifthsPitch, naming: NoteNaming): string {
  const names = naming === 'letters' ? LETTERS : SOLFEGE;
  // Cada vuelta de siete quintas repite las letras con una alteración más.
  const accidentals = Math.floor((p + 1) / 7);
  return names[mod(p + 1, 7)] + (accidentals < 0 ? '♭' : '♯').repeat(Math.abs(accidentals));
}

/** Semitono de 0 (Do) a 11 (Si). */
export function pitchClass(p: FifthsPitch): number {
  return mod(7 * p, 12);
}
