import { KeyMode, MusicalKey, NodeId, NoteNaming } from '../graph/graph.model';
import {
  chordLabel,
  chordPitches,
  degreeEdges,
  diatonicDegrees,
  keyName,
  keyTonicId,
  nodeId,
  parseNodeId,
} from './harmony';
import { pitchClass, pitchName } from './pitch';

const MODES: KeyMode[] = ['major', 'minor'];
const ALL_KEYS: MusicalKey[] = MODES.flatMap((mode) =>
  Array.from({ length: 12 }, (_, position) => ({ position, mode })),
);

const chords = (key: MusicalKey, naming: NoteNaming = 'letters') =>
  diatonicDegrees(key).map((degree) => chordLabel(parseNodeId(degree.nodeId), key, naming));
const notes = (id: NodeId, key: MusicalKey) =>
  chordPitches(parseNodeId(id), key).map((pitch) => pitchName(pitch, 'letters'));

describe('harmony', () => {
  it('crea y lee identificadores de nodo', () => {
    expect(nodeId('major', -1)).toBe('major-11');
    expect(parseNodeId('diminished-11')).toEqual({
      id: 'diminished-11',
      quality: 'diminished',
      position: 11,
    });
  });

  it.each<[string, MusicalKey, string]>([
    ['C mayor', { position: 0, mode: 'major' }, 'C Dm Em F G Am B°'],
    ['A menor', { position: 0, mode: 'minor' }, 'Am B° C Dm Em F G'],
    ['D♭ mayor', { position: 7, mode: 'major' }, 'D♭ E♭m Fm G♭ A♭ B♭m C°'],
    ['B♭ menor', { position: 7, mode: 'minor' }, 'B♭m C° D♭ E♭m Fm G♭ A♭'],
    ['F♯ mayor', { position: 6, mode: 'major' }, 'F♯ G♯m A♯m B C♯ D♯m E♯°'],
    // La posición 6 se escribe con sostenidos, así que E♭ menor aparece como D♯ menor.
    ['D♯ menor', { position: 6, mode: 'minor' }, 'D♯m E♯° F♯ G♯m A♯m B C♯'],
  ])('escribe los siete acordes de %s', (name, key, expected) => {
    expect(keyName(key, 'letters')).toBe(name);
    expect(chords(key).join(' ')).toBe(expected);
  });

  it('escribe en solfeo', () => {
    const key: MusicalKey = { position: 0, mode: 'major' };
    expect(chords(key, 'solfege').join(' ')).toBe('Do Rem Mim Fa Sol Lam Si°');
    expect(keyName(key, 'solfege')).toBe('Do mayor');
  });

  it('usa la grafía canónica fuera de la tonalidad', () => {
    const key: MusicalKey = { position: 0, mode: 'major' };
    expect(chordLabel(parseNodeId('major-6'), key, 'letters')).toBe('F♯');
    expect(chordLabel(parseNodeId('major-7'), key, 'letters')).toBe('D♭');
  });

  it('forma las tríadas de cada calidad', () => {
    const key: MusicalKey = { position: 0, mode: 'major' };
    expect(notes('major-0', key)).toEqual(['C', 'E', 'G']);
    expect(notes('minor-0', key)).toEqual(['A', 'C', 'E']);
    expect(notes('diminished-0', key)).toEqual(['B', 'D', 'F']);
    expect(notes('major-6', { position: 7, mode: 'major' })).toEqual(['G♭', 'B♭', 'D♭']);
  });

  it('numera los grados y asigna su función', () => {
    const summary = (mode: KeyMode) =>
      diatonicDegrees({ position: 0, mode }).map(
        (d) => `${d.degree}${d.numeral}:${d.harmonicFunction[0]}`,
      );
    expect(summary('major').join(' ')).toBe('1I:t 2ii:s 3iii:t 4IV:s 5V:d 6vi:t 7vii°:d');
    expect(summary('minor').join(' ')).toBe('1i:t 2ii°:s 3III:t 4iv:s 5v:d 6VI:s 7VII:d');
  });

  describe.each(ALL_KEYS)('posición $position, modo $mode', (key) => {
    const degrees = diatonicDegrees(key);
    const ids = degrees.map((degree) => degree.nodeId);

    it('usa las siete letras, una por fundamental', () => {
      expect(
        chords(key)
          .map((label) => label[0])
          .sort()
          .join(''),
      ).toBe('ABCDEFG');
    });

    it('recorre la escala del modo desde la tónica', () => {
      expect(ids[0]).toBe(keyTonicId(key));
      const roots = ids.map((id) => pitchClass(chordPitches(parseNodeId(id), key)[0]));
      const steps = roots.map((root) => (root - roots[0] + 12) % 12);
      expect(steps).toEqual(key.mode === 'major' ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10]);
    });

    it('solo conecta grados diatónicos y sin repetir', () => {
      const edges = degreeEdges(key);
      expect(edges).toHaveLength(key.mode === 'major' ? 16 : 18);
      expect(new Set(edges.map((e) => `${e.source}>${e.target}`)).size).toBe(edges.length);
      for (const { source, target } of edges) {
        expect(ids).toContain(source);
        expect(ids).toContain(target);
        expect(source).not.toBe(target);
      }
    });
  });
});
