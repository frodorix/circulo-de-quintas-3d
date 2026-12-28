import { pitchClass, pitchName } from './pitch';

describe('pitch', () => {
  it.each([
    [0, 'C', 'Do'],
    [-1, 'F', 'Fa'],
    [5, 'B', 'Si'],
    [6, 'F♯', 'Fa♯'],
    [-6, 'G♭', 'Sol♭'],
    [-2, 'B♭', 'Si♭'],
    [13, 'F♯♯', 'Fa♯♯'],
    [-9, 'B♭♭', 'Si♭♭'],
  ])('nombra %i como %s / %s', (pitch, letters, solfege) => {
    expect(pitchName(pitch, 'letters')).toBe(letters);
    expect(pitchName(pitch, 'solfege')).toBe(solfege);
  });

  it('calcula el semitono y respeta la enarmonía', () => {
    expect([0, 1, 2, 3, 4, 5, -1].map(pitchClass)).toEqual([0, 7, 2, 9, 4, 11, 5]);
    expect(pitchClass(6)).toBe(pitchClass(-6));
  });
});
