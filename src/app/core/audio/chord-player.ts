import { Injectable } from '@angular/core';
import { GuitarSynth, StrumOptions } from './guitar-synth';

const C3 = 48;
/** Espera máxima a que el navegador permita el audio. */
const UNLOCK_TIMEOUT = 800;

/** Toca acordes con Web Audio. Sin AudioContext (pruebas, SSR) no hace nada. */
@Injectable({ providedIn: 'root' })
export class ChordPlayer {
  private context?: AudioContext;
  private synth?: GuitarSynth;

  /** Hora del reloj de audio, o la del navegador si no hay audio en marcha. */
  now(): number {
    return this.context?.state === 'running' ? this.context.currentTime : performance.now() / 1000;
  }

  /** Lo que tarda en oírse lo que suena ahora; por Bluetooth se nota. */
  latency(): number {
    return this.context?.state === 'running' ? (this.context.outputLatency ?? 0) : 0;
  }

  /** @param pitchClasses semitonos 0-11, con la fundamental primero. */
  play(pitchClasses: number[]): void {
    if (pitchClasses.length > 0) this.strum(voicing(pitchClasses));
  }

  /** Rasguea ya notas MIDI exactas, de grave a aguda. */
  strum(midi: readonly number[]): void {
    const context = this.ensureContext();
    if (!context || midi.length === 0) return;
    // El navegador lo mantiene suspendido hasta el primer gesto.
    if (context.state !== 'running') context.resume().catch(() => undefined);
    this.synth?.strum(midi, context.currentTime);
  }

  /** Prepara el audio dentro de un gesto. Después `now` ya es el reloj definitivo. */
  async unlock(): Promise<void> {
    const context = this.ensureContext();
    if (!context || context.state === 'running') return;
    await Promise.race([
      context.resume().catch(() => undefined),
      new Promise((done) => setTimeout(done, UNLOCK_TIMEOUT)),
    ]);
  }

  /** Programa un rasgueo en un instante de `now`. */
  strumAt(midi: readonly number[], time: number, options?: StrumOptions): void {
    if (this.context?.state === 'running' && midi.length > 0) {
      this.synth?.strum(midi, time, options);
    }
  }

  clickAt(time: number, accent: boolean): void {
    if (this.context?.state === 'running') this.synth?.click(time, accent);
  }

  silence(): void {
    if (this.context) this.synth?.silence(this.context.currentTime);
  }

  private ensureContext(): AudioContext | undefined {
    if (!this.context && typeof AudioContext !== 'undefined') {
      try {
        const context = new AudioContext();
        this.synth = new GuitarSynth(context);
        this.context = context;
      } catch {
        // Sin dispositivo de audio: la app sigue en silencio.
      }
    }
    return this.context;
  }
}

/** Bajo una octava abajo y el acorde desde C3-B3, con cada nota sobre la anterior. */
export function voicing(pitchClasses: readonly number[]): number[] {
  const chord = [C3 + pitchClasses[0]];
  for (const pitch of pitchClasses.slice(1)) {
    const previous = chord[chord.length - 1];
    chord.push(previous + ((((pitch - previous) % 12) + 12) % 12));
  }
  return [chord[0] - 12, ...chord];
}
