import { Injectable } from '@angular/core';

const C3 = 48;
const ATTACK = 0.01;
const DECAY = 1.6;
const SILENCE = 0.0001;
const NOTE_GAIN = 0.09;
/** Segundos entre cuerdas de un rasgueo. */
const STRUM_GAP = 0.028;

interface PlayingChord {
  readonly output: GainNode;
  readonly oscillators: readonly OscillatorNode[];
}

/** Toca acordes con Web Audio. Sin AudioContext (pruebas, SSR) no hace nada. */
@Injectable({ providedIn: 'root' })
export class ChordPlayer {
  private context?: AudioContext;
  private destination?: AudioNode;
  private current?: PlayingChord;

  /** @param pitchClasses semitonos 0-11, con la fundamental primero. */
  play(pitchClasses: number[]): void {
    if (pitchClasses.length > 0) this.sound(voicing(pitchClasses), 0);
  }

  /** Toca notas MIDI exactas de grave a aguda, como un rasgueo. */
  strum(midi: readonly number[]): void {
    this.sound(midi, STRUM_GAP);
  }

  private sound(notes: readonly number[], gap: number): void {
    const context = this.ensureContext();
    if (!context || !this.destination || notes.length === 0) {
      return;
    }
    if (context.state !== 'running') {
      // El navegador lo mantiene suspendido hasta el primer gesto.
      context.resume().catch(() => undefined);
    }

    const now = context.currentTime;
    this.release(now);

    const output = context.createGain();
    output.connect(this.destination);
    // Más notas, cada una más suave: el volumen total no cambia.
    output.gain.value = Math.sqrt(4 / Math.max(4, notes.length));
    const oscillators = notes.flatMap((midi, index) =>
      this.startNote(context, output, midi, now + index * gap),
    );
    oscillators[oscillators.length - 1].onended = () => output.disconnect();
    this.current = { output, oscillators };
  }

  private ensureContext(): AudioContext | undefined {
    if (!this.context && typeof AudioContext !== 'undefined') {
      try {
        const context = new AudioContext();
        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 1800;
        const compressor = context.createDynamicsCompressor();
        filter.connect(compressor).connect(context.destination);
        this.context = context;
        this.destination = filter;
      } catch {
        // Sin dispositivo de audio: la app sigue en silencio.
      }
    }
    return this.context;
  }

  /** Apaga el acorde anterior con una caída corta para que no haga clic. */
  private release(now: number): void {
    if (!this.current) {
      return;
    }
    this.current.output.gain.setTargetAtTime(0, now, 0.03);
    this.current.oscillators.forEach((oscillator) => oscillator.stop(now + 0.2));
    this.current = undefined;
  }

  private startNote(
    context: AudioContext,
    output: AudioNode,
    midi: number,
    now: number,
  ): OscillatorNode[] {
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(SILENCE, now);
    envelope.gain.exponentialRampToValueAtTime(NOTE_GAIN, now + ATTACK);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, now + ATTACK + DECAY);
    envelope.connect(output);

    const frequency = 440 * 2 ** ((midi - 69) / 12);
    // Triángulo y seno algo desafinados: un timbre redondo, sin aspereza.
    return (['triangle', 'sine'] as const).map((type, index) => {
      const oscillator = context.createOscillator();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      oscillator.detune.value = index === 0 ? -3 : 3;
      oscillator.connect(envelope);
      oscillator.start(now);
      oscillator.stop(now + ATTACK + DECAY + 0.05);
      return oscillator;
    });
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
