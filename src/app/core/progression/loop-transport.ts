/** Segundos que se programan por adelantado: absorben los retrasos del navegador. */
export const LOOKAHEAD = 0.15;
/** Margen antes de la primera nota. */
const LEAD_IN = 0.08;
const COUNT_IN_BEATS = 4;

export interface Beat {
  /** Paso de la progresión, o `null` durante la cuenta de entrada. */
  readonly step: number | null;
  /** Tiempo dentro del paso, o de la cuenta, desde 0. */
  readonly beat: number;
}

export interface TransportPorts {
  /** Reloj en segundos. El del audio, para no depender de temporizadores. */
  now(): number;
  /** Segundos entre programar y oír: la interfaz espera lo mismo. */
  latency(): number;
  /** Tiempos de cada paso. Se consulta en cada avance: se puede editar en marcha. */
  beats(): readonly number[];
  tempo(): number;
  /** Con antelación, para programar el sonido en su instante exacto. */
  schedule(beat: Beat, time: number): void;
  /** Cuando el tiempo suena, para mover la interfaz. */
  reach(beat: Beat): void;
}

/**
 * Recorre los pasos en bucle. No tiene reloj propio: alguien llama a `pump` a
 * menudo, y da igual con cuánta regularidad mientras sea antes de `LOOKAHEAD`.
 */
export class LoopTransport {
  private running = false;
  private next: Beat = { step: 0, beat: 0 };
  private nextTime = 0;
  /** Paso por el que se entra al terminar la cuenta. */
  private entry = 0;
  private pending: { beat: Beat; time: number }[] = [];

  constructor(private readonly ports: TransportPorts) {}

  start(step: number, countIn: boolean): void {
    this.running = true;
    this.entry = step;
    this.restart(countIn ? { step: null, beat: 0 } : { step, beat: 0 });
  }

  jump(step: number): void {
    if (this.running) this.restart({ step, beat: 0 });
  }

  stop(): void {
    this.running = false;
    this.pending = [];
  }

  pump(): void {
    if (!this.running) return;
    const now = this.ports.now();
    // Tras un bloqueo largo se retoma aquí, sin disparar de golpe lo atrasado.
    if (this.nextTime < now - LOOKAHEAD) this.nextTime = now;

    while (this.running && this.nextTime < now + LOOKAHEAD) {
      const beat = this.settle(this.next);
      if (!beat) return;
      this.ports.schedule(beat, this.nextTime);
      this.pending.push({ beat, time: this.nextTime });
      this.nextTime += 60 / this.ports.tempo();
      this.next = { step: beat.step, beat: beat.beat + 1 };
    }
    const heard = now - this.ports.latency();
    while (this.pending.length > 0 && this.pending[0].time <= heard) {
      this.ports.reach(this.pending.shift()!.beat);
    }
  }

  private restart(from: Beat): void {
    this.pending = [];
    this.next = from;
    this.nextTime = this.ports.now() + LEAD_IN;
    this.pump();
  }

  /** Pasa al paso siguiente si el actual ya se completó o dejó de existir. */
  private settle({ step, beat }: Beat): Beat | null {
    const beats = this.ports.beats();
    if (beats.length === 0) {
      this.stop();
      return null;
    }
    if (step === null) {
      return beat < COUNT_IN_BEATS ? { step, beat } : { step: this.entry % beats.length, beat: 0 };
    }
    if (step < beats.length && beat < beats[step]) return { step, beat };
    return { step: (step + 1) % beats.length, beat: 0 };
  }
}
