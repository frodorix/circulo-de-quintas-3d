import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ChordColor } from '../core/graph/graph.model';
import { HarmonyStore } from '../core/harmony.store';
import { BEATS, MAX_STEPS, MAX_TEMPO, MIN_TEMPO, TEMPLATES } from '../core/progression/progression';
import { ProgressionPlayer } from '../core/progression/progression-player';
import { ProgressionStore } from '../core/progression/progression.store';

/** Armar la progresión: plantillas, acordes, duración y enlace para compartir. */
@Component({
  selector: 'app-progression-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './progression-tab.html',
  styleUrl: './progression-tab.scss',
})
export class ProgressionTab {
  protected readonly store = inject(ProgressionStore);
  protected readonly player = inject(ProgressionPlayer);
  protected readonly harmony = inject(HarmonyStore);
  protected readonly beatOptions = BEATS;
  protected readonly maxSteps = MAX_STEPS;
  protected readonly minTempo = MIN_TEMPO;
  protected readonly maxTempo = MAX_TEMPO;
  protected readonly templates = computed(() => TEMPLATES[this.harmony.key().mode]);
  protected readonly message = signal('');
  /** Enlace a la vista cuando no se pudo copiar. */
  protected readonly manualLink = signal('');

  protected readonly selected = computed(() => {
    const index = this.store.active();
    const view = index === null ? undefined : this.store.views()[index];
    return index !== null && view ? { index, ...view } : null;
  });

  protected ticks(beats: number): readonly number[] {
    return Array.from({ length: beats }, (_, tick) => tick);
  }

  protected colorName(color: ChordColor): string {
    return color === 'triad' ? 'Tríada' : color;
  }

  protected changeColor(index: number, event: Event): void {
    this.store.setColor(index, (event.target as HTMLSelectElement).value as ChordColor);
  }

  protected changeTempo(event: Event): void {
    this.store.setTempo(Number((event.target as HTMLInputElement).value));
  }

  protected async share(): Promise<void> {
    const url = this.store.link();
    this.manualLink.set('');
    this.message.set('');
    // En celular, el menú del sistema; en escritorio, copiar es más directo.
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: 'Progresión de acordes', url });
        return;
      } catch (error) {
        if ((error as DOMException).name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      this.message.set('Enlace copiado.');
    } catch {
      this.message.set('No se pudo copiar. Selecciona el enlace:');
      this.manualLink.set(url);
    }
  }
}
