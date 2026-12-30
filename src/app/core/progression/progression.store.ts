import { Injectable, computed, inject, signal } from '@angular/core';
import { ChordColor, HarmonicFunction, NodeId } from '../graph/graph.model';
import { HarmonyStore } from '../harmony.store';
import { colorSuffix } from '../theory/chord-color';
import { chordRoot, parseNodeId } from '../theory/harmony';
import { pitchName } from '../theory/pitch';
import { UiStore } from '../ui.store';
import {
  Beats,
  DEFAULT_TEMPO,
  MAX_STEPS,
  ProgressionStep,
  ProgressionTemplate,
  SharedProgression,
  clampTempo,
  decodeProgression,
  encodeProgression,
  stepFrom,
  stepNode,
} from './progression';

const STORAGE_KEY = 'circulo-de-quintas:progresion';
const HASH_PREFIX = '#p=';
const UNDO_LIMIT = 30;

export interface StepView {
  readonly nodeId: NodeId;
  readonly color: ChordColor;
  readonly beats: Beats;
  readonly label: string;
  readonly numeral: string;
  readonly paint: HarmonicFunction | 'outside';
}

interface Saved {
  readonly progression: SharedProgression | null;
  readonly metronome: boolean;
  readonly countIn: boolean;
}

/** La progresión que se arma y se practica. */
@Injectable({ providedIn: 'root' })
export class ProgressionStore {
  private readonly harmony = inject(HarmonyStore);
  private readonly ui = inject(UiStore);
  private readonly saved = readSaved();

  private readonly _steps = signal(this.saved.progression?.steps ?? []);
  private readonly _tempo = signal(this.saved.progression?.tempo ?? DEFAULT_TEMPO);
  private readonly _metronome = signal(this.saved.metronome);
  private readonly _countIn = signal(this.saved.countIn);
  private readonly _active = signal<number | null>(null);
  private readonly _adding = signal(this._steps().length === 0);
  private readonly history = signal<readonly (readonly ProgressionStep[])[]>([]);

  readonly steps = this._steps.asReadonly();
  readonly tempo = this._tempo.asReadonly();
  readonly metronome = this._metronome.asReadonly();
  readonly countIn = this._countIn.asReadonly();
  /** Paso elegido o, en marcha, el que suena. */
  readonly active = this._active.asReadonly();
  readonly canUndo = computed(() => this.history().length > 0);
  readonly full = computed(() => this._steps().length >= MAX_STEPS);
  /** Con la pestaña abierta, tocar un acorde lo añade. */
  readonly adding = computed(() => this._adding() && this.ui.tab() === 'progression');

  readonly views = computed<readonly StepView[]>(() => {
    const key = this.harmony.key();
    const degrees = new Map(this.harmony.degrees().map((degree) => [degree.nodeId, degree]));
    return this._steps().map((step) => {
      const id = stepNode(step, key);
      const degree = degrees.get(id);
      const root = pitchName(chordRoot(parseNodeId(id), key), this.harmony.naming());
      return {
        nodeId: id,
        color: step.color,
        beats: step.beats,
        label: root + colorSuffix(step.quality, step.color),
        numeral: degree?.numeral ?? this.harmony.roles().get(id)?.[0]?.numeral ?? '',
        paint: degree?.harmonicFunction ?? 'outside',
      };
    });
  });

  /** El paso que viene después del activo; el último vuelve al primero. */
  readonly next = computed<StepView | null>(() => {
    const active = this.active();
    const views = this.views();
    return active === null || views.length < 2 ? null : views[(active + 1) % views.length];
  });

  /** Toque en el grafo o en un grado: elige el acorde y, si se está armando, lo añade. */
  pick(id: NodeId): void {
    this.harmony.select(id);
    if (this.adding()) {
      this.add(id);
    } else {
      this._active.set(null);
    }
  }

  add(id: NodeId): void {
    if (this.full()) return;
    const color = this.harmony.colors().get(id) ?? 'triad';
    this.edit([...this._steps(), stepFrom(id, this.harmony.key(), color)]);
    this._active.set(this._steps().length - 1);
  }

  /** Marca un paso y muestra su acorde, sin tocarlo. */
  activate(index: number): void {
    const view = this.views()[index];
    if (!view) return;
    this._active.set(index);
    this.harmony.show(view.nodeId, view.color);
  }

  remove(index: number): void {
    this.edit(this._steps().filter((_, other) => other !== index));
    const last = this._steps().length - 1;
    if (last < 0) {
      this._active.set(null);
      this._adding.set(true);
    } else {
      this.activate(Math.min(index, last));
    }
  }

  move(index: number, by: -1 | 1): void {
    const target = index + by;
    if (target < 0 || target >= this._steps().length) return;
    const steps = [...this._steps()];
    [steps[index], steps[target]] = [steps[target], steps[index]];
    this.edit(steps);
    this._active.set(target);
  }

  setBeats(index: number, beats: Beats): void {
    this.replace(index, { beats });
  }

  setColor(index: number, color: ChordColor): void {
    this.replace(index, { color });
    this.activate(index);
  }

  loadTemplate({ steps }: ProgressionTemplate): void {
    this.edit(steps);
    this._adding.set(false);
    this.activate(0);
  }

  clear(): void {
    this.edit([]);
    this._active.set(null);
    this._adding.set(true);
  }

  undo(): void {
    const history = this.history();
    if (history.length === 0) return;
    this._steps.set(history[history.length - 1]);
    this.history.set(history.slice(0, -1));
    this._active.set(null);
    this.persist();
  }

  toggleAdding(): void {
    this._adding.update((adding) => !adding);
  }

  setTempo(tempo: number): void {
    if (!Number.isFinite(tempo)) return;
    this._tempo.set(clampTempo(tempo));
    this.persist();
  }

  toggleMetronome(): void {
    this._metronome.update((metronome) => !metronome);
    this.persist();
  }

  toggleCountIn(): void {
    this._countIn.update((countIn) => !countIn);
    this.persist();
  }

  /** Dirección con la progresión dentro. Respeta la carpeta donde esté publicada la app. */
  link(): string {
    const { origin, pathname } = window.location;
    return `${origin}${pathname}${HASH_PREFIX}${this.encoded()}`;
  }

  /** Abre una progresión recibida por enlace. Devuelve si era válida. */
  openLink(hash: string): boolean {
    if (!hash.startsWith(HASH_PREFIX)) return false;
    const shared = decodeProgression(hash.slice(HASH_PREFIX.length));
    // Se limpia la dirección: si no, recargar desharía los cambios que se hagan.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    if (!shared || shared.steps.length === 0) return false;
    this.harmony.showKey(shared.key);
    this.edit(shared.steps);
    this.setTempo(shared.tempo);
    this._adding.set(false);
    this.ui.openTab('progression');
    this.activate(0);
    return true;
  }

  private replace(index: number, change: Partial<ProgressionStep>): void {
    this.edit(
      this._steps().map((step, other) => (other === index ? { ...step, ...change } : step)),
    );
  }

  private edit(steps: readonly ProgressionStep[]): void {
    this.history.update((history) => [...history, this._steps()].slice(-UNDO_LIMIT));
    this._steps.set(steps);
    this.persist();
  }

  private encoded(): string {
    return encodeProgression({
      key: this.harmony.key(),
      tempo: this.tempo(),
      steps: this.steps(),
    });
  }

  private persist(): void {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          progression: this.encoded(),
          metronome: this.metronome(),
          countIn: this.countIn(),
        }),
      );
    } catch {
      // Sin almacenamiento, la progresión dura lo que la visita.
    }
  }
}

function readSaved(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    return {
      progression: decodeProgression(raw?.progression),
      metronome: raw?.metronome === true,
      countIn: raw?.countIn !== false,
    };
  } catch {
    return { progression: null, metronome: false, countIn: true };
  }
}
