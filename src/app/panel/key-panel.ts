import { ChangeDetectionStrategy, Component, ElementRef, inject } from '@angular/core';
import { NoteNaming } from '../core/graph/graph.model';
import { FretboardStore } from '../core/guitar/fretboard.store';
import { HarmonyStore } from '../core/harmony.store';
import { ProgressionStore } from '../core/progression/progression.store';
import { PanelTab, UiStore } from '../core/ui.store';
import { ChordHead } from './chord-head';
import { ChordTab } from './chord-tab';
import { FretboardView } from './fretboard-view';
import { Legend } from './legend';
import { ProgressionTab } from './progression-tab';
import { TransportBar } from './transport-bar';

/** Controles y lectura de la tonalidad. Es también la vía accesible al grafo. */
@Component({
  selector: 'app-key-panel',
  imports: [ChordHead, ChordTab, FretboardView, Legend, ProgressionTab, TransportBar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './key-panel.html',
  styleUrl: './key-panel.scss',
})
export class KeyPanel {
  protected readonly store = inject(HarmonyStore);
  protected readonly neck = inject(FretboardStore);
  protected readonly progression = inject(ProgressionStore);
  protected readonly ui = inject(UiStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly tabs: readonly { value: PanelTab; label: string }[] = [
    { value: 'chord', label: 'Acorde' },
    { value: 'improvise', label: 'Improvisar' },
    { value: 'progression', label: 'Progresión' },
  ];
  protected readonly namings: readonly { value: NoteNaming; label: string }[] = [
    { value: 'letters', label: 'C D E' },
    { value: 'solfege', label: 'Do Re Mi' },
  ];

  protected changeKey(event: Event): void {
    this.store.setKeyPosition(Number((event.target as HTMLSelectElement).value));
  }

  /** Flechas, Inicio y Fin, como espera quien navega pestañas con teclado. */
  protected moveTab(event: KeyboardEvent): void {
    const current = this.tabs.findIndex(({ value }) => value === this.ui.tab());
    const last = this.tabs.length - 1;
    const targets: Record<string, number> = {
      ArrowRight: current === last ? 0 : current + 1,
      ArrowLeft: current === 0 ? last : current - 1,
      Home: 0,
      End: last,
    };
    const target = this.tabs[targets[event.key]];
    if (!target) return;
    event.preventDefault();
    this.ui.openTab(target.value);
    this.host.nativeElement.querySelector<HTMLElement>(`#tab-${target.value}`)?.focus();
  }
}
