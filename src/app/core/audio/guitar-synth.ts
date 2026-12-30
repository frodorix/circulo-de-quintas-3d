import { pluckString } from './plucked-string';

const RING = 3;
const NOTE_GAIN = 0.3;
/** Caída al apagar un acorde: corta sin chasquido. */
const RELEASE = 0.035;

interface Strum {
  readonly output: GainNode;
  readonly sources: readonly AudioBufferSourceNode[];
  readonly end: number;
}

export interface StrumOptions {
  /** Segundos entre cuerdas. */
  readonly gap?: number;
  /** Fuerza, de 0 a 1. */
  readonly velocity?: number;
}

/** Guitarra y claqueta sobre cualquier contexto de audio, también uno sin tiempo real. */
export class GuitarSynth {
  private readonly input: AudioNode;
  private readonly clicks: GainNode;
  private readonly strings = new Map<number, AudioBuffer>();
  private strums: Strum[] = [];

  constructor(private readonly context: BaseAudioContext) {
    // Una caja de madera, a grandes rasgos: cuerpo en los graves y agudos redondeados.
    const body = context.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = 190;
    body.Q.value = 0.9;
    body.gain.value = 4;
    const top = context.createBiquadFilter();
    top.type = 'lowpass';
    top.frequency.value = 4200;
    const compressor = context.createDynamicsCompressor();
    body.connect(top).connect(compressor).connect(context.destination);
    this.input = body;
    this.clicks = context.createGain();
    this.clicks.connect(context.destination);
  }

  /** Rasguea notas MIDI de grave a aguda en un instante, apagando el acorde anterior. */
  strum(
    midi: readonly number[],
    time: number,
    { gap = 0.018, velocity = 1 }: StrumOptions = {},
  ): void {
    this.release(time);
    const output = this.context.createGain();
    // Más cuerdas, cada una más suave: el volumen total no cambia.
    output.gain.value = NOTE_GAIN * velocity * Math.sqrt(4 / Math.max(4, midi.length));
    output.connect(this.input);
    const sources = midi.map((note, index) => {
      const source = this.context.createBufferSource();
      source.buffer = this.string(note);
      source.connect(output);
      source.start(time + index * gap);
      return source;
    });
    sources[sources.length - 1].onended = () => output.disconnect();
    this.strums.push({ output, sources, end: time + RING + midi.length * gap });
  }

  click(time: number, accent: boolean): void {
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.frequency.value = accent ? 1760 : 1175;
    envelope.gain.setValueAtTime(accent ? 0.22 : 0.13, time);
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    oscillator.connect(envelope).connect(this.clicks);
    oscillator.start(time);
    oscillator.stop(time + 0.06);
  }

  /** Calla todo, incluido lo que estaba programado. */
  silence(time: number): void {
    this.release(time);
  }

  private release(time: number): void {
    for (const { output, sources, end } of this.strums) {
      if (end <= time) continue;
      output.gain.setTargetAtTime(0, time, RELEASE);
      for (const source of sources) source.stop(time + RELEASE * 8);
    }
    this.strums = [];
  }

  private string(midi: number): AudioBuffer {
    let buffer = this.strings.get(midi);
    if (!buffer) {
      const samples = pluckString(this.context.sampleRate, midi, RING);
      buffer = this.context.createBuffer(1, samples.length, this.context.sampleRate);
      buffer.copyToChannel(samples, 0);
      this.strings.set(midi, buffer);
    }
    return buffer;
  }
}
