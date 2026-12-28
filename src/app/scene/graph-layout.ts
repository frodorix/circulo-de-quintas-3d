import { ChordNode, ChordQuality, CirclePosition } from '../core/graph/graph.model';

export interface Point3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export const POSITIONS = 12;
export const STEP_ANGLE = (2 * Math.PI) / POSITIONS;

/** Cono de altavoz: los mayores en el borde, los disminuidos al fondo. */
export const RINGS: Record<ChordQuality, { readonly radius: number; readonly z: number }> = {
  major: { radius: 6, z: 0 },
  minor: { radius: 4.1, z: -1.6 },
  diminished: { radius: 2.4, z: -3 },
};

/** Avance hacia el espectador de los siete acordes de la tonalidad. */
export const KEY_ADVANCE = 1.6;

/** Lugar del nodo en el círculo sin girar, con Do en las 12 y sentido horario. */
export function homePosition(node: Pick<ChordNode, 'quality' | 'position'>): Point3 {
  const { radius, z } = RINGS[node.quality];
  const angle = node.position * STEP_ANGLE;
  return { x: radius * Math.sin(angle), y: radius * Math.cos(angle), z };
}

/** Giro equivalente a `position` arriba que queda más cerca del giro actual. */
export function nearestSpin(current: number, position: CirclePosition): number {
  const turn = 2 * Math.PI;
  const target = position * STEP_ANGLE;
  return target + Math.round((current - target) / turn) * turn;
}
