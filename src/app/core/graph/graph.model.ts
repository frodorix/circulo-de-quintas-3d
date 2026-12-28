/** Contrato común entre la teoría musical, la escena 3D y la interfaz. */

export type ChordQuality = 'major' | 'minor' | 'diminished';
export type KeyMode = 'major' | 'minor';
/** Notas que se suman a la tríada o, en los sus, sustituyen a la tercera. */
export type ChordColor =
  | 'triad'
  | '6'
  | 'add9'
  | 'maj7'
  | 'maj9'
  | '7'
  | '9'
  | '13'
  | '7♭9'
  | '7♯9'
  | '7♭5'
  | '7♯5'
  | '7♯11'
  | 'm6'
  | 'm7'
  | 'm9'
  | 'm7♭5'
  | '°7'
  | 'sus2'
  | 'sus4';
export type HarmonicFunction = 'tonic' | 'subdominant' | 'dominant';
export type NoteNaming = 'letters' | 'solfege';

/** Posición en el círculo de quintas, en sentido horario: 0 = Do, 1 = Sol … 11 = Fa. */
export type CirclePosition = number;

/** `major-0`, `minor-3`, `diminished-11`… */
export type NodeId = `${ChordQuality}-${number}`;

/** Un acorde del círculo. Los tres de una misma posición comparten armadura:
 *  en la posición 0 están C, Am y B°. */
export interface ChordNode {
  readonly id: NodeId;
  readonly quality: ChordQuality;
  readonly position: CirclePosition;
}

/**
 * - `fifth`: vecinos en el círculo (mayor-mayor y menor-menor).
 * - `relative`: mayor y su relativa menor.
 * - `leading`: disminuido de sensible y el mayor en el que resuelve.
 */
export type StructuralEdgeKind = 'fifth' | 'relative' | 'leading';

export interface StructuralEdge {
  readonly kind: StructuralEdgeKind;
  readonly source: NodeId;
  readonly target: NodeId;
}

/** Tonalidad: `position` es la del círculo, así que C mayor y A menor son ambas 0. */
export interface MusicalKey {
  readonly position: CirclePosition;
  readonly mode: KeyMode;
}

export interface ScaleDegree {
  readonly nodeId: NodeId;
  /** 1 a 7 */
  readonly degree: number;
  /** I, ii, iii, IV, V, vi, vii° en mayor; i, ii°, III, iv, v, VI, VII en menor natural. */
  readonly numeral: string;
  readonly harmonicFunction: HarmonicFunction;
}

/** Movimiento habitual de un grado a otro dentro de la tonalidad (dirigido). */
export interface DegreeEdge {
  readonly source: NodeId;
  readonly target: NodeId;
}

/**
 * - `secondary`: dominante o sensible de un grado que no es la tónica (D → G en C mayor).
 * - `borrowed`: prestado del modo homónimo (Fm → C en C mayor).
 * - `modulation`: paso hacia una tonalidad vecina por un acorde común (Am → D).
 * - `circle`: acorde lejano que vuelve por el círculo de quintas.
 */
export type LeapKind = 'secondary' | 'borrowed' | 'modulation' | 'circle';

/** Movimiento dirigido que entra o sale de un acorde ajeno a la tonalidad. */
export interface LeapEdge {
  readonly kind: LeapKind;
  readonly source: NodeId;
  readonly target: NodeId;
}

/** Qué hace en la tonalidad un acorde que no pertenece a ella. */
export type ChordRole =
  | {
      readonly kind: 'secondary';
      readonly numeral: string;
      /** Acorde en el que resuelve. */
      readonly target: NodeId;
      readonly newKey: MusicalKey;
    }
  /** Sin `from` es el napolitano, que no viene del modo homónimo. */
  | { readonly kind: 'borrowed'; readonly numeral: string; readonly from?: MusicalKey }
  | { readonly kind: 'modulation'; readonly numeral: string; readonly newKey: MusicalKey }
  | { readonly kind: 'circle'; readonly numeral: null };

export interface CircleGraph {
  readonly nodes: readonly ChordNode[];
  readonly edges: readonly StructuralEdge[];
}

/** Nombre de un acorde partido en nota y tipo: C + maj7. */
export interface ChordName {
  readonly root: string;
  readonly suffix: string;
}

/** Todo lo que la escena necesita para pintar un estado. Es inmutable. */
export interface SceneState {
  readonly key: MusicalKey;
  /** Siempre 7, ordenados por grado. */
  readonly degrees: readonly ScaleDegree[];
  readonly degreeEdges: readonly DegreeEdge[];
  readonly leapEdges: readonly LeapEdge[];
  /** Papeles de los acordes ajenos a la tonalidad. */
  readonly roles: ReadonlyMap<NodeId, readonly ChordRole[]>;
  readonly selectedId: NodeId;
  /** Notas añadidas a cada acorde con color; los que son tríada no aparecen. */
  readonly satellites: ReadonlyMap<NodeId, readonly string[]>;
  /** Destino en el que resuelve con más fuerza el acorde elegido. */
  readonly strongTarget: NodeId | null;
  /** Un sus resuelve primero en su propia tríada. */
  readonly resolvesInPlace: boolean;
  /** Nombre visible de los 36 nodos, ya escrito según tonalidad y notación. */
  readonly names: ReadonlyMap<NodeId, ChordName>;
}
