import {
  ChordQuality,
  ChordRole,
  CirclePosition,
  KeyMode,
  LeapEdge,
  LeapKind,
  MusicalKey,
  NodeId,
  ScaleDegree,
} from '../graph/graph.model';
import { diatonicDegrees, nodeId, parseNodeId, signedDistance } from './harmony';

/**
 * Acorde relativo a la tonalidad: calidad (M mayor, m menor, d disminuido) y
 * distancia en el círculo. En C mayor, `M2` es D y `m-4` es Fm.
 */
type ChordCode = `${'M' | 'm' | 'd'}${number}`;
type Move = readonly [kind: LeapKind, source: ChordCode, targets: readonly ChordCode[]];

const QUALITIES: Record<string, ChordQuality> = { M: 'major', m: 'minor', d: 'diminished' };

/** Acordes prestados del modo homónimo. El napolitano se trata aparte. */
const BORROWED: Record<KeyMode, readonly (readonly [ChordCode, string])[]> = {
  major: [
    ['m-3', 'i'],
    ['d-3', 'ii°'],
    ['M-3', '♭III'],
    ['m-4', 'iv'],
    ['m-2', 'v'],
    ['M-4', '♭VI'],
    ['M-2', '♭VII'],
  ],
  minor: [
    ['M3', 'I'],
    ['m2', 'ii'],
    ['m4', '♯iii'],
    ['M2', 'IV'],
    ['M4', 'V'],
    ['m3', '♯vi'],
    ['d3', 'vii°'],
  ],
};

const NEAPOLITAN: Record<KeyMode, ChordCode> = { major: 'M-5', minor: 'M-2' };

/**
 * Saltos habituales. Las resoluciones de dominantes y sensibles secundarias se
 * calculan, así que aquí solo están las entradas y los acordes prestados.
 */
const MOVES: Record<KeyMode, readonly Move[]> = {
  major: [
    // De la tonalidad hacia fuera
    ['secondary', 'M0', ['M3', 'M4', 'd2']],
    ['secondary', 'm-1', ['d4']],
    ['secondary', 'm1', ['M3']],
    ['secondary', 'M-1', ['d1']],
    ['secondary', 'M1', ['d3']],
    ['secondary', 'm0', ['M5']],
    ['borrowed', 'M0', ['M-2']],
    ['borrowed', 'M-1', ['m-4']],
    ['borrowed', 'M1', ['M-4', 'm-3']],
    ['modulation', 'm-1', ['m-2']],
    ['modulation', 'm1', ['M2']],
    ['modulation', 'M-1', ['M-2']],
    ['modulation', 'm0', ['M2']],
    ['modulation', 'd0', ['M4']],
    // Desde los acordes ajenos
    ['borrowed', 'm-3', ['m-4', 'M-4', 'M1']],
    ['borrowed', 'd-3', ['M1']],
    ['borrowed', 'M-3', ['M-4', 'M-1']],
    ['borrowed', 'm-4', ['M0', 'M1', 'd-3', 'M-5']],
    ['borrowed', 'm-2', ['M0']],
    ['borrowed', 'M-4', ['M-2', 'M1']],
    ['borrowed', 'M-2', ['M0', 'M-1', 'M-3']],
    ['borrowed', 'M-5', ['M1']],
    ['modulation', 'm2', ['m1']],
  ],
  minor: [
    ['secondary', 'm0', ['M3']],
    ['secondary', 'M0', ['M3', 'd2']],
    ['secondary', 'm-1', ['d4']],
    ['secondary', 'M-1', ['M2']],
    ['secondary', 'm1', ['M5']],
    ['borrowed', 'm0', ['M4', 'M2']],
    ['borrowed', 'd0', ['M4']],
    ['borrowed', 'm-1', ['M4', 'd3', 'M-2']],
    ['borrowed', 'M-1', ['M4']],
    ['borrowed', 'M1', ['d3']],
    ['modulation', 'M0', ['m-2']],
    ['modulation', 'm1', ['m2']],
    ['borrowed', 'M4', ['m0', 'M-1']],
    ['borrowed', 'd3', ['m0']],
    ['borrowed', 'M2', ['m0']],
    ['borrowed', 'm2', ['M4']],
    ['borrowed', 'm4', ['m3']],
    ['borrowed', 'm3', ['m2']],
    ['borrowed', 'M-2', ['M4']],
    ['modulation', 'm-2', ['M3']],
  ],
};

function resolve(code: ChordCode, key: MusicalKey): NodeId {
  return nodeId(QUALITIES[code[0]], key.position + Number(code.slice(1)));
}

/** Dominante y sensible de un acorde mayor o menor: D y F♯° para G, A y C♯° para Dm. */
function dominantsOf(target: NodeId): { dominant: NodeId; leadingTone: NodeId } {
  const { quality, position } = parseNodeId(target);
  const root = quality === 'minor' ? position + 3 : position;
  return { dominant: nodeId('major', root + 1), leadingTone: nodeId('diminished', root) };
}

/** Grados que pueden tener dominante propia: ni la tónica ni los disminuidos. */
function tonicizable(degrees: readonly ScaleDegree[]): ScaleDegree[] {
  return degrees.filter(
    ({ degree, nodeId: id }) => degree !== 1 && parseNodeId(id).quality !== 'diminished',
  );
}

function allNodeIds(): NodeId[] {
  return Object.values(QUALITIES).flatMap((quality) =>
    Array.from({ length: 12 }, (_, position) => nodeId(quality, position)),
  );
}

/** Papeles de cada acorde ajeno a la tonalidad; todos tienen al menos uno. */
export function chordRoles(key: MusicalKey): Map<NodeId, ChordRole[]> {
  const degrees = diatonicDegrees(key);
  const inKey = new Set(degrees.map((degree) => degree.nodeId));
  const roles = new Map<NodeId, ChordRole[]>(
    allNodeIds()
      .filter((id) => !inKey.has(id))
      .map((id) => [id, []]),
  );

  for (const { nodeId: target, numeral } of tonicizable(degrees)) {
    const { dominant, leadingTone } = dominantsOf(target);
    const { quality, position } = parseNodeId(target);
    const newKey: MusicalKey = { position, mode: quality as KeyMode };
    roles.get(dominant)?.push({ kind: 'secondary', numeral: `V/${numeral}`, target, newKey });
    roles.get(leadingTone)?.push({ kind: 'secondary', numeral: `vii°/${numeral}`, target, newKey });
  }

  const parallel: MusicalKey =
    key.mode === 'major'
      ? { position: parsePosition(key.position - 3), mode: 'minor' }
      : { position: parsePosition(key.position + 3), mode: 'major' };
  for (const [code, numeral] of BORROWED[key.mode]) {
    roles.get(resolve(code, key))?.push({ kind: 'borrowed', numeral, from: parallel });
  }
  roles.get(resolve(NEAPOLITAN[key.mode], key))?.push({ kind: 'borrowed', numeral: '♭II' });

  for (const step of [1, -1]) {
    const newKey: MusicalKey = { position: parsePosition(key.position + step), mode: key.mode };
    for (const { nodeId: id, numeral } of diatonicDegrees(newKey)) {
      const known = roles.get(id);
      // Una dominante secundaria ya dice a qué tonalidad vecina lleva.
      if (known && !known.some((role) => role.kind === 'secondary')) {
        known.push({ kind: 'modulation', numeral, newKey });
      }
    }
  }

  for (const list of roles.values()) {
    if (list.length === 0) list.push({ kind: 'circle', numeral: null });
  }
  return roles;
}

/** Saltos dirigidos en los que participa al menos un acorde ajeno a la tonalidad. */
export function leapEdges(key: MusicalKey): LeapEdge[] {
  const degrees = diatonicDegrees(key);
  const inKey = new Set(degrees.map((degree) => degree.nodeId));
  const edges = new Map<string, LeapEdge>();
  const add = (kind: LeapKind, source: NodeId, target: NodeId) => {
    const id = `${source}>${target}`;
    if (!edges.has(id) && !(inKey.has(source) && inKey.has(target))) {
      edges.set(id, { kind, source, target });
    }
  };

  for (const { nodeId: target } of tonicizable(degrees)) {
    const { dominant, leadingTone } = dominantsOf(target);
    if (!inKey.has(dominant)) add('secondary', dominant, target);
    if (!inKey.has(leadingTone)) add('secondary', leadingTone, target);
  }
  for (const [kind, source, targets] of MOVES[key.mode]) {
    for (const target of targets) add(kind, resolve(source, key), resolve(target, key));
  }

  // Los que siguen sin salida vuelven por el círculo, quinta a quinta.
  const withExit = new Set([...edges.values()].map((edge) => edge.source));
  for (const id of allNodeIds()) {
    if (inKey.has(id) || withExit.has(id)) continue;
    const { quality, position } = parseNodeId(id);
    const homeward = signedDistance(key.position, position) > 0 ? position - 1 : position + 1;
    add(
      'circle',
      id,
      quality === 'diminished' ? nodeId('major', position) : nodeId(quality, homeward),
    );
  }
  return [...edges.values()];
}

function parsePosition(position: number): CirclePosition {
  return ((position % 12) + 12) % 12;
}
