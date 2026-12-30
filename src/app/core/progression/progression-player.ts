import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { ChordPlayer } from '../audio/chord-player';
import { FretboardStore } from '../guitar/fretboard.store';
import { Voicing, findVoicings, nearestVoicing } from '../guitar/voicings';
import { HarmonyStore } from '../harmony.store';
import { colorIntervals } from '../theory/chord-color';
import { chordRoot, parseNodeId } from '../theory/harmony';
import { Beat, LoopTransport } from './loop-transport';
import { ProgressionStore } from './progression.store';

const PUMP_INTERVAL = 25;
/** Cada cuántos tiempos se repite el acorde, más suave. */
const RESTRUM = 2;

/** Hace sonar la progresión en bucle y mueve la interfaz con ella. */
@Injectable({ providedIn: 'root' })
export class ProgressionPlayer {
  private readonly harmony = inject(HarmonyStore);
  private readonly store = inject(ProgressionStore);
  private readonly neck = inject(FretboardStore);
  private readonly player = inject(ChordPlayer);
  private readonly document = inject(DOCUMENT);

  private readonly _playing = signal(false);
  private readonly _position = signal<Beat | null>(null);
  readonly playing = this._playing.asReadonly();
  /** Tiempo que suena ahora; `null` en pausa. */
  readonly position = this._position.asReadonly();
  /** 4, 3, 2, 1 antes de entrar. */
  readonly counting = computed(() => {
    const position = this.position();
    return position?.step === null ? 4 - position.beat : null;
  });
  /** El último tiempo del acorde: hora de preparar el siguiente. */
  readonly lastBeat = computed(() => {
    const position = this.position();
    if (!position || position.step === null) return false;
    return position.beat === (this.store.steps()[position.step]?.beats ?? 0) - 1;
  });

  /** Forma de cada paso, cerca de donde está la mano. */
  private readonly voicings = computed<readonly Voicing[]>(() =>
    this.store.views().map(({ nodeId, color }) => {
      const node = parseNodeId(nodeId);
      return nearestVoicing(
        findVoicings(chordRoot(node, this.harmony.key()), colorIntervals(node.quality, color)),
        this.neck.picked(),
      );
    }),
  );

  private readonly transport = new LoopTransport({
    now: () => this.player.now(),
    latency: () => this.player.latency(),
    tempo: () => this.store.tempo(),
    beats: () => this.store.steps().map(({ beats }) => beats),
    schedule: (beat, time) => this.schedule(beat, time),
    reach: (beat) => this.reach(beat),
  });
  private pump?: ReturnType<typeof setInterval>;
  private wakeLock?: WakeLockSentinel;

  constructor() {
    const pauseWhenHidden = () => {
      if (this.document.hidden) this.pause();
    };
    this.document.addEventListener('visibilitychange', pauseWhenHidden);
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('visibilitychange', pauseWhenHidden);
      this.pause();
    });

    // Al transportar en marcha, el acorde a la vista pasa a la nueva tonalidad.
    effect(() => {
      this.harmony.key();
      untracked(() => {
        const active = this.store.active();
        if (this.playing() && active !== null) this.store.activate(active);
      });
    });
    // Vaciar la progresión detiene el bucle.
    effect(() => {
      if (this.store.steps().length === 0) untracked(() => this.pause());
    });
    effect(() => {
      if (!this.harmony.sound()) untracked(() => this.player.silence());
    });
  }

  async play(): Promise<void> {
    if (this.playing() || this.store.steps().length === 0) return;
    this._playing.set(true);
    this.harmony.setHeld(true);
    await this.player.unlock();
    // Se pudo pausar mientras el navegador habilitaba el audio.
    if (!this.playing()) return;
    this.player.silence();
    this.transport.start(this.store.active() ?? 0, this.store.countIn());
    clearInterval(this.pump);
    this.pump = setInterval(() => this.transport.pump(), PUMP_INTERVAL);
    this.keepAwake();
  }

  pause(): void {
    if (!this.playing()) return;
    this.transport.stop();
    clearInterval(this.pump);
    this.player.silence();
    this._playing.set(false);
    this._position.set(null);
    this.harmony.setHeld(false);
    this.wakeLock?.release().catch(() => undefined);
    this.wakeLock = undefined;
  }

  toggle(): void {
    if (this.playing()) {
      this.pause();
    } else {
      void this.play();
    }
  }

  /** Salta a un paso. En pausa lo muestra y lo toca una vez. */
  goTo(index: number): void {
    this.store.activate(index);
    if (this.playing()) {
      this.player.silence();
      this.transport.jump(index);
    } else {
      this.harmony.strum(this.voicings()[index]?.midi ?? []);
    }
  }

  private schedule({ step, beat }: Beat, time: number): void {
    if (!this.harmony.sound()) return;
    if (step === null) {
      this.player.clickAt(time, beat === 0);
      return;
    }
    if (this.store.metronome()) this.player.clickAt(time, beat === 0);
    if (beat % RESTRUM === 0) {
      const { midi } = this.voicings()[step];
      this.player.strumAt(midi, time, { velocity: beat === 0 ? 1 : 0.6 });
    }
  }

  private reach(position: Beat): void {
    this._position.set(position);
    if (position.step !== null && position.beat === 0) this.store.activate(position.step);
  }

  /** La pantalla no se apaga mientras se practica, si el navegador lo permite. */
  private keepAwake(): void {
    const lock = this.document.defaultView?.navigator.wakeLock;
    lock
      ?.request('screen')
      .then((sentinel) => {
        if (this.playing()) {
          this.wakeLock = sentinel;
        } else {
          sentinel.release().catch(() => undefined);
        }
      })
      .catch(() => undefined);
  }
}
