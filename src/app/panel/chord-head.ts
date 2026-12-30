import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { HarmonicFunction } from '../core/graph/graph.model';
import { HarmonyStore } from '../core/harmony.store';
import { describeRole } from './chord-role';

const FUNCTION_NAMES: Record<HarmonicFunction, string> = {
  tonic: 'tónica',
  subdominant: 'subdominante',
  dominant: 'dominante',
};

/** Nombre, notas y papel del acorde elegido. */
@Component({
  selector: 'app-chord-head',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2>{{ store.labels().get(store.selectedId()) }}</h2>
    <p>
      {{ store.selectedNotes().join(' ') }}<br />
      @if (store.selectedDegree(); as degree) {
        Grado {{ degree.numeral }}, función de {{ functionNames[degree.harmonicFunction] }}
      } @else {
        @for (role of roles(); track $index) {
          <span>
            @if (role.numeral) {
              <b>{{ role.numeral }}</b>
            }
            {{ role.text }}
          </span>
        }
      }
    </p>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 1rem;
    }
    h2 {
      margin: 0;
      font-size: 2.75rem;
      font-weight: 600;
      line-height: 1;
    }
    p {
      margin: 0;
    }
    span {
      display: block;
    }
  `,
})
export class ChordHead {
  protected readonly store = inject(HarmonyStore);
  protected readonly functionNames = FUNCTION_NAMES;
  protected readonly roles = computed(() =>
    this.store.selectedRoles().map((role) => ({
      numeral: role.numeral,
      text: describeRole(role, this.store),
    })),
  );
}
