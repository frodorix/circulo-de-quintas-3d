import { MusicalKey, NodeId } from '../graph/graph.model';
import { chordLabel, degreeEdges, diatonicDegrees, keyTonicId, parseNodeId } from './harmony';
import { chordRoles, leapEdges } from './leaps';

const ALL_KEYS: MusicalKey[] = (['major', 'minor'] as const).flatMap((mode) =>
  Array.from({ length: 12 }, (_, position) => ({ position, mode })),
);

const name = (id: NodeId, key: MusicalKey) => chordLabel(parseNodeId(id), key, 'letters');

function leapsFrom(chord: string, key: MusicalKey): string[] {
  return leapEdges(key)
    .filter((edge) => name(edge.source, key) === chord)
    .map((edge) => name(edge.target, key))
    .sort();
}

function numerals(chord: string, key: MusicalKey): (string | null)[] {
  const entry = [...chordRoles(key)].find(([id]) => name(id, key) === chord);
  return entry?.[1].map((role) => role.numeral) ?? [];
}

describe('saltos fuera de la tonalidad', () => {
  const cMajor: MusicalKey = { position: 0, mode: 'major' };
  const aMinor: MusicalKey = { position: 0, mode: 'minor' };
  const eMajor: MusicalKey = { position: 4, mode: 'major' };

  it('resuelve las dominantes y sensibles secundarias de C mayor', () => {
    const resolutions = { D: 'G', A: 'Dm', E: 'Am', B: 'Em' };
    for (const [chord, target] of Object.entries(resolutions)) {
      expect(leapsFrom(chord, cMajor)).toContain(target);
    }
    const leading = { 'F♯°': 'G', 'C♯°': 'Dm', 'G♯°': 'Am', 'D♯°': 'Em', 'E°': 'F' };
    for (const [chord, target] of Object.entries(leading)) {
      expect(leapsFrom(chord, cMajor)).toEqual([target]);
    }
    expect(numerals('D', cMajor)).toEqual(['V/V']);
    expect(numerals('A', cMajor)).toEqual(['V/ii']);
  });

  it('presta de C menor y modula por acorde común', () => {
    expect(leapsFrom('F', cMajor)).toContain('Fm');
    expect(leapsFrom('Fm', cMajor)).toContain('C');
    expect(leapsFrom('A♭', cMajor)).toContain('B♭');
    expect(leapsFrom('B♭', cMajor)).toContain('C');
    expect(leapsFrom('Am', cMajor)).toContain('D');
    expect(numerals('Fm', cMajor)).toEqual(['iv']);
    expect(numerals('Gm', cMajor)).toEqual(['v', 'ii']);
    expect(numerals('D♭', cMajor)).toEqual(['♭II']);
  });

  it('ofrece la dominante mayor en A menor', () => {
    expect(leapsFrom('Dm', aMinor)).toContain('E');
    expect(leapsFrom('E', aMinor)).toContain('Am');
    expect(leapsFrom('G♯°', aMinor)).toContain('Am');
    expect(numerals('E', aMinor)).toEqual(['V']);
    expect(numerals('B♭', aMinor)).toEqual(['♭II', 'VI']);
  });

  it('escribe los acordes ajenos según la tonalidad', () => {
    expect(leapsFrom('C♯', eMajor)).toEqual(['F♯m']);
  });

  describe.each(ALL_KEYS)('posición $position, modo $mode', (key) => {
    const inKey = new Set(diatonicDegrees(key).map((degree) => degree.nodeId));
    const leaps = leapEdges(key);

    it('siempre participa un acorde ajeno, sin saltos repetidos', () => {
      expect(new Set(leaps.map((e) => `${e.source}>${e.target}`)).size).toBe(leaps.length);
      for (const { source, target } of leaps) {
        expect(source).not.toBe(target);
        expect(inKey.has(source) && inKey.has(target)).toBe(false);
      }
    });

    it('da un papel a los 29 acordes ajenos', () => {
      const roles = chordRoles(key);
      expect(roles.size).toBe(29);
      for (const [id, list] of roles) {
        expect(inKey.has(id)).toBe(false);
        expect(list.length).toBeGreaterThan(0);
      }
    });

    it('permite volver a la tónica desde cualquier acorde', () => {
      const edges = [...leaps, ...degreeEdges(key)];
      const reachable = new Set<NodeId>([keyTonicId(key)]);
      for (let size = 0; size !== reachable.size;) {
        size = reachable.size;
        for (const { source, target } of edges) if (reachable.has(target)) reachable.add(source);
      }
      expect(reachable.size).toBe(36);
    });
  });
});
