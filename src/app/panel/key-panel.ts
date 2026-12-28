import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import {
  ChordColor,
  ChordRole,
  HarmonicFunction,
  NodeId,
  NoteNaming,
} from '../core/graph/graph.model';
import { HarmonyStore } from '../core/harmony.store';
import { FretboardView } from './fretboard-view';
import { isAltered } from '../core/theory/chord-color';
import { keyName } from '../core/theory/harmony';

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
  imports: [FretboardView],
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

  protected readonly selectedTriad = computed(
    () => this.store.triadLabels().get(this.store.selectedId()) ?? '',
  );

  protected readonly colorGroups = computed(() => {
    const options = this.store.colorOptions();
    return [
      {
        label: 'Color del acorde',
        altered: false,
        colors: options.filter((color) => !isAltered(color)),
      },
      { label: 'Colores alterados', altered: true, colors: options.filter(isAltered) },
    ].filter(({ colors }) => colors.length > 0);
  });

  protected colorName(color: ChordColor): string {
    return color === 'triad' ? 'Tríada' : color;
  }

  /** Un acorde disminuido no puede ser tónica, y la tónica actual ya lo es. */
  protected readonly canBecomeTonic = computed(
    () =>
      !this.store.selectedId().startsWith('diminished') &&
      this.store.selectedDegree()?.degree !== 1,
  );

  protected readonly leaps = computed(() =>
    this.store.nextLeaps().map(({ target }) => {
      const degree = this.store.degrees().find(({ nodeId }) => nodeId === target);
      return {
        target,
        label: this.store.labels().get(target),
        numeral: degree?.numeral ?? this.store.roles().get(target)?.[0]?.numeral,
        paint: degree?.harmonicFunction ?? 'outside',
      };
    }),
  );

  protected readonly roles = computed(() =>
    this.store.selectedRoles().map((role) => ({
      text: this.describe(role),
      numeral: role.numeral,
      newKey: 'newKey' in role ? role.newKey : null,
      newKeyName: 'newKey' in role ? keyName(role.newKey, this.store.naming()) : null,
    })),
  );

  private describe(role: ChordRole): string {
    const naming = this.store.naming();
    switch (role.kind) {
      case 'secondary': {
        const part = role.numeral.startsWith('V') ? 'dominante' : 'sensible';
        return `${part} de ${this.label(role.target)}`;
      }
      case 'borrowed':
        return role.from ? `prestado de ${keyName(role.from, naming)}` : 'acorde napolitano';
      case 'modulation':
        return `en ${keyName(role.newKey, naming)}`;
      case 'circle':
        return `Lejano a ${this.store.keyName()}: vuelve por el círculo`;
    }
  }

  private label(id: NodeId): string {
    return this.store.triadLabels().get(id) ?? '';
  }

  protected changeKey(event: Event): void {
    this.store.setKeyPosition(Number((event.target as HTMLSelectElement).value));
  }
}
