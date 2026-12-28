import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { HarmonicFunction, NoteNaming } from '../core/graph/graph.model';
import { HarmonyStore } from '../core/harmony.store';

const FUNCTION_NAMES: Record<HarmonicFunction, string> = {
  tonic: 'tónica',
  subdominant: 'subdominante',
  dominant: 'dominante',
};

const FUNCTION_HINTS: Record<HarmonicFunction, string> = {
  tonic: 'reposo',
  subdominant: 'se aleja',
  dominant: 'pide volver',
};

/** Controles y lectura de la tonalidad. Es también la vía accesible al grafo. */
@Component({
  selector: 'app-key-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './key-panel.html',
  styleUrl: './key-panel.scss',
})
export class KeyPanel {
  protected readonly store = inject(HarmonyStore);
  protected readonly functionNames = FUNCTION_NAMES;
  protected readonly functionHints = FUNCTION_HINTS;
  protected readonly functions: readonly HarmonicFunction[] = ['tonic', 'subdominant', 'dominant'];
  protected readonly namings: readonly { value: NoteNaming; label: string }[] = [
    { value: 'letters', label: 'C D E' },
    { value: 'solfege', label: 'Do Re Mi' },
  ];

  protected readonly selectedLabel = computed(() =>
    this.store.labels().get(this.store.selectedId()),
  );

  /** Un acorde disminuido no puede ser tónica, y la tónica actual ya lo es. */
  protected readonly canBecomeTonic = computed(
    () =>
      !this.store.selectedId().startsWith('diminished') &&
      this.store.selectedDegree()?.degree !== 1,
  );

  protected changeKey(event: Event): void {
    this.store.setKeyPosition(Number((event.target as HTMLSelectElement).value));
  }
}
