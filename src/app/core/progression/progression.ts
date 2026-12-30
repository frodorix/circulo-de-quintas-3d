import {
  ChordColor,
  ChordQuality,
  CirclePosition,
  KeyMode,
  MusicalKey,
  NodeId,
} from '../graph/graph.model';
import { COLORS_BY_QUALITY } from '../theory/chord-color';
import { nodeId, parseNodeId } from '../theory/harmony';
import { mod } from '../theory/pitch';

export const MAX_STEPS = 32;
export const BEATS = [1, 2, 4, 8] as const;
export type Beats = (typeof BEATS)[number];

export const MIN_TEMPO = 40;
export const MAX_TEMPO = 200;
export const DEFAULT_TEMPO = 80;

/** Un acorde de la progresión, relativo a la tonalidad: cambiarla transporta todo. */
export interface ProgressionStep {
  readonly quality: ChordQuality;
  /** Distancia en el círculo desde la tonalidad, 0 a 11. */
  readonly offset: CirclePosition;
  readonly color: ChordColor;
  readonly beats: Beats;
}

export function stepNode({ quality, offset }: ProgressionStep, key: MusicalKey): NodeId {
  return nodeId(quality, key.position + offset);
}

export function stepFrom(
  id: NodeId,
  key: MusicalKey,
  color: ChordColor,
  beats: Beats = 4,
): ProgressionStep {
  const { quality, position } = parseNodeId(id);
  return { quality, offset: mod(position - key.position, 12), color, beats };
}

export function clampTempo(tempo: number): number {
  return Math.min(MAX_TEMPO, Math.max(MIN_TEMPO, Math.round(tempo)));
}

// --- Plantillas ---

export interface ProgressionTemplate {
  readonly name: string;
  readonly steps: readonly ProgressionStep[];
}

/** `M0:7` es el mayor en la posición de la tonalidad, con séptima. */
function steps(codes: string, beats: Beats = 4): ProgressionStep[] {
  const qualities = { M: 'major', m: 'minor', d: 'diminished' } as const;
  return codes.split(' ').map((code) => {
    const [chord, color = 'triad'] = code.split(':');
    return {
      quality: qualities[chord[0] as keyof typeof qualities],
      offset: mod(Number(chord.slice(1)), 12),
      color: color as ChordColor,
      beats,
    };
  });
}

export const TEMPLATES: Record<KeyMode, readonly ProgressionTemplate[]> = {
  major: [
    { name: 'I V vi IV', steps: steps('M0 M1 m0 M-1') },
    { name: 'I vi IV V', steps: steps('M0 m0 M-1 M1') },
    { name: 'I iii IV V', steps: steps('M0 m1 M-1 M1') },
    { name: 'I IV V', steps: steps('M0 M-1 M1 M1') },
    { name: 'ii V I', steps: steps('m-1:m7 M1:7 M0:maj7 M0:maj7') },
    {
      name: 'Blues',
      steps: steps('M0:7 M0:7 M0:7 M0:7 M-1:7 M-1:7 M0:7 M0:7 M1:7 M-1:7 M0:7 M1:7'),
    },
  ],
  minor: [
    { name: 'i VI III VII', steps: steps('m0 M-1 M0 M1') },
    { name: 'i iv V i', steps: steps('m0 m-1 M4:7 m0') },
    { name: 'i VII VI V', steps: steps('m0 M1 M-1 M4') },
  ],
};

// --- Texto para guardar y compartir ---

export interface SharedProgression {
  readonly key: MusicalKey;
  readonly tempo: number;
  readonly steps: readonly ProgressionStep[];
}

const QUALITY_CODES: Record<ChordQuality, string> = { major: 'M', minor: 'm', diminished: 'd' };
const MODE_CODES: Record<KeyMode, string> = { major: 'M', minor: 'm' };

/** Solo letras y números, para que un enlace pase intacto por cualquier chat. */
const colorCode = (color: ChordColor) =>
  color.replace('♭', 'b').replace('♯', 's').replace('°', 'o');

/** `0M-80-M0_triad_4.m1_m7_2`: tonalidad, tempo y acordes. */
export function encodeProgression({ key, tempo, steps }: SharedProgression): string {
  const chords = steps.map(
    ({ quality, offset, color, beats }) =>
      `${QUALITY_CODES[quality]}${offset}_${colorCode(color)}_${beats}`,
  );
  return `${key.position}${MODE_CODES[key.mode]}-${tempo}-${chords.join('.')}`;
}

/** Devuelve `null` si algo no encaja: el texto puede venir de cualquier parte. */
export function decodeProgression(text: unknown): SharedProgression | null {
  if (typeof text !== 'string' || text.length > 1000) return null;
  const match = /^(\d{1,2})([Mm])-(\d{2,3})-([\w.]*)$/.exec(text);
  if (!match) return null;
  const position = Number(match[1]);
  const tempo = Number(match[3]);
  if (position > 11 || tempo < MIN_TEMPO || tempo > MAX_TEMPO) return null;

  const chords = match[4] === '' ? [] : match[4].split('.');
  if (chords.length > MAX_STEPS) return null;
  const steps: ProgressionStep[] = [];
  for (const chord of chords) {
    const step = decodeStep(chord);
    if (!step) return null;
    steps.push(step);
  }
  return { key: { position, mode: match[2] === 'M' ? 'major' : 'minor' }, tempo, steps };
}

function decodeStep(text: string): ProgressionStep | null {
  const match = /^([Mmd])(\d{1,2})_([a-z0-9]+)_(\d)$/.exec(text);
  if (!match) return null;
  const quality = (Object.keys(QUALITY_CODES) as ChordQuality[]).find(
    (option) => QUALITY_CODES[option] === match[1],
  )!;
  const offset = Number(match[2]);
  const color = COLORS_BY_QUALITY[quality].find((option) => colorCode(option) === match[3]);
  const beats = BEATS.find((option) => option === Number(match[4]));
  return offset < 12 && color && beats ? { quality, offset, color, beats } : null;
}
