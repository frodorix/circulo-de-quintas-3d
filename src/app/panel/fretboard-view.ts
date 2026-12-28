import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { LAST_ZONE_START, STANDARD_TUNING, locateNotes } from '../core/guitar/fretboard';
import { FretboardStore } from '../core/guitar/fretboard.store';
import { KeyMode } from '../core/graph/graph.model';
import { HarmonyStore } from '../core/harmony.store';
import { NoteSet, chordScale } from '../core/theory/chord-scale';
import { parseNodeId } from '../core/theory/harmony';
import { FifthsPitch, pitchName } from '../core/theory/pitch';

const FRET_WIDTH = 64;
const STRING_GAP = 38;
const TOP = 22;
/** Hueco para el nombre de las cuerdas. */
const MARGIN = 28;
const INLAYS = [3, 5, 7, 9, 12, 15];

/** Qué tocar en la guitarra sobre el acorde elegido. */
@Component({
  selector: 'app-fretboard-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './fretboard-view.html',
  styleUrl: './fretboard-view.scss',
})
export class FretboardView {
  private readonly harmony = inject(HarmonyStore);
  protected readonly store = inject(FretboardStore);

  protected readonly noteSets: readonly { value: NoteSet; label: string }[] = [
    { value: 'arpeggio', label: 'Arpegio' },
    { value: 'pentatonic', label: 'Pentatónica' },
    { value: 'scale', label: 'Escala' },
  ];
  protected readonly lastZoneStart = LAST_ZONE_START;

  protected readonly paint = computed(
    () => this.harmony.selectedDegree()?.harmonicFunction ?? 'outside',
  );

  private readonly result = computed(() =>
    chordScale(
      parseNodeId(this.harmony.selectedId()),
      this.harmony.key(),
      this.store.noteSet(),
      this.harmony.selectedIntervals(),
    ),
  );

  protected readonly hasColor = computed(() =>
    this.result().notes.some((note) => note.role === 'color'),
  );

  /** Resumen en palabras: sirve de leyenda y a quien no ve el dibujo. */
  protected readonly summary = computed(() => {
    const { tonic, mode, notes } = this.result();
    const list = (pitches: FifthsPitch[]) => pitches.map((pitch) => this.name(pitch)).join(' ');
    return {
      title: this.title(tonic, mode),
      notes: list(notes.map((note) => note.pitch)),
      caution: list(notes.filter((note) => note.caution).map((note) => note.pitch)),
      changes: notes
        .filter((note) => note.replaces !== null)
        .map((note) => `${this.name(note.replaces!)} pasa a ${this.name(note.pitch)}`)
        .join(', '),
    };
  });

  protected readonly board = computed(() => {
    const first = this.store.firstFret();
    const last = this.store.lastFret();
    const count = last - first + 1;
    const mirrored = this.store.leftHanded();
    const width = MARGIN + count * FRET_WIDTH;
    const neckLeft = mirrored ? 0 : MARGIN;
    const height = TOP + STRING_GAP * 5;
    /** Distancia desde el inicio del mástil, en trastes, a coordenada x. */
    const at = (frets: number) => neckLeft + (mirrored ? count - frets : frets) * FRET_WIDTH;
    const center = (fret: number) => at(fret - first + 0.5);

    return {
      width,
      height: height + 44,
      neckLeft,
      neckRight: neckLeft + count * FRET_WIDTH,
      bottom: height,
      strings: STANDARD_TUNING.map((pitch, index) => ({
        y: TOP + index * STRING_GAP,
        thickness: 1 + index * 0.4,
        name: this.name(pitch),
        nameX: mirrored ? width - 10 : 10,
      })),
      // Un traste termina en su barra; al aire, la barra es la cejuela.
      wires: Array.from({ length: count + 1 }, (_, index) => ({
        x: at(index),
        nut: first === 0 && index === 1,
      })).slice(first === 0 ? 1 : 0),
      frets: Array.from({ length: count }, (_, index) => first + index).map((fret) => ({
        fret,
        x: center(fret),
        inlay: INLAYS.includes(fret),
      })),
      notes: locateNotes(this.result().notes, first, last).map((note) => ({
        ...note,
        x: center(note.fret),
        y: TOP + note.string * STRING_GAP,
        name: this.name(note.pitch),
        changed: note.replaces !== null,
      })),
    };
  });

  private title(tonic: FifthsPitch, mode: KeyMode): string {
    const id = this.harmony.selectedId();
    switch (this.store.noteSet()) {
      case 'arpeggio':
        return `Arpegio de ${this.harmony.labels().get(id)}`;
      case 'pentatonic':
        return `Pentatónica de ${this.harmony.triadLabels().get(id)}`;
      case 'scale':
        return `Escala de ${this.name(tonic)} ${mode === 'major' ? 'mayor' : 'menor'}`;
    }
  }

  private name(pitch: FifthsPitch): string {
    return pitchName(pitch, this.harmony.naming());
  }
}
