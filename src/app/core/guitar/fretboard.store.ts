import { Injectable, computed, signal } from '@angular/core';
import { NoteSet } from '../theory/chord-scale';
import { Voicing, voicingKey } from './voicings';
import { LAST_FRET, LAST_ZONE_START, ZONE_SIZE } from './fretboard';

const STORAGE_KEY = 'circulo-de-quintas:guitarra';
/** Notas sueltas para improvisar, o formas concretas del acorde. */
export type NeckView = NoteSet | 'voicing';

const VIEWS: readonly NeckView[] = ['voicing', 'arpeggio', 'pentatonic', 'scale'];

interface Settings {
  readonly view: NeckView;
  readonly zoneStart: number;
  readonly wholeNeck: boolean;
  readonly leftHanded: boolean;
}

const DEFAULTS: Settings = {
  view: 'scale',
  zoneStart: 7,
  wholeNeck: false,
  leftHanded: false,
};

/** Cómo se mira el mástil. No depende del acorde: la posición se conserva al cambiarlo. */
@Injectable({ providedIn: 'root' })
export class FretboardStore {
  private readonly settings = signal<Settings>(readSettings());

  private readonly _picked = signal({ key: '', position: 0 });
  /** Última forma elegida: al cambiar de acorde se busca la más cercana. */
  readonly picked = this._picked.asReadonly();

  readonly view = computed(() => this.settings().view);
  readonly wholeNeck = computed(() => this.settings().wholeNeck);
  readonly leftHanded = computed(() => this.settings().leftHanded);
  readonly firstFret = computed(() => (this.wholeNeck() ? 0 : this.settings().zoneStart));
  readonly lastFret = computed(() =>
    this.wholeNeck() ? LAST_FRET : this.settings().zoneStart + ZONE_SIZE - 1,
  );

  setView(view: NeckView): void {
    this.change({ view });
  }

  pickVoicing(voicing: Voicing): void {
    this._picked.set({ key: voicingKey(voicing), position: voicing.position });
  }

  moveZone(frets: number): void {
    const zoneStart = this.settings().zoneStart + frets;
    this.change({ zoneStart: Math.min(LAST_ZONE_START, Math.max(0, zoneStart)) });
  }

  toggleWholeNeck(): void {
    this.change({ wholeNeck: !this.wholeNeck() });
  }

  toggleLeftHanded(): void {
    this.change({ leftHanded: !this.leftHanded() });
  }

  private change(change: Partial<Settings>): void {
    this.settings.update((settings) => ({ ...settings, ...change }));
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings()));
    } catch {
      // Sin almacenamiento, los ajustes duran lo que la visita.
    }
  }
}

function readSettings(): Settings {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    const { zoneStart } = raw ?? {};
    const validZone = Number.isInteger(zoneStart) && zoneStart >= 0 && zoneStart <= LAST_ZONE_START;
    return {
      view: VIEWS.includes(raw?.view) ? raw.view : DEFAULTS.view,
      zoneStart: validZone ? zoneStart : DEFAULTS.zoneStart,
      wholeNeck: raw?.wholeNeck === true,
      leftHanded: raw?.leftHanded === true,
    };
  } catch {
    return DEFAULTS;
  }
}
