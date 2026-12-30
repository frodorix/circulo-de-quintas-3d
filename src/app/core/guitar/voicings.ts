import { FifthsPitch, mod, pitchClass } from '../theory/pitch';
import { STANDARD_TUNING } from './fretboard';

/** Notas MIDI al aire, de la primera cuerda (E4) a la sexta (E2). */
const OPEN_STRINGS = [64, 59, 55, 50, 45, 40] as const;
/** Una mano cómoda abarca cuatro trastes. */
const MAX_SPAN = 3;
const HIGHEST_START = 12;
/** Último traste que se combina con cuerdas al aire. */
const OPEN_LIMIT = 4;
const MAX_ROOT_SHAPES = 6;

const PERFECT_FIFTH = 1;
const NINTH = 2;
const THIRTEENTH = 3;
const MAJOR_THIRD = 4;
const SHARP_NINTH = 9;

/** Un dedo que pisa varias cuerdas, de `from` (aguda) a `to` (grave). */
export interface Barre {
  readonly fret: number;
  readonly from: number;
  readonly to: number;
}

export interface Voicing {
  /** Traste de cada cuerda, de la primera a la sexta; `null` no suena, 0 al aire. */
  readonly frets: readonly (number | null)[];
  /** Dedo de cada cuerda (1 índice … 4 meñique); `null` si no se pisa. */
  readonly fingers: readonly (number | null)[];
  readonly barres: readonly Barre[];
  /** Primer traste pisado, o 0 si usa cuerdas al aire. */
  readonly position: number;
  /** Nota más grave, en quintas desde la fundamental: 0 si es la fundamental. */
  readonly bass: number;
  /** Intervalos del acorde que esta forma deja fuera. */
  readonly omitted: readonly number[];
  /** Notas MIDI, de grave a aguda. */
  readonly midi: readonly number[];
}

export interface VoicingSet {
  /** Con la fundamental en el bajo, de la cejuela hacia arriba. */
  readonly root: readonly Voicing[];
  /** Con otra nota del acorde en el bajo, como C/E. */
  readonly inversions: readonly Voicing[];
}

interface Candidate extends Voicing {
  readonly cost: number;
  readonly bassString: number;
}

/** Identifica una forma: `x32010`, de la sexta a la primera cuerda. */
export function voicingKey({ frets }: Voicing): string {
  return [...frets]
    .reverse()
    .map((fret) => fret ?? 'x')
    .join('-');
}

/** Lo que se puede callar sin que el acorde cambie de nombre. */
function optionalIntervals(intervals: readonly number[]): Set<number> {
  const optional = new Set<number>();
  if (intervals.length >= 4) optional.add(PERFECT_FIFTH);
  if (intervals.includes(THIRTEENTH) && intervals.length === 6) optional.add(NINTH);
  return optional;
}

/** La última forma elegida a mano. */
export interface PickedVoicing {
  readonly key: string;
  readonly position: number;
}

/** La misma forma si el acorde la tiene; si no, la que menos mueve la mano. */
export function nearestVoicing({ root, inversions }: VoicingSet, picked: PickedVoicing): Voicing {
  const same = [...root, ...inversions].find((voicing) => voicingKey(voicing) === picked.key);
  const distance = (voicing: Voicing) => Math.abs(voicing.position - picked.position);
  return same ?? [...root].sort((a, b) => distance(a) - distance(b))[0];
}

const cache = new Map<string, VoicingSet>();

/** Busca las formas más cómodas de un acorde dado por sus intervalos en quintas. */
export function findVoicings(root: FifthsPitch, intervals: readonly number[]): VoicingSet {
  // Solo importa el sonido: C♯ y D♭ comparten formas.
  const id = `${pitchClass(root)}:${intervals.join()}`;
  let voicings = cache.get(id);
  if (!voicings) {
    voicings = searchVoicings(root, intervals);
    cache.set(id, voicings);
  }
  return voicings;
}

function searchVoicings(root: FifthsPitch, intervals: readonly number[]): VoicingSet {
  const intervalOf = new Map(intervals.map((step) => [pitchClass(root + step), step]));
  const optional = optionalIntervals(intervals);
  const found = new Map<string, Candidate>();

  for (let start = 1; start <= HIGHEST_START; start++) {
    const choices = STANDARD_TUNING.map((open) => {
      const frets: (number | null)[] = [null];
      // Al aire solo tiene sentido cerca de la cejuela.
      const reachable = start <= OPEN_LIMIT ? [0] : [];
      for (let fret = start; fret <= start + MAX_SPAN; fret++) reachable.push(fret);
      for (const fret of reachable) {
        if (intervalOf.has(mod(pitchClass(open) + fret, 12))) frets.push(fret);
      }
      return frets;
    });
    for (const frets of combine(choices)) {
      const candidate = evaluate(frets, intervals, intervalOf, optional);
      if (candidate) found.set(voicingKey(candidate), candidate);
    }
  }

  const ranked = [...found.values()].sort((a, b) => a.cost - b.cost);
  const inversionBasses = intervals.filter((step) => step !== 0 && isBassNote(step));
  return {
    root: spread(
      ranked.filter(({ bass }) => bass === 0),
      MAX_ROOT_SHAPES,
    ),
    inversions: inversionBasses
      .flatMap((step) =>
        spread(
          ranked.filter(({ bass }) => bass === step),
          2,
        ),
      )
      .sort((a, b) => a.position - b.position),
  };
}

/** Terceras, quintas y séptimas sirven de bajo; las tensiones lo enturbian. */
function isBassNote(step: number): boolean {
  return [4, -3, 1, -6, 5, -2].includes(step);
}

/** Las mejores sin repetir zona y cuerda de bajo, ordenadas a lo largo del mástil. */
function spread(ranked: readonly Candidate[], limit: number): Voicing[] {
  const chosen: Candidate[] = [];
  for (const candidate of ranked) {
    if (chosen.length === limit) break;
    const similar = chosen.some(
      (other) =>
        other.bassString === candidate.bassString &&
        Math.abs(other.position - candidate.position) < 3,
    );
    // La misma forma una octava más arriba no enseña nada nuevo.
    const repeated = chosen.some((other) =>
      other.frets.every((fret, string) => {
        const own = candidate.frets[string];
        return fret === null || own === null ? fret === own : Math.abs(fret - own) === 12;
      }),
    );
    if (!similar && !repeated) chosen.push(candidate);
  }
  return chosen.sort((a, b) => a.position - b.position || b.bassString - a.bassString);
}

function* combine(
  choices: readonly (readonly (number | null)[])[],
  chosen: (number | null)[] = [],
): Generator<(number | null)[]> {
  if (chosen.length === choices.length) {
    yield chosen;
    return;
  }
  for (const fret of choices[chosen.length]) yield* combine(choices, [...chosen, fret]);
}

function evaluate(
  frets: readonly (number | null)[],
  intervals: readonly number[],
  intervalOf: ReadonlyMap<number, number>,
  optional: ReadonlySet<number>,
): Candidate | null {
  const sounding = frets.flatMap((fret, string) => (fret === null ? [] : [{ string, fret }]));
  if (sounding.length < 4) return null;

  const highest = sounding[0].string;
  const bassString = sounding[sounding.length - 1].string;
  const innerMutes = bassString - highest + 1 - sounding.length;
  if (innerMutes > 1) return null;

  const steps = sounding.map(({ string, fret }) =>
    intervalOf.get(mod(OPEN_STRINGS[string] + fret, 12))!,
  );
  const omitted = intervals.filter((step) => !steps.includes(step));
  if (omitted.some((step) => !optional.has(step))) return null;

  // La ♯9 suena como tal solo si la tercera mayor está por debajo.
  if (steps.includes(SHARP_NINTH) && steps.lastIndexOf(MAJOR_THIRD) < steps.indexOf(SHARP_NINTH)) {
    return null;
  }

  const midi = sounding.map(({ string, fret }) => OPEN_STRINGS[string] + fret).reverse();
  if (midi.some((note, index) => index > 0 && note <= midi[index - 1])) return null;

  const pressed = sounding.filter(({ fret }) => fret > 0);
  const opens = sounding.length - pressed.length;
  const low = Math.min(...pressed.map(({ fret }) => fret));
  const high = Math.max(...pressed.map(({ fret }) => fret));
  if (pressed.length > 0 && high - low > MAX_SPAN) return null;
  // Mezclar cuerdas al aire con trastes altos da formas poco prácticas.
  if (opens > 0 && high > OPEN_LIMIT) return null;

  const hand = placeFingers(pressed, opens, low);
  if (!hand) return null;

  const bass = steps[steps.length - 1];
  const count = (step: number) => steps.filter((other) => other === step).length;
  const isTension = (step: number) => ![0, 4, -3, 1, -6, 8, -1].includes(step);
  const cost =
    hand.used +
    (pressed.length > 0 ? high - low : 0) +
    innerMutes * 3.5 +
    highest * 1.4 +
    (5 - bassString) * 0.4 +
    omitted.length +
    // Terceras y tensiones dobladas suenan cargadas.
    intervals.reduce((sum, step) => {
      const extra = Math.max(0, count(step) - 1);
      return sum + extra * (isTension(step) ? 1.2 : step === 4 || step === -3 ? 0.6 : 0);
    }, 0) +
    (steps.length > 1 && [2, 3, -5, 9, 6].includes(steps[steps.length - 2]) ? 2 : 0) -
    opens * 0.5;

  return {
    frets,
    fingers: hand.fingers,
    barres: hand.barres,
    position: opens > 0 || pressed.length === 0 ? 0 : low,
    bass,
    omitted,
    midi,
    cost,
    bassString,
  };
}

interface Hand extends Pick<Voicing, 'fingers' | 'barres'> {
  readonly used: number;
}

type Pressed = { readonly string: number; readonly fret: number };

/** Reparte los dedos; `null` si harían falta más de cuatro. */
function placeFingers(pressed: readonly Pressed[], opens: number, low: number): Hand | null {
  const lowest = pressed.filter(({ fret }) => fret === low);
  // Con cuerdas al aire la cejilla las taparía.
  const barre =
    lowest.length > 1 && opens === 0
      ? { fret: low, from: lowest[0].string, to: lowest[lowest.length - 1].string }
      : null;
  const others = barre ? pressed.filter(({ fret }) => fret !== low) : [...pressed];
  const start = barre ? 1 : 0;

  if (start + others.length <= 4) {
    return assign(
      barre,
      barre ? lowest : [],
      others.map((note) => [note]),
      low,
    );
  }
  // Media cejilla: un solo dedo para las agudas que comparten traste, como en C9 (x32333).
  const { fret } = pressed[0];
  if (fret === low) return null;
  const flat: Pressed[] = [];
  for (const note of others) {
    if (note.fret !== fret || note.string !== pressed[0].string + flat.length) break;
    flat.push(note);
  }
  const rest = others.filter((note) => !flat.includes(note));
  if (flat.length < 2 || start + rest.length + 1 > 4) return null;
  return assign(barre, barre ? lowest : [], [...rest.map((note) => [note]), flat], low);
}

/** Un grupo por dedo: del traste más bajo al más alto y de la cuerda grave a la aguda. */
function assign(
  barre: Barre | null,
  indexNotes: readonly Pressed[],
  groups: readonly (readonly Pressed[])[],
  low: number,
): Hand {
  const fingers: (number | null)[] = Array(6).fill(null);
  for (const { string } of indexNotes) fingers[string] = 1;
  const barres: Barre[] = barre ? [barre] : [];
  const ordered = [...groups].sort((a, b) => a[0].fret - b[0].fret || b[0].string - a[0].string);
  let previous = barre ? 1 : 0;
  ordered.forEach((group, index) => {
    const remaining = ordered.length - index - 1;
    // Un dedo por traste, mientras queden dedos para el resto.
    previous = Math.max(previous + 1, Math.min(group[0].fret - low + 1, 4 - remaining));
    for (const { string } of group) fingers[string] = previous;
    if (group.length > 1) {
      barres.push({
        fret: group[0].fret,
        from: group[0].string,
        to: group[group.length - 1].string,
      });
    }
  });
  return { fingers, barres, used: ordered.length + barres.length * 0.5 + (barre ? 1 : 0) };
}
