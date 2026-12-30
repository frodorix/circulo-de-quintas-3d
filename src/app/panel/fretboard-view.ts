import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Voicing, findVoicings, nearestVoicing, voicingKey } from '../core/guitar/voicings';
import { ChordDiagram } from './chord-diagram';
import { LAST_ZONE_START, STANDARD_TUNING, ZONE_SIZE, locateNotes } from '../core/guitar/fretboard';
import { FretboardStore } from '../core/guitar/fretboard.store';
import { KeyMode } from '../core/graph/graph.model';
import { HarmonyStore } from '../core/harmony.store';
import { ProgressionPlayer } from '../core/progression/progression-player';
import { ProgressionStore } from '../core/progression/progression.store';
import { colorIntervals } from '../core/theory/chord-color';
import { compareChords } from '../core/theory/voice-leading';
import { NamedScale, NoteSet, chordScale } from '../core/theory/chord-scale';
import { chordRoot, parseNodeId } from '../core/theory/harmony';
import { FifthsPitch, pitchClass, pitchName } from '../core/theory/pitch';

const FRET_WIDTH = 64;
const STRING_GAP = 38;
const TOP = 22;
/** Hueco para el nombre de las cuerdas. */
const MARGIN = 28;
const INLAYS = [3, 5, 7, 9, 12, 15];

/** Nombre de cada escala y de la menor que comparte sus notas. */
const SCALE_NAMES: Record<NamedScale, { name: string; parent: string }> = {
  phrygianDominant: { name: 'frigia dominante', parent: 'armónica' },
  altered: { name: 'alterada', parent: 'melódica' },
  lydianDominant: { name: 'lidia dominante', parent: 'melódica' },
};

/** Qué tocar en la guitarra sobre el acorde elegido. */
@Component({
  selector: 'app-fretboard-view',
  imports: [ChordDiagram, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './fretboard-view.html',
  styleUrl: './fretboard-view.scss',
})
export class FretboardView {
  private readonly harmony = inject(HarmonyStore);
  protected readonly store = inject(FretboardStore);
  protected readonly progression = inject(ProgressionStore);
  private readonly player = inject(ProgressionPlayer);

  /** `voicing`: formas del acorde. `notes`: qué tocar encima. */
  readonly mode = input.required<'voicing' | 'notes'>();

  protected readonly noteSets: readonly { value: NoteSet; label: string }[] = [
    { value: 'arpeggio', label: 'Arpegio' },
    { value: 'pentatonic', label: 'Pentatónica' },
    { value: 'scale', label: 'Escala' },
  ];
  protected readonly showsScale = computed(
    () => this.mode() === 'notes' && this.store.noteSet() !== 'arpeggio',
  );
  protected readonly lastZoneStart = LAST_ZONE_START;

  protected readonly paint = computed(
    () => this.harmony.selectedDegree()?.harmonicFunction ?? 'outside',
  );

  private readonly result = computed(() => {
    return chordScale(
      parseNodeId(this.harmony.selectedId()),
      this.harmony.key(),
      this.mode() === 'voicing' ? 'arpeggio' : this.store.noteSet(),
      this.harmony.selectedShape(),
    );
  });

  private readonly voicings = computed(() =>
    findVoicings(this.harmony.selectedRoot(), this.harmony.selectedIntervals()),
  );

  /** La forma elegida o, tras cambiar de acorde, la que queda más cerca de la mano. */
  private readonly voicing = computed(() => nearestVoicing(this.voicings(), this.store.picked()));

  protected readonly shapeGroups = computed(() => {
    const { root, inversions } = this.voicings();
    const current = this.voicing();
    const describe = (voicing: Voicing) => ({
      voicing,
      key: voicingKey(voicing),
      caption:
        voicing.bass !== 0
          ? this.chordName(voicing)
          : voicing.position === 0
            ? 'Abierto'
            : `Traste ${voicing.position}`,
      active: voicing === current,
    });
    return [
      { title: 'Formas', shapes: root.map(describe) },
      { title: 'Con otra nota en el bajo', shapes: inversions.map(describe) },
    ].filter(({ shapes }) => shapes.length > 0);
  });

  protected pick(voicing: Voicing): void {
    this.store.pickVoicing(voicing);
    this.harmony.strum(voicing.midi);
  }

  private chordName({ bass }: Voicing): string {
    const label = this.harmony.labels().get(this.harmony.selectedId()) ?? '';
    return bass === 0 ? label : `${label}/${this.name(this.harmony.selectedRoot() + bass)}`;
  }

  protected readonly hasColor = computed(() =>
    this.result().notes.some((note) => note.role === 'color'),
  );

  /** Resumen en palabras: sirve de leyenda y a quien no ve el dibujo. */
  protected readonly summary = computed(() => {
    const { tonic, mode, notes, named } = this.result();
    if (this.mode() === 'voicing') return this.voicingSummary(this.voicing());
    const list = (pitches: FifthsPitch[]) => pitches.map((pitch) => this.name(pitch)).join(' ');
    return {
      title: named ? `Escala ${SCALE_NAMES[named.scale].name}` : this.title(tonic, mode),
      hint: named
        ? `Son las notas de ${this.name(named.parent)} menor ${SCALE_NAMES[named.scale].parent}`
        : '',
      notes: list(notes.map((note) => note.pitch)),
      omitted: '',
      caution: list(notes.filter((note) => note.caution).map((note) => note.pitch)),
      changes: named
        ? ''
        : notes
            .filter((note) => note.replaces !== null)
            .map((note) => `${this.name(note.replaces!)} pasa a ${this.name(note.pitch)}`)
            .join(', '),
      outside: named
        ? list(notes.filter((note) => note.replaces !== null).map((note) => note.pitch))
        : '',
    };
  });

  private voicingSummary(voicing: Voicing) {
    const byClass = new Map(
      this.result().notes.map((note) => [pitchClass(note.pitch), note.pitch] as const),
    );
    const root = this.harmony.selectedRoot();
    return {
      title: this.chordName(voicing),
      notes: `${voicingKey(voicing).replaceAll('-', ' ')} (de la sexta a la primera cuerda)`,
      hint: `Suena ${voicing.midi.map((midi) => this.name(byClass.get(midi % 12)!)).join(' ')}`,
      omitted: voicing.omitted.map((step) => this.name(root + step)).join(' '),
      caution: '',
      changes: '',
      outside: '',
    };
  }

  /** Trastes a la vista: con una forma elegida, los que ella ocupa. */
  protected readonly span = computed(() => {
    if (this.mode() !== 'voicing' || this.store.wholeNeck()) {
      return { first: this.store.firstFret(), last: this.store.lastFret() };
    }
    const first = this.voicing().position;
    return { first, last: first + ZONE_SIZE - 1 };
  });

  protected readonly board = computed(() => {
    const { first, last } = this.span();
    const voicing = this.mode() === 'voicing' ? this.voicing() : null;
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
        name: voicing?.frets[index] === null ? '×' : this.name(pitch),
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
      barres: (voicing?.barres ?? []).map(({ fret, from, to }) => ({
        x: center(fret) - 7,
        y: TOP + from * STRING_GAP,
        height: (to - from) * STRING_GAP,
      })),
      notes: locateNotes(this.result().notes, first, last)
        .filter((note) => !voicing || voicing.frets[note.string] === note.fret)
        .map((note) => ({
          ...note,
          x: center(note.fret),
          y: TOP + note.string * STRING_GAP,
          name: this.name(note.pitch),
          changed: note.replaces !== null,
        })),
    };
  });

  /** Cambio hacia el siguiente acorde de la progresión, si se está siguiendo una. */
  protected readonly lead = computed(() => {
    const active = this.progression.active();
    const next = this.progression.next();
    if (this.mode() !== 'notes' || active === null || !next) return null;
    const current = this.progression.views()[active];
    if (current.nodeId !== this.harmony.selectedId()) return null;
    const node = parseNodeId(next.nodeId);
    const root = chordRoot(node, this.harmony.key());
    const target = colorIntervals(node.quality, next.color).map((step) => root + step);
    const source = this.harmony.selectedIntervals().map((s) => this.harmony.selectedRoot() + s);
    return { next, change: compareChords(source, target) };
  });

  protected readonly leadText = computed(() => {
    const lead = this.lead();
    if (!lead) return '';
    const { stay, moves } = lead.change;
    const parts = moves.map(({ from, to, semitones }) =>
      from === null
        ? `entra ${this.name(to)}`
        : `${this.name(from)} ${semitones < 0 ? 'baja' : 'sube'} a ${this.name(to)}`,
    );
    if (stay.length > 0) {
      const names = stay.map((pitch) => this.name(pitch)).join(' ');
      parts.unshift(`${stay.length === 1 ? 'se queda' : 'se quedan'} ${names}`);
    }
    return `Luego ${lead.next.label}: ${parts.join(', ')}`;
  });

  /** En marcha se adelantan en el último tiempo; en pausa quedan fijas para estudiarlas. */
  protected readonly leadMarks = computed(() => {
    const lead = this.lead();
    if (!lead || (this.player.playing() && !this.player.lastBeat())) return [];
    const { stay, moves } = lead.change;
    const { first, last } = this.span();
    const { notes, frets } = this.board();
    const covered = new Set(notes.map((note) => `${note.string}-${note.fret}`));
    const marks = (pitches: readonly FifthsPitch[], stays: boolean) =>
      locateNotes(
        pitches.map((pitch) => ({ pitch, role: 'chord', caution: false, replaces: null }) as const),
        first,
        last,
      ).map(({ string, fret, pitch }) => ({
        id: `${string}-${fret}`,
        x: frets[fret - first].x,
        y: TOP + string * STRING_GAP,
        name: this.name(pitch),
        covered: covered.has(`${string}-${fret}`),
        paint: stays ? '' : lead.next.paint,
        stays,
      }));
    return [
      ...marks(stay, true),
      ...marks(
        moves.map(({ to }) => to),
        false,
      ),
    ];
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
