import { HarmonicFunction } from './core/graph/graph.model';

/** Colores compartidos por la escena 3D. Los mismos valores están en styles.scss. */
export const COLORS = {
  paper: '#d9e3e8',
  ink: '#1a2342',
  idle: '#a9b9c3',
  idleInk: '#3d4c63',
  /** Acorde ajeno a la tonalidad que está elegido o al que apunta un salto. */
  reach: '#4f667a',
  reachInk: '#ffffff',
  line: '#8fa2ae',
} as const;

export const FUNCTION_COLORS: Record<HarmonicFunction, { fill: string; ink: string }> = {
  tonic: { fill: '#2348c4', ink: '#ffffff' },
  subdominant: { fill: '#f0b429', ink: '#1a2342' },
  dominant: { fill: '#cf2f45', ink: '#ffffff' },
};

export const FONT_FAMILY = "'Jost Variable', 'Futura', 'Century Gothic', sans-serif";
