import { FifthsPitch, pitchName } from './pitch';
import { compareChords } from './voice-leading';

/** En quintas: F=-1 C=0 G=1 D=2 A=3 E=4 B=5. */
const C = [0, 4, 1];
const EM = [4, 1, 5];
const F = [-1, 3, 0];
const G7 = [1, 5, 2, -1];
const name = (pitch: FifthsPitch) => pitchName(pitch, 'letters');

function describeChange(from: number[], to: number[]) {
  const { stay, moves } = compareChords(from, to);
  return [
    stay.map(name).join(' '),
    ...moves.map((m) => `${m.from === null ? '-' : name(m.from)}>${name(m.to)}:${m.semitones}`),
  ];
}

describe('compareChords', () => {
  it('de C a Em solo se mueve una nota, medio tono', () => {
    expect(describeChange(C, EM)).toEqual(['E G', 'C>B:-1']);
  });

  it('empareja por el camino más corto', () => {
    expect(describeChange(EM, F)).toEqual(['', 'E>F:1', 'G>A:2', 'B>C:1']);
    expect(describeChange(G7, C)).toEqual(['G', 'B>C:1', 'F>E:-1']);
  });

  it('busca el menor movimiento en conjunto', () => {
    const C7 = [0, 4, 1, -2];
    const F7 = [-1, 3, 0, -3];
    expect(describeChange(C7, F7)).toEqual(['C', 'G>F:-2', 'B♭>A:-1', 'E>E♭:-1']);
  });

  it('señala las notas que se suman sin que otra las deje', () => {
    expect(describeChange(C, [0, 4, 1, -2])).toEqual(['C E G', '->B♭:0']);
    expect(describeChange(C, C)).toEqual(['C E G']);
  });
});
