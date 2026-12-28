import { ChordColor, MusicalKey, NodeId } from '../graph/graph.model';
import { addedIntervals, alteredScale, colorChoices, colorIntervals } from './chord-color';
import { chordScale } from './chord-scale';
import { chordRoot, diatonicDegrees, nodeId, parseNodeId } from './harmony';
import { chordRoles } from './leaps';
import { pitchClass, pitchName } from './pitch';
import { voicing } from '../audio/chord-player';

const C_MAJOR: MusicalKey = { position: 0, mode: 'major' };
const ALL_KEYS: MusicalKey[] = (['major', 'minor'] as const).flatMap((mode) =>
  Array.from({ length: 12 }, (_, position) => ({ position, mode })),
);

const choices = (id: NodeId, key = C_MAJOR) => colorChoices(parseNodeId(id), key, chordRoles(key));
const notes = (id: NodeId, color: ChordColor) => {
  const node = parseNodeId(id);
  const root = chordRoot(node, C_MAJOR);
  return colorIntervals(node.quality, color)
    .map((interval) => pitchName(root + interval, 'letters'))
    .join(' ');
};

describe('colores de acorde', () => {
  it('escribe las notas de cada tipo', () => {
    expect(notes('major-0', 'maj9')).toBe('C E G B D');
    expect(notes('major-0', '6')).toBe('C E G A');
    expect(notes('major-1', '13')).toBe('G B D F A E');
    expect(notes('major-1', 'sus4')).toBe('G C D');
    expect(notes('minor-11', 'm9')).toBe('D F A C E');
    expect(notes('diminished-0', 'm7♭5')).toBe('B D F A');
    expect(notes('diminished-3', '°7')).toBe('G♯ B D F');
  });

  it('ofrece en C mayor solo colores de la tonalidad', () => {
    const options = diatonicDegrees(C_MAJOR).map(({ nodeId: id }) =>
      choices(id).options.slice(1).join(' '),
    );
    expect(options).toEqual([
      'maj7 6 add9 maj9 sus2 sus4',
      'm7 m9 sus2 sus4',
      'm7 sus4',
      'maj7 6 add9 maj9 sus2',
      '7 9 13 7♭9 7♯9 7♭5 7♯5 7♯11 sus2 sus4',
      'm7 m9 sus2 sus4',
      'm7♭5',
    ]);
  });

  it('da séptima de dominante a los ajenos que empujan', () => {
    for (const position of [2, 3, 4, 5, 10]) {
      expect(choices(nodeId('major', position)).seventh).toBe('7');
    }
    expect(choices('major-8').seventh).toBe('maj7');
    expect(choices('major-4', { position: 0, mode: 'minor' }).seventh).toBe('7');
  });

  it('da a cada alterado su escala', () => {
    const over = (color: ChordColor) => {
      const { notes: scale, named } = chordScale(parseNodeId('major-1'), C_MAJOR, 'scale', {
        intervals: colorIntervals('major', color),
        scale: alteredScale(color),
      });
      return [
        scale.map((note) => pitchName(note.pitch, 'letters')).join(' '),
        pitchName(named!.parent, 'letters'),
      ];
    };
    expect(over('7♭9')).toEqual(['G A♭ B C D E♭ F', 'C']);
    expect(over('7♯9')).toEqual(['G A♭ A♯ B D♭ D♯ F', 'A♭']);
    expect(over('7♯11')).toEqual(['G A B C♯ D E F', 'D']);
    expect(notes('major-1', '7♯5')).toBe('G B D♯ F');
  });

  it('mantiene siete notas en la escala y contiene el acorde con cualquier color', () => {
    for (const key of ALL_KEYS) {
      const roles = chordRoles(key);
      for (const quality of ['major', 'minor', 'diminished'] as const) {
        for (let position = 0; position < 12; position++) {
          const node = parseNodeId(nodeId(quality, position));
          const { seventh, options } = colorChoices(node, key, roles);
          expect(options).toContain(seventh);
          for (const color of options) {
            const scale = chordScale(node, key, 'scale', {
              intervals: colorIntervals(quality, color),
              scale: alteredScale(color),
            }).notes;
            const sounds = new Set(scale.map((note) => pitchClass(note.pitch)));
            expect(sounds.size).toBe(7);
            expect(scale).toHaveLength(7);
            expect(scale.filter((note) => note.role === 'color')).toHaveLength(
              addedIntervals(quality, color).length,
            );
          }
        }
      }
    }
  });

  it('coloca las tensiones por encima del acorde', () => {
    // G13: G B D F A E sobre un G grave.
    expect(voicing([7, 11, 2, 5, 9, 4])).toEqual([43, 55, 59, 62, 65, 69, 76]);
  });
});
