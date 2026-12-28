import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { HarmonyStore } from './core/harmony.store';
import { KeyPanel } from './panel/key-panel';
import { GraphCanvas } from './scene/graph-canvas';

@Component({
  selector: 'app-root',
  imports: [GraphCanvas, KeyPanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  protected readonly store = inject(HarmonyStore);
}
