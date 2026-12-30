import { Injectable, computed, inject, signal } from '@angular/core';
import { ChordPlayer } from './audio/chord-player';
import { buildCircleGraph } from './graph/circle-of-fifths.graph';
import {
  ChordColor,
  ChordName,
  ChordRole,
  CirclePosition,
  KeyMode,
  LeapEdge,
  MusicalKey,
  NodeId,
  NoteNaming,
  ScaleDegree,
  SceneState,
} from './graph/graph.model';
import {
  chordLabel,
  chordRoot,
  degreeEdges,
  diatonicDegrees,
  keyName,
  keyTonicId,
  parseNodeId,
} from './theory/harmony';
import { ChordShape } from './theory/chord-scale';
import { chordRoles, leapEdges } from './theory/leaps';
import {
  ColorChoices,
  addedIntervals,
  alteredScale,
  colorChoices,
  colorIntervals,
  colorSuffix,
  isDominantColor,
  isSuspended,
} from './theory/chord-color';
import { FifthsPitch, mod, pitchClass, pitchName } from './theory/pitch';

const STORAGE_KEY = 'circulo-de-quintas';

interface Preferences {
  readonly key: MusicalKey;
  readonly naming: NoteNaming;
  readonly sound: boolean;
  readonly sevenths: boolean;
}

const DEFAULTS: Preferences = {
  key: { position: 0, mode: 'major' },
  naming: 'letters',
  sound: true,
  sevenths: false,
};

@Injectable({ providedIn: 'root' })
export class HarmonyStore {
  private readonly player = inject(ChordPlayer);
  private readonly saved = readPreferences();

  private readonly _key = signal<MusicalKey>(this.saved.key);
  private readonly _naming = signal<NoteNaming>(this.saved.naming);
  private readonly _sound = signal(this.saved.sound);
  private readonly _selectedId = signal<NodeId>(keyTonicId(this.saved.key));

  private readonly _sevenths = signal(this.saved.sevenths);
  /** Colores elegidos a mano en la tonalidad actual. */
  private readonly chosenColors = signal<ReadonlyMap<NodeId, ChordColor>>(new Map());

  /** Con el bucle en marcha, elegir acordes no los hace sonar. */
  private readonly held = signal(false);

  readonly key = this._key.asReadonly();
  readonly naming = this._naming.asReadonly();
  readonly sound = this._sound.asReadonly();
  readonly selectedId = this._selectedId.asReadonly();
  /** Todo el círculo con séptimas, salvo lo que se cambie a mano. */
  readonly sevenths = this._sevenths.asReadonly();

  readonly graph = signal(buildCircleGraph()).asReadonly();
  readonly keyName = computed(() => keyName(this.key(), this.naming()));
  readonly degrees = computed<readonly ScaleDegree[]>(() => diatonicDegrees(this.key()));

  /** Nombres sin color: C, Am, B°. */
  readonly triadLabels = computed<ReadonlyMap<NodeId, string>>(
    () =>
      new Map(
        this.graph().nodes.map((node) => [node.id, chordLabel(node, this.key(), this.naming())]),
      ),
  );

  private readonly choices = computed<ReadonlyMap<NodeId, ColorChoices>>(
    () =>
      new Map(
        this.graph().nodes.map((node) => [node.id, colorChoices(node, this.key(), this.roles())]),
      ),
  );

  readonly colors = computed<ReadonlyMap<NodeId, ChordColor>>(
    () =>
      new Map(
        [...this.choices()].map(([id, { seventh }]) => [
          id,
          this.chosenColors().get(id) ?? (this.sevenths() ? seventh : 'triad'),
        ]),
      ),
  );

  /** Raíz y sufijo por separado, para poder escribirlos en dos líneas. */
  readonly names = computed<ReadonlyMap<NodeId, ChordName>>(
    () =>
      new Map(
        this.graph().nodes.map((node) => [
          node.id,
          {
            root: pitchName(chordRoot(node, this.key()), this.naming()),
            suffix: colorSuffix(node.quality, this.colors().get(node.id) ?? 'triad'),
          },
        ]),
      ),
  );

  /** Nombres con su color: Cmaj7, G13, Dsus4. */
  readonly labels = computed<ReadonlyMap<NodeId, string>>(
    () => new Map([...this.names()].map(([id, { root, suffix }]) => [id, root + suffix])),
  );

  readonly selectedColor = computed(() => this.colors().get(this.selectedId()) ?? 'triad');
  readonly colorOptions = computed(() => {
    const options = this.choices().get(this.selectedId())?.options ?? [];
    const current = this.selectedColor();
    // Una progresión puede traer un color que aquí no se ofrece, como el I7 del blues.
    return options.includes(current) ? options : [...options, current];
  });
  readonly selectedIntervals = computed(() =>
    colorIntervals(parseNodeId(this.selectedId()).quality, this.selectedColor()),
  );
  /** Notas y escala del acorde elegido, con su color. */
  readonly selectedShape = computed<ChordShape>(() => ({
    intervals: this.selectedIntervals(),
    scale: alteredScale(this.selectedColor()),
  }));
  readonly selectedRoot = computed(() => chordRoot(parseNodeId(this.selectedId()), this.key()));
  readonly resolvesInPlace = computed(() => isSuspended(this.selectedColor()));

  private readonly satellites = computed<ReadonlyMap<NodeId, readonly string[]>>(() => {
    const satellites = new Map<NodeId, readonly string[]>();
    for (const node of this.graph().nodes) {
      const added = addedIntervals(node.quality, this.colors().get(node.id) ?? 'triad');
      if (added.length === 0) continue;
      const root = chordRoot(node, this.key());
      satellites.set(
        node.id,
        added.map((interval) => pitchName(root + interval, this.naming())),
      );
    }
    return satellites;
  });

  /** Una dominante cae una quinta; un disminuido con séptima sube medio tono. */
  readonly strongTarget = computed<NodeId | null>(() => {
    const color = this.selectedColor();
    const step = isDominantColor(color) ? 5 : color === 'm7♭5' || color === '°7' ? 1 : null;
    if (step === null) return null;
    const rootClass = (id: NodeId) => pitchClass(chordRoot(parseNodeId(id), this.key()));
    const goal = (rootClass(this.selectedId()) + step) % 12;
    const targets = [...this.edges(), ...this.leaps()]
      .filter(({ source }) => source === this.selectedId())
      .map(({ target }) => target);
    return targets.find((id) => rootClass(id) === goal) ?? null;
  });

  /** Indefinido cuando el acorde elegido no pertenece a la tonalidad. */
  readonly selectedDegree = computed(() =>
    this.degrees().find(({ nodeId }) => nodeId === this.selectedId()),
  );

  readonly selectedNotes = computed(() =>
    this.selectedPitches().map((pitch) => pitchName(pitch, this.naming())),
  );

  private readonly edges = computed(() => degreeEdges(this.key()));

  /** Grados a los que suele ir el acorde elegido; vacío si no es diatónico. */
  readonly nextDegrees = computed<readonly ScaleDegree[]>(() => {
    const targets = new Set(
      this.edges()
        .filter(({ source }) => source === this.selectedId())
        .map(({ target }) => target),
    );
    return this.degrees().filter(({ nodeId }) => targets.has(nodeId));
  });

  private readonly leaps = computed(() => leapEdges(this.key()));
  readonly roles = computed<ReadonlyMap<NodeId, readonly ChordRole[]>>(() =>
    chordRoles(this.key()),
  );

  /** Saltos que salen del acorde elegido hacia o desde fuera de la tonalidad. */
  readonly nextLeaps = computed<readonly LeapEdge[]>(() =>
    this.leaps().filter(({ source }) => source === this.selectedId()),
  );

  /** Vacío si el acorde elegido pertenece a la tonalidad. */
  readonly selectedRoles = computed(() => this.roles().get(this.selectedId()) ?? []);

  readonly sceneState = computed<SceneState>(() => ({
    key: this.key(),
    degrees: this.degrees(),
    degreeEdges: this.edges(),
    leapEdges: this.leaps(),
    roles: this.roles(),
    selectedId: this.selectedId(),
    names: this.names(),
    satellites: this.satellites(),
    strongTarget: this.strongTarget(),
    resolvesInPlace: this.resolvesInPlace(),
  }));

  /** Las doce tonalidades del modo actual, en el orden del círculo. */
  readonly keyOptions = computed(() => {
    const { mode } = this.key();
    return Array.from({ length: 12 }, (_, position) => ({
      position,
      label: keyName({ position, mode }, this.naming()),
    }));
  });

  select(id: NodeId): void {
    this._selectedId.set(id);
    if (this.sound() && !this.held()) {
      this.player.play(this.selectedPitches().map(pitchClass));
    }
  }

  /** Muestra un acorde con cualquier color, sin tocarlo. */
  show(id: NodeId, color: ChordColor): void {
    if (this.colors().get(id) !== color) {
      this.chosenColors.update((colors) => new Map(colors).set(id, color));
    }
    this._selectedId.set(id);
  }

  setHeld(held: boolean): void {
    this.held.set(held);
  }

  /** Cambia el color del acorde elegido y lo toca. */
  setColor(color: ChordColor): void {
    const id = this.selectedId();
    if (!this.colorOptions().includes(color)) return;
    this.chosenColors.update((colors) => new Map(colors).set(id, color));
    this.select(id);
  }

  /** Rasguea una forma concreta de guitarra, si el sonido está activo. */
  strum(midi: readonly number[]): void {
    if (this.sound() && !this.held()) this.player.strum(midi);
  }

  toggleSevenths(): void {
    this._sevenths.update((sevenths) => !sevenths);
    this.chosenColors.set(new Map());
    this.persist();
    this.select(this.selectedId());
  }

  /** Un acorde disminuido no puede ser tónica: se ignora. */
  setTonic(id: NodeId): void {
    const { quality, position } = parseNodeId(id);
    if (quality !== 'diminished') {
      this.changeKey({ position, mode: quality });
    }
  }

  /** Pasa a otra tonalidad, por ejemplo al modular. */
  modulate(key: MusicalKey): void {
    this.changeKey(key);
  }

  setKeyPosition(position: CirclePosition): void {
    this.changeKey({ position: mod(position, 12), mode: this.key().mode });
  }

  /** Conserva la posición, así que pasa a la tonalidad relativa. */
  setMode(mode: KeyMode): void {
    this.changeKey({ position: this.key().position, mode });
  }

  setNaming(naming: NoteNaming): void {
    this._naming.set(naming);
    this.persist();
  }

  toggleSound(): void {
    this._sound.update((sound) => !sound);
    this.persist();
  }

  private selectedPitches(): FifthsPitch[] {
    const root = chordRoot(parseNodeId(this.selectedId()), this.key());
    return this.selectedIntervals().map((interval) => root + interval);
  }

  /** Pone una tonalidad sin tocar nada. */
  showKey(key: MusicalKey): void {
    this._key.set(key);
    this.chosenColors.set(new Map());
    this._selectedId.set(keyTonicId(key));
    this.persist();
  }

  private changeKey(key: MusicalKey): void {
    this.showKey(key);
    this.select(keyTonicId(key));
  }

  private persist(): void {
    const preferences: Preferences = {
      key: this.key(),
      naming: this.naming(),
      sound: this.sound(),
      sevenths: this.sevenths(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Sin almacenamiento (modo privado, cuota llena) la app sigue funcionando.
    }
  }
}

/** Valida cada campo por separado: lo que no sirva vuelve a su valor inicial. */
function readPreferences(): Preferences {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    const { position, mode } = raw?.key ?? {};
    const validKey =
      Number.isInteger(position) &&
      position >= 0 &&
      position < 12 &&
      (mode === 'major' || mode === 'minor');
    return {
      key: validKey ? { position, mode } : DEFAULTS.key,
      naming: raw?.naming === 'letters' || raw?.naming === 'solfege' ? raw.naming : DEFAULTS.naming,
      sevenths: raw?.sevenths === true,
      sound: typeof raw?.sound === 'boolean' ? raw.sound : DEFAULTS.sound,
    };
  } catch {
    return DEFAULTS;
  }
}
