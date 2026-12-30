import { ChangeDetectionStrategy, Component } from '@angular/core';
import { HarmonicFunction } from '../core/graph/graph.model';

/** Leyenda del grafo, plegada para no alargar el panel. */
@Component({
  selector: 'app-legend',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './legend.html',
  styleUrl: './legend.scss',
})
export class Legend {
  protected readonly functions: readonly HarmonicFunction[] = ['tonic', 'subdominant', 'dominant'];
  protected readonly names: Record<HarmonicFunction, string> = {
    tonic: 'tónica',
    subdominant: 'subdominante',
    dominant: 'dominante',
  };
  protected readonly hints: Record<HarmonicFunction, string> = {
    tonic: 'reposo',
    subdominant: 'se aleja',
    dominant: 'pide volver',
  };
}
