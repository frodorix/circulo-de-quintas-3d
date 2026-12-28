import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CircleGraph, NodeId, SceneState } from '../core/graph/graph.model';
import { GraphScene } from './graph-scene';

@Component({
  selector: 'app-graph-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #stage class="stage" aria-hidden="true"></div>
    @if (failed()) {
      <p class="fallback" role="status">
        Este navegador no pudo iniciar WebGL. Usa los grados del panel para explorar la tonalidad.
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
      position: relative;
      width: 100%;
      height: 100%;
      overflow: hidden;
    }
    .stage {
      position: absolute;
      inset: 0;
    }
    .fallback {
      position: absolute;
      inset: 0;
      display: grid;
      place-content: center;
      max-width: 36ch;
      margin: auto;
      padding: 1.5rem;
      text-align: center;
    }
  `,
})
export class GraphCanvas {
  readonly graph = input.required<CircleGraph>();
  readonly state = input.required<SceneState>();
  readonly selectNode = output<NodeId>();

  protected readonly failed = signal(false);
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage');
  private readonly scene = signal<GraphScene | null>(null);

  constructor() {
    let destroyed = false;
    inject(DestroyRef).onDestroy(() => {
      destroyed = true;
      this.scene()?.dispose();
    });

    afterNextRender(() => {
      if (destroyed) return;
      try {
        this.scene.set(
          new GraphScene(this.stage().nativeElement, this.graph(), (id) =>
            this.selectNode.emit(id),
          ),
        );
      } catch (error) {
        console.error('No se pudo iniciar la escena 3D', error);
        this.failed.set(true);
      }
    });

    effect(() => this.scene()?.update(this.state()));
  }

  /** Devuelve la cámara a la vista inicial. */
  resetView(): void {
    this.scene()?.resetView();
  }
}
