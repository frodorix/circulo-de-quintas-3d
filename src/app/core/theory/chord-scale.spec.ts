import { MusicalKey, NodeId } from '../graph/graph.model';
import { NoteSet, chordScale } from './chord-scale';
import { diatonicDegrees, nodeId, parseNodeId } from './harmony';
import { pitchClass, pitchName } from './pitch';

const C_MAJOR: MusicalKey = { position: 0, mode: 'major' };
const A_MINOR: MusicalKey = { position: 0, mode: 'minor' };
const ALL_KEYS: MusicalKey[] = (['major', 'minor'] as const).flatMap((mode) =>
  Array.from({ length: 12 }, (_, position) => ({ position, mode })),
);
const ALL_NODES = (['major', 'minor', 'diminished'] as const).flatMap((quality) =>
  Array.from({ length: 12 }, (_, position) => nodeId(quality, position)),
);

const get = (id: NodeId, key: MusicalKey, set: NoteSet) => chordScale(parseNodeId(id), key, set);
const names = (id: NodeId, key = C_MAJOR, set: NoteSet = 'scale') =>
  get(id, key, set)
    .notes.map((note) => pitchName(note.pitch, 'letters'))
    .join(' ');
const caution = (id: NodeId) =>
  get(id, C_MAJOR, 'scale')
    .notes.filter((note) => note.caution)
    .map((note) => pitchName(note.pitch, 'letters'))
    .join(' ');

describe('chordScale', () => {
  it('no cambia ninguna nota sobre los acordes de la tonalidad', () => {
    for (const key of ALL_KEYS) {
      for (const { nodeId: id } of diatonicDegrees(key)) {
        for (const set of ['arpeggio', 'pentatonic', 'scale'] as const) {
          const { mode, notes } = get(id, key, set);
          expect(mode).toBe(key.mode);
          expect(notes.every((note) => note.replaces === null)).toBe(true);
        }
      }
    }
  });

  it('da las notas de Em en C mayor', () => {
    expect(names('minor-1', C_MAJOR, 'arpeggio')).toBe('E G B');
    expect(names('minor-1', C_MAJOR, 'pentatonic')).toBe('E G A B D');
    expect(names('minor-1')).toBe('E F G A B C D');
  });

  it('señala las notas de paso', () => {
    expect(caution('major-0')).toBe('F');
    expect(caution('minor-1')).toBe('F C');
    expect(caution('major-11')).toBe('');
    expect(caution('major-1')).toBe('C');
  });

  it('ajusta solo lo que pide el acorde de fuera', () => {
    expect(names('major-2')).toBe('D E F♯ G A B C');
    expect(names('major-3')).toBe('A B C♯ D E F G');
    expect(names('minor-8')).toBe('F G A♭ B C D E');
    expect(names('major-4', A_MINOR)).toBe('E F G♯ A B C D');
    const [changed] = get('major-2', C_MAJOR, 'scale').notes.filter((n) => n.replaces !== null);
    expect([changed.pitch, changed.replaces]).toEqual([6, -1]);
  });

  it('usa la homónima o la propia cuando cambian más notas', () => {
    expect(names('major-8')).toBe('A♭ B♭ C D E♭ F G');
    expect(names('major-7')).toBe('D♭ E♭ F G A♭ B♭ C');
    expect(names('major-6')).toBe('F♯ G♯ A♯ B C♯ D♯ E♯');
  });

  it('contiene siempre el acorde, sin sonidos repetidos', () => {
    for (const key of ALL_KEYS) {
      for (const id of ALL_NODES) {
        for (const set of ['arpeggio', 'pentatonic', 'scale'] as const) {
          const { notes } = get(id, key, set);
          expect(new Set(notes.map((note) => pitchClass(note.pitch))).size).toBe(notes.length);
          expect(notes.filter((note) => note.role !== 'scale')).toHaveLength(3);
          expect(notes[0].role).toBe('root');
          expect(notes.length).toBe({ arpeggio: 3, pentatonic: 5, scale: 7 }[set]);
        }
      }
    }
  });
});
