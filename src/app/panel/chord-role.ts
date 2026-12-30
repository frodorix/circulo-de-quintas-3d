import { ChordRole } from '../core/graph/graph.model';
import { HarmonyStore } from '../core/harmony.store';
import { keyName } from '../core/theory/harmony';

/** Explica en palabras qué hace un acorde ajeno a la tonalidad. */
export function describeRole(role: ChordRole, store: HarmonyStore): string {
  const naming = store.naming();
  switch (role.kind) {
    case 'secondary': {
      const part = role.numeral.startsWith('V') ? 'dominante' : 'sensible';
      return `${part} de ${store.triadLabels().get(role.target)}`;
    }
    case 'borrowed':
      return role.from ? `prestado de ${keyName(role.from, naming)}` : 'acorde napolitano';
    case 'modulation':
      return `en ${keyName(role.newKey, naming)}`;
    case 'circle':
      return `Lejano a ${store.keyName()}: vuelve por el círculo`;
  }
}
