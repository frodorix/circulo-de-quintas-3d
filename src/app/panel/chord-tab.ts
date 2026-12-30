import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ChordColor } from '../core/graph/graph.model';
import { HarmonyStore } from '../core/harmony.store';
import { isAltered } from '../core/theory/chord-color';
import { keyName } from '../core/theory/harmony';
import { ChordHead } from './chord-head';
import { FretboardView } from './fretboard-view';

/** El acorde elegido: su color, cómo ponerlo en la guitarra y a dónde puede ir. */
@Component({
  selector: 'app-chord-tab',
  imports: [ChordHead, FretboardView],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chord-tab.html',
  styleUrl: './chord-tab.scss',
})
export class ChordTab {
  protected readonly store = inject(HarmonyStore);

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

  /** Tonalidades a las que lleva un acorde de fuera. */
  protected readonly newKeys = computed(() =>
    this.store
      .selectedRoles()
      .flatMap((role) =>
        'newKey' in role
          ? [{ key: role.newKey, name: keyName(role.newKey, this.store.naming()) }]
          : [],
      ),
  );
}
