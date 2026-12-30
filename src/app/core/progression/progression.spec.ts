import { KeyMode, MusicalKey } from '../graph/graph.model';
import { COLORS_BY_QUALITY } from '../theory/chord-color';
import {
  BEATS,
  MAX_STEPS,
  ProgressionStep,
  TEMPLATES,
  decodeProgression,
  encodeProgression,
  stepFrom,
  stepNode,
} from './progression';

const C_MAJOR: MusicalKey = { position: 0, mode: 'major' };

describe('progresión', () => {
  it('se transporta al cambiar de tonalidad', () => {
    const [i, iii, iv, v] = TEMPLATES.major.find(({ name }) => name === 'I iii IV V')!.steps;
    expect([i, iii, iv, v].map((step) => stepNode(step, C_MAJOR))).toEqual([
      'major-0',
      'minor-1',
      'major-11',
      'major-1',
    ]);
    // En D mayor: D, F♯m, G, A.
    const dMajor: MusicalKey = { position: 2, mode: 'major' };
    expect([i, iii, iv, v].map((step) => stepNode(step, dMajor))).toEqual([
      'major-2',
      'minor-3',
      'major-1',
      'major-3',
    ]);
  });

  it('guarda cada acorde relativo a la tonalidad', () => {
    const key: MusicalKey = { position: 10, mode: 'minor' };
    const step = stepFrom('major-2', key, '7', 2);
    expect(step).toEqual({ quality: 'major', offset: 4, color: '7', beats: 2 });
    expect(stepNode(step, key)).toBe('major-2');
  });

  it('tiene plantillas válidas y un blues de doce compases', () => {
    for (const mode of ['major', 'minor'] as KeyMode[]) {
      for (const { steps } of TEMPLATES[mode]) {
        for (const { quality, color, offset } of steps) {
          expect(COLORS_BY_QUALITY[quality]).toContain(color);
          expect(offset).toBeGreaterThanOrEqual(0);
          expect(offset).toBeLessThan(12);
        }
      }
    }
    expect(TEMPLATES.major.find(({ name }) => name === 'Blues')!.steps).toHaveLength(12);
  });

  it('va y vuelve en texto con cualquier acorde, solo con caracteres seguros', () => {
    const all = (['major', 'minor', 'diminished'] as const).flatMap((quality) =>
      COLORS_BY_QUALITY[quality].map((color, index): ProgressionStep => ({
        quality,
        offset: index % 12,
        color,
        beats: BEATS[index % BEATS.length],
      })),
    );
    expect(all.length).toBeLessThanOrEqual(MAX_STEPS);
    const shared = { key: { position: 11, mode: 'minor' } as const, tempo: 132, steps: all };
    const text = encodeProgression(shared);
    expect(text).toMatch(/^[\w.-]+$/);
    expect(decodeProgression(text)).toEqual(shared);
  });

  it.each([
    null,
    42,
    '',
    'hola',
    '12M-80-M0_triad_4',
    '0M-39-M0_triad_4',
    '0M-201-M0_triad_4',
    '0M-80-M12_triad_4',
    '0M-80-M0_triad_3',
    '0M-80-M0_m7_4',
    '0M-80-x0_triad_4',
    '0M-80-M0_triad_4.',
    '0M-80-<script>',
    `0M-80-${Array(MAX_STEPS + 1)
      .fill('M0_triad_4')
      .join('.')}`,
  ])('rechaza texto inválido: %s', (text) => {
    expect(decodeProgression(text)).toBeNull();
  });
});
