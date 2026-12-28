import { ChordNode, KeyMode, MusicalKey } from '../graph/graph.model';
import { chordRoot, contextualRoot, keyTonicId, parseNodeId, triad } from './harmony';
import { FifthsPitch, mod, pitchClass } from './pitch';

export type NoteSet = 'arpeggio' | 'pentatonic' | 'scale';

export interface ScaleNote {
  readonly pitch: FifthsPitch;
  readonly role: 'root' | 'chord' | 'scale';
  /** Medio tono por encima de una nota del acorde: mejor de paso que sostenida. */
  readonly caution: boolean;
  /** Nota de la tonalidad a la que sustituye; `null` si ya pertenece a ella. */
  readonly replaces: FifthsPitch | null;
}

export interface ChordScale {
  /** Escala de la que salen las notas, p. ej. C menor. */
  readonly tonic: FifthsPitch;
  readonly mode: KeyMode;
  /** Notas ordenadas desde la fundamental del acorde. */
  readonly notes: readonly ScaleNote[];
}

/** Pentatónicas en quintas desde la fundamental. */
const PENTATONIC: Record<ChordNode['quality'], readonly number[]> = {
  major: [0, 2, 4, 1, 3],
  minor: [0, -3, -1, 1, -2],
  // La menor con la quinta rebajada, para no chocar con el acorde.
  diminished: [0, -3, -1, -6, -2],
};

interface Base {
  readonly tonic: FifthsPitch;
  readonly mode: KeyMode;
}

/** Siete notas de una escala mayor o menor: contiguas en la línea de quintas. */
function scalePitches({ tonic, mode }: Base): FifthsPitch[] {
  const lowest = mode === 'major' ? tonic - 1 : tonic - 4;
  return Array.from({ length: 7 }, (_, index) => lowest + index);
}

/** Do, Re, Mi… sin alteración: dos notas con la misma letra ocupan el mismo grado. */
const letter = (pitch: FifthsPitch) => mod(pitch, 7);

/** Escala propia del acorde; un disminuido usa la del mayor en el que resuelve. */
function ownBase({ quality }: ChordNode, root: FifthsPitch): Base {
  if (quality === 'diminished') return { tonic: root - 5, mode: 'major' };
  return { tonic: root, mode: quality };
}

/**
 * De dónde sale la escala. Se queda en la tonalidad si basta con cambiarle una
 * nota; si no, prueba la homónima, y los acordes lejanos usan la suya.
 */
function chooseBase(node: ChordNode, chord: readonly FifthsPitch[], home: Base): Base {
  const changes = (base: Base) => {
    const scale = new Set(scalePitches(base).map(pitchClass));
    return chord.filter((pitch) => !scale.has(pitchClass(pitch))).length;
  };
  if (changes(home) <= 1) return home;

  const mode: KeyMode = home.mode === 'major' ? 'minor' : 'major';
  const parallel: Base = { tonic: home.tonic, mode };
  if (changes(parallel) <= 1) return parallel;

  return changes(home) === 2 ? home : ownBase(node, chord[0]);
}

/** Notas para tocar sobre un acorde dentro de una tonalidad. */
export function chordScale(node: ChordNode, key: MusicalKey, set: NoteSet): ChordScale {
  const homeBase: Base = { tonic: chordRoot(parseNodeId(keyTonicId(key)), key), mode: key.mode };
  const home = scalePitches(homeBase);
  const homeClasses = new Set(home.map(pitchClass));

  // Se razona con la grafía de la tonalidad y solo al final se quitan dobles alteraciones.
  const root = contextualRoot(node, key);
  const respell = chordRoot(node, key) - root;
  const chord = triad(node.quality, root);
  const chordClasses = new Set(chord.map(pitchClass));

  let base = chooseBase(node, chord, homeBase);
  let pitches: FifthsPitch[];
  if (set === 'arpeggio') {
    pitches = [...chord];
  } else if (set === 'pentatonic') {
    pitches = PENTATONIC[node.quality].map((offset) => root + offset);
  } else {
    pitches = fitScale(base, chord);
    if (pitches.length < 7) {
      base = ownBase(node, root);
      pitches = fitScale(base, chord);
    }
  }

  const ownScale = base.tonic !== homeBase.tonic;
  const height = (pitch: FifthsPitch) => mod(pitchClass(pitch) - pitchClass(root), 12);
  const notes = pitches
    .sort((a, b) => height(a) - height(b))
    .map((pitch): ScaleNote => {
      const note = pitchClass(pitch);
      const inChord = chordClasses.has(note);
      return {
        pitch: inChord || ownScale || set !== 'scale' ? pitch + respell : pitch,
        role: height(pitch) === 0 ? 'root' : inChord ? 'chord' : 'scale',
        caution: !inChord && chordClasses.has(mod(note - 1, 12)),
        replaces: homeClasses.has(note)
          ? null
          : (home.find((other) => letter(other) === letter(pitch)) ?? null),
      };
    });
  return { tonic: ownScale ? base.tonic + respell : base.tonic, mode: base.mode, notes };
}

/** Las notas del acorde desplazan a las de su misma letra o su mismo sonido. */
function fitScale(base: Base, chord: readonly FifthsPitch[]): FifthsPitch[] {
  const letters = new Set(chord.map(letter));
  const classes = new Set(chord.map(pitchClass));
  const rest = scalePitches(base).filter(
    (pitch) => !letters.has(letter(pitch)) && !classes.has(pitchClass(pitch)),
  );
  return [...chord, ...rest];
}
