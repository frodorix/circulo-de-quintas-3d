import { Injectable, signal } from '@angular/core';

const STORAGE_KEY = 'circulo-de-quintas:pestaña';

export type PanelTab = 'chord' | 'improvise' | 'progression';
const TABS: readonly PanelTab[] = ['chord', 'improvise', 'progression'];

/** Qué sección del panel está abierta. Se recuerda entre visitas. */
@Injectable({ providedIn: 'root' })
export class UiStore {
  private readonly _tab = signal<PanelTab>(readTab());
  readonly tab = this._tab.asReadonly();

  openTab(tab: PanelTab): void {
    this._tab.set(tab);
    try {
      localStorage.setItem(STORAGE_KEY, tab);
    } catch {
      // Sin almacenamiento se vuelve a la primera pestaña en la próxima visita.
    }
  }
}

function readTab(): PanelTab {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return TABS.find((tab) => tab === saved) ?? 'chord';
  } catch {
    return 'chord';
  }
}
