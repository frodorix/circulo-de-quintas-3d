import { nodeId } from '../theory/harmony';
import { ChordNode, ChordQuality, CircleGraph, StructuralEdge } from './graph.model';

const QUALITIES: readonly ChordQuality[] = ['major', 'minor', 'diminished'];
const POSITIONS = Array.from({ length: 12 }, (_, position) => position);

/** Grafo fijo: 36 acordes y 48 aristas, independiente de la tonalidad. */
export function buildCircleGraph(): CircleGraph {
  const nodes = QUALITIES.flatMap((quality) =>
    POSITIONS.map((position): ChordNode => ({ id: nodeId(quality, position), quality, position })),
  );
  const edges = POSITIONS.flatMap((p): StructuralEdge[] => [
    { kind: 'fifth', source: nodeId('major', p), target: nodeId('major', p + 1) },
    { kind: 'fifth', source: nodeId('minor', p), target: nodeId('minor', p + 1) },
    { kind: 'relative', source: nodeId('major', p), target: nodeId('minor', p) },
    { kind: 'leading', source: nodeId('diminished', p), target: nodeId('major', p) },
  ]);
  return { nodes, edges };
}
