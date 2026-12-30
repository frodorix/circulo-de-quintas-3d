import {
  ChordColor,
  ChordNode,
  ChordQuality,
  ChordRole,
  MusicalKey,
  NodeId,
} from '../graph/graph.model';
import { NamedScale, chordScale } from './chord-scale';
import { diatonicDegrees } from './harmony';
import { pitchClass } from './pitch';

/** Distancia a la fundamental en la línea de quintas, de la nota grave a la aguda. */
const INTERVALS: Record<Exclude<ChordColor, 'triad'>, readonly number[]> = {
  '6': [0, 4, 1, 3],
  add9: [0, 4, 1, 2],
  maj7: [0, 4, 1, 5],
  maj9: [0, 4, 1, 5, 2],
  '7': [0, 4, 1, -2],
  '9': [0, 4, 1, -2, 2],
  '13': [0, 4, 1, -2, 2, 3],
  '7♭9': [0, 4, 1, -2, -5],
  '7♯9': [0, 4, 1, -2, 9],
  '7♭5': [0, 4, -6, -2],
  '7♯5': [0, 4, 8, -2],
  '7♯11': [0, 4, 1, -2, 6],
  m6: [0, -3, 1, 3],
  m7: [0, -3, 1, -2],
  m9: [0, -3, 1, -2, 2],
  'm7♭5': [0, -3, -6, -2],
  '°7': [0, -3, -6, -9],
  sus2: [0, 2, 1],
  sus4: [0, -1, 1],
};

/** Traen notas de fuera a propósito: se ofrecen en toda dominante. */
const ALTERED: readonly ChordColor[] = ['7♭9', '7♯9', '7♭5', '7♯5', '7♯11'];

const TRIADS: Record<ChordQuality, readonly number[]> = {
  major: [0, 4, 1],
  minor: [0, -3, 1],
  diminished: [0, -3, -6],
};

/** Todos los colores que admite cada calidad, encajen o no en la tonalidad. */
export const COLORS_BY_QUALITY: Record<ChordQuality, readonly ChordColor[]> = {
  major: ['triad', 'maj7', '6', 'add9', 'maj9', '7', '9', '13', ...ALTERED, 'sus2', 'sus4'],
  minor: ['triad', 'm7', 'm6', 'm9', 'sus2', 'sus4'],
  diminished: ['triad', 'm7♭5', '°7'],
};

const TRIAD_SUFFIX: Record<ChordQuality, string> = { major: '', minor: 'm', diminished: '°' };

export function colorIntervals(quality: ChordQuality, color: ChordColor): readonly number[] {
  return color === 'triad' ? TRIADS[quality] : INTERVALS[color];
}

/** Las que no están en la tríada: lo que el color añade. */
export function addedIntervals(quality: ChordQuality, color: ChordColor): readonly number[] {
  return colorIntervals(quality, color).filter((interval) => !TRIADS[quality].includes(interval));
}

export function colorSuffix(quality: ChordQuality, color: ChordColor): string {
  return color === 'triad' ? TRIAD_SUFFIX[quality] : color;
}

const ALTERED_SCALES: Partial<Record<ChordColor, NamedScale>> = {
  '7♭9': 'phrygianDominant',
  '7♯9': 'altered',
  '7♯5': 'altered',
  '7♭5': 'lydianDominant',
  '7♯11': 'lydianDominant',
};

/** Escala propia de un acorde alterado; los demás usan la de la tonalidad. */
export function alteredScale(color: ChordColor): NamedScale | undefined {
  return ALTERED_SCALES[color];
}

export function isAltered(color: ChordColor): boolean {
  return color in ALTERED_SCALES;
}

/** Con séptima menor sobre tríada mayor: el tritono pide resolver. */
export function isDominantColor(color: ChordColor): boolean {
  return color === '7' || color === '9' || color === '13' || isAltered(color);
}

export function isSuspended(color: ChordColor): boolean {
  return color === 'sus2' || color === 'sus4';
}

/** Ajenos que se usan como dominantes: V/x, el V del menor y el ♭VII prestado. */
function actsAsDominant(roles: readonly ChordRole[]): boolean {
  return roles.some(
    ({ numeral }) => numeral === 'V' || numeral === '♭VII' || numeral?.startsWith('V/'),
  );
}

export interface ColorChoices {
  /** Séptima natural del acorde en su contexto. */
  readonly seventh: ChordColor;
  /** Colores disponibles, con la tríada primero. */
  readonly options: readonly ChordColor[];
}

/**
 * Colores que encajan en la escala que se toca sobre el acorde. A los ajenos se
 * les ofrece además su séptima habitual, aunque traiga otra nota de fuera.
 */
export function colorChoices(
  node: ChordNode,
  key: MusicalKey,
  roles: ReadonlyMap<NodeId, readonly ChordRole[]>,
): ColorChoices {
  const { notes } = chordScale(node, key, 'scale');
  const root = notes[0].pitch;
  const scale = new Set(notes.map((note) => pitchClass(note.pitch)));
  const fits = (color: ChordColor) =>
    addedIntervals(node.quality, color).every((step) => scale.has(pitchClass(root + step)));
  const foreign = !diatonicDegrees(key).some((degree) => degree.nodeId === node.id);

  let seventh: ChordColor;
  let family: ChordColor[];
  if (node.quality === 'major') {
    const dominant = foreign ? actsAsDominant(roles.get(node.id) ?? []) : fits('7');
    seventh = dominant ? '7' : 'maj7';
    family = dominant ? ['7', '9', '13', ...ALTERED] : ['maj7', '6', 'add9', 'maj9'];
    family.push('sus2', 'sus4');
  } else if (node.quality === 'minor') {
    seventh = 'm7';
    family = foreign ? ['m7', 'm6', 'm9', 'sus2', 'sus4'] : ['m7', 'm9', 'sus2', 'sus4'];
  } else {
    seventh = fits('m7♭5') ? 'm7♭5' : '°7';
    family = foreign ? ['m7♭5', '°7'] : ['m7♭5'];
  }
  return {
    seventh,
    options: [
      'triad',
      ...family.filter(
        (color) => color === seventh || color === '°7' || isAltered(color) || fits(color),
      ),
    ],
  };
}
