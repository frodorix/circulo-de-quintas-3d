import { ChordColor, ChordQuality } from '../graph/graph.model';
import { colorIntervals } from '../theory/chord-color';
import { mod, pitchClass } from '../theory/pitch';
import { Voicing, findVoicings, voicingKey } from './voicings';

const COLORS: Record<ChordQuality, readonly ChordColor[]> = {
  major: [
    ...(['triad', '6', 'add9', 'maj7', 'maj9', '7', '9', '13', 'sus2', 'sus4'] as const),
    ...(['7♭9', '7♯9', '7♭5', '7♯5', '7♯11'] as const),
  ],
  minor: ['triad', 'm6', 'm7', 'm9', 'sus2', 'sus4'],
  diminished: ['triad', 'm7♭5', '°7'],
};
const QUALITIES = ['major', 'minor', 'diminished'] as const;

const find = (root: number, quality: ChordQuality, color: ChordColor = 'triad') =>
  findVoicings(root, colorIntervals(quality, color));
const keys = (voicings: readonly Voicing[]) => voicings.map(voicingKey);

describe('findVoicings', () => {
  it('encuentra las formas abiertas de siempre', () => {
    expect(keys(find(0, 'major').root)[0]).toBe('x-3-2-0-1-0');
    expect(keys(find(1, 'major').root)[0]).toBe('3-2-0-0-0-3');
    expect(keys(find(3, 'minor').root)[0]).toBe('x-0-2-2-1-0');
    expect(keys(find(4, 'minor').root)[0]).toBe('0-2-2-0-0-0');
    expect(keys(find(0, 'major', 'maj7').root)[0]).toBe('x-3-2-0-0-0');
    expect(keys(find(1, 'major', '7').root)[0]).toBe('3-2-0-0-0-1');
    expect(keys(find(5, 'major', '7').root)[0]).toBe('x-2-1-2-0-2');
  });

  it('encuentra cejillas y formas de color', () => {
    expect(keys(find(-1, 'major').root)).toContain('1-3-3-2-1-1');
    expect(keys(find(0, 'major').root)).toContain('x-3-5-5-5-3');
    expect(keys(find(0, 'major', '9').root)).toContain('x-3-2-3-3-3');
    expect(keys(find(1, 'major', '13').root)).toContain('3-5-3-4-5-5');
    expect(keys(find(4, 'major', '7♯9').root)).toContain('x-7-6-7-8-x');
  });

  it('reparte los dedos como se enseña', () => {
    const [c] = find(0, 'major').root;
    expect(c.fingers).toEqual([null, 1, null, 2, 3, null]);
    const f = find(-1, 'major').root.find((v) => voicingKey(v) === '1-3-3-2-1-1')!;
    expect(f.fingers).toEqual([1, 1, 2, 4, 3, 1]);
    expect(f.barres).toEqual([{ fret: 1, from: 0, to: 5 }]);
  });

  it('da formas correctas y tocables para cualquier acorde', () => {
    for (const quality of QUALITIES) {
      for (const color of COLORS[quality]) {
        for (let root = 0; root < 12; root++) {
          const intervals = colorIntervals(quality, color);
          const classes = intervals.map((step) => pitchClass(root + step));
          const { root: shapes, inversions } = find(root, quality, color);
          expect(shapes.length).toBeGreaterThanOrEqual(3);
          for (const voicing of [...shapes, ...inversions]) {
            const sounds = voicing.midi.map((note) => mod(note, 12));
            expect(sounds.every((note) => classes.includes(note))).toBe(true);
            expect(sounds[0]).toBe(pitchClass(root + voicing.bass));
            const missing = classes.filter((note) => !sounds.includes(note));
            expect(missing).toEqual(voicing.omitted.map((step) => pitchClass(root + step)));
            const pressed = voicing.frets.filter((fret): fret is number => !!fret);
            expect(Math.max(...pressed) - Math.min(...pressed)).toBeLessThanOrEqual(3);
            expect(Math.max(...voicing.fingers.map((finger) => finger ?? 0))).toBeLessThanOrEqual(
              4,
            );
          }
        }
      }
    }
  });
});
