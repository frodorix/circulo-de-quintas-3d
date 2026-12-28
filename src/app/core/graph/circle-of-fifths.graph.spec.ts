import { buildCircleGraph } from './circle-of-fifths.graph';

describe('buildCircleGraph', () => {
  const { nodes, edges } = buildCircleGraph();

  it('tiene 36 nodos distintos', () => {
    expect(nodes).toHaveLength(36);
    expect(new Set(nodes.map((node) => node.id)).size).toBe(36);
  });

  it('tiene 48 aristas sin duplicados en ningún sentido', () => {
    const pairs = edges.map(({ source, target }) => [source, target].sort().join('|'));
    expect(edges).toHaveLength(48);
    expect(new Set(pairs).size).toBe(48);
  });

  it('reparte las aristas por tipo', () => {
    const count = (kind: string) => edges.filter((edge) => edge.kind === kind).length;
    expect([count('fifth'), count('relative'), count('leading')]).toEqual([24, 12, 12]);
  });

  it('solo une nodos existentes y cierra el círculo', () => {
    const ids = new Set(nodes.map((node) => node.id));
    expect(edges.every(({ source, target }) => ids.has(source) && ids.has(target))).toBe(true);
    expect(edges).toContainEqual({ kind: 'fifth', source: 'major-11', target: 'major-0' });
    expect(edges).toContainEqual({ kind: 'leading', source: 'diminished-0', target: 'major-0' });
  });
});
