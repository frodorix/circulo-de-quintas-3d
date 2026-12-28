import {
  ChordNode,
  ChordQuality,
  CirclePosition,
  DegreeEdge,
  HarmonicFunction,
  KeyMode,
  MusicalKey,
  NodeId,
  NoteNaming,
  ScaleDegree,
} from '../graph/graph.model';
import { FifthsPitch, mod, pitchName } from './pitch';

interface DegreeTemplate {
  readonly quality: ChordQuality;
  /** Desplazamiento en el círculo respecto a la posición de la tonalidad. */
  readonly offset: -1 | 0 | 1;
  readonly numeral: string;
  readonly harmonicFunction: HarmonicFunction;
}

const DEGREES: Record<KeyMode, readonly DegreeTemplate[]> = {
  major: [
    { quality: 'major', offset: 0, numeral: 'I', harmonicFunction: 'tonic' },
    { quality: 'minor', offset: -1, numeral: 'ii', harmonicFunction: 'subdominant' },
    { quality: 'minor', offset: 1, numeral: 'iii', harmonicFunction: 'tonic' },
    { quality: 'major', offset: -1, numeral: 'IV', harmonicFunction: 'subdominant' },
    { quality: 'major', offset: 1, numeral: 'V', harmonicFunction: 'dominant' },
    { quality: 'minor', offset: 0, numeral: 'vi', harmonicFunction: 'tonic' },
    { quality: 'diminished', offset: 0, numeral: 'vii°', harmonicFunction: 'dominant' },
  ],
  minor: [
    { quality: 'minor', offset: 0, numeral: 'i', harmonicFunction: 'tonic' },
    { quality: 'diminished', offset: 0, numeral: 'ii°', harmonicFunction: 'subdominant' },
    { quality: 'major', offset: 0, numeral: 'III', harmonicFunction: 'tonic' },
    { quality: 'minor', offset: -1, numeral: 'iv', harmonicFunction: 'subdominant' },
    { quality: 'minor', offset: 1, numeral: 'v', harmonicFunction: 'dominant' },
    { quality: 'major', offset: -1, numeral: 'VI', harmonicFunction: 'subdominant' },
    { quality: 'major', offset: 1, numeral: 'VII', harmonicFunction: 'dominant' },
  ],
};

/** Movimientos habituales: grado de origen → grados de destino. */
const MOVES: Record<KeyMode, Readonly<Record<number, readonly number[]>>> = {
  major: { 1: [4, 5, 6], 2: [5, 7], 3: [6, 4], 4: [1, 5, 2], 5: [1, 6], 6: [2, 4], 7: [1, 3] },
  minor: {
    1: [4, 5, 6, 7],
    2: [5],
    3: [6, 4],
    4: [1, 5, 2, 7],
    5: [1, 6],
    6: [2, 4, 7],
    7: [3, 1],
  },
};

/** Distancia en quintas entre la fundamental y la del mayor de su misma posición. */
const ROOT_OFFSET: Record<ChordQuality, number> = { major: 0, minor: 3, diminished: 5 };

const SUFFIX: Record<ChordQuality, string> = { major: '', minor: 'm', diminished: '°' };

/** F♭ y B♯: extremos de la línea de quintas con una sola alteración. */
const FLATTEST: FifthsPitch = -8;
const SHARPEST: FifthsPitch = 12;

export function nodeId(quality: ChordQuality, position: CirclePosition): NodeId {
  return `${quality}-${mod(position, 12)}`;
}

export function parseNodeId(id: NodeId): ChordNode {
  const [quality, position] = id.split('-') as [ChordQuality, string];
  return { id, quality, position: Number(position) };
}

/** Grafía por defecto: de G♭/F♯ se prefiere F♯. */
function canonicalFifths(position: CirclePosition): FifthsPitch {
  const p = mod(position, 12);
  return p <= 6 ? p : p - 12;
}

/** Distancia con signo en el círculo, de -5 a 6. */
export function signedDistance(from: CirclePosition, to: CirclePosition): number {
  return mod(to - from + 5, 12) - 5;
}

/** Fundamental escrita según la tonalidad, aunque pida doble alteración. */
export function contextualRoot(node: ChordNode, key: MusicalKey): FifthsPitch {
  const distance = signedDistance(key.position, node.position);
  // G♭ en D♭ mayor, C♯ en F♯ mayor, C♯ (y no D♭) en E mayor.
  return canonicalFifths(key.position) + distance + ROOT_OFFSET[node.quality];
}

/** Fundamental que se muestra: evita las dobles alteraciones. */
export function chordRoot(node: ChordNode, key: MusicalKey): FifthsPitch {
  const inContext = contextualRoot(node, key);
  if (inContext >= FLATTEST && inContext <= SHARPEST) return inContext;
  return canonicalFifths(node.position) + ROOT_OFFSET[node.quality];
}

/** Tríada sobre una fundamental. */
export function triad(
  quality: ChordQuality,
  root: FifthsPitch,
): [FifthsPitch, FifthsPitch, FifthsPitch] {
  switch (quality) {
    case 'major':
      return [root, root + 4, root + 1];
    case 'minor':
      return [root, root - 3, root + 1];
    case 'diminished':
      return [root, root - 3, root - 6];
  }
}

/** Fundamental, tercera y quinta. */
export function chordPitches(
  node: ChordNode,
  key: MusicalKey,
): [FifthsPitch, FifthsPitch, FifthsPitch] {
  return triad(node.quality, chordRoot(node, key));
}

export function chordLabel(node: ChordNode, key: MusicalKey, naming: NoteNaming): string {
  return pitchName(chordRoot(node, key), naming) + SUFFIX[node.quality];
}

export function keyTonicId(key: MusicalKey): NodeId {
  return nodeId(key.mode, key.position);
}

export function keyName(key: MusicalKey, naming: NoteNaming): string {
  const tonic = chordRoot(parseNodeId(keyTonicId(key)), key);
  return `${pitchName(tonic, naming)} ${key.mode === 'major' ? 'mayor' : 'menor'}`;
}

/** Los siete acordes de la tonalidad, ordenados del grado 1 al 7. */
export function diatonicDegrees(key: MusicalKey): ScaleDegree[] {
  return DEGREES[key.mode].map(({ quality, offset, numeral, harmonicFunction }, index) => ({
    nodeId: nodeId(quality, key.position + offset),
    degree: index + 1,
    numeral,
    harmonicFunction,
  }));
}

export function degreeEdges(key: MusicalKey): DegreeEdge[] {
  const degrees = diatonicDegrees(key);
  return degrees.flatMap(({ degree, nodeId: source }) =>
    MOVES[key.mode][degree].map((target) => ({ source, target: degrees[target - 1].nodeId })),
  );
}
