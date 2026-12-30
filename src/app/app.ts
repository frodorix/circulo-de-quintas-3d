import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { HarmonyStore } from './core/harmony.store';
import { ProgressionStore } from './core/progression/progression.store';
import { KeyPanel } from './panel/key-panel';
import { GraphCanvas } from './scene/graph-canvas';

@Component({
  selector: 'app-root',
  host: { '(window:hashchange)': 'openLink()' },
  imports: [GraphCanvas, KeyPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly store = inject(HarmonyStore);
  protected readonly progression = inject(ProgressionStore);

  constructor() {
    this.openLink();
  }

  /** Una progresión compartida llega en la dirección, al entrar o con la app ya abierta. */
  protected openLink(): void {
    this.progression.openLink(window.location.hash);
  }
}
