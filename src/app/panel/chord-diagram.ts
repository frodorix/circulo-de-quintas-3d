import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Voicing } from '../core/guitar/voicings';

const LEFT = 20;
const TOP = 18;
const STRING_GAP = 10;
const FRET_GAP = 13;
const ROWS = 4;

/** Diagrama vertical clásico: sexta cuerda a la izquierda, dedos numerados. */
@Component({
  selector: 'app-chord-diagram',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let view = drawing();
    <svg viewBox="0 0 90 76" aria-hidden="true">
      @for (x of view.strings; track $index) {
        <path class="line" [attr.d]="'M' + x + ' ${TOP}v${ROWS * FRET_GAP}'" />
      }
      @for (y of view.rows; track y) {
        <path class="line" [attr.d]="'M${LEFT} ' + y + 'h${STRING_GAP * 5}'" />
      }
      @if (view.first === 1) {
        <path class="nut" d="M${LEFT - 1} ${TOP - 1.5}h${STRING_GAP * 5 + 2}" />
      } @else {
        <text class="fret" [attr.x]="view.fretX" y="${TOP + 10}">{{ view.first }}</text>
      }
      @for (mark of view.marks; track mark.x) {
        <text class="mark" [attr.x]="mark.x" y="12">{{ mark.text }}</text>
      }
      @for (barre of view.barres; track barre.y) {
        <rect
          class="dot"
          [attr.x]="barre.x"
          [attr.y]="barre.y"
          [attr.width]="barre.width"
          height="9"
          rx="4.5"
        />
      }
      @for (dot of view.dots; track dot.x) {
        <circle class="dot" [attr.cx]="dot.x" [attr.cy]="dot.y" r="4.7" />
        <text class="finger" [attr.x]="dot.x" [attr.y]="dot.y + 2.8">{{ dot.finger }}</text>
      }
    </svg>
  `,
  styles: `
    svg {
      display: block;
      width: 100%;
    }
    .line {
      stroke: currentColor;
      stroke-width: 0.7;
      opacity: 0.55;
    }
    .nut {
      stroke: currentColor;
      stroke-width: 3;
    }
    .dot {
      fill: currentColor;
    }
    text {
      text-anchor: middle;
      font-size: 8px;
      fill: currentColor;
    }
    .mark {
      font-size: 10px;
    }
    .finger {
      font-weight: 600;
      fill: var(--diagram-paper, var(--panel));
    }
  `,
})
export class ChordDiagram {
  readonly voicing = input.required<Voicing>();
  /** Para zurdos se dibuja en espejo. */
  readonly mirrored = input(false);

  protected readonly drawing = computed(() => {
    const { frets, fingers, barres } = this.voicing();
    const highest = Math.max(...frets.map((fret) => fret ?? 0));
    const pressed = frets.filter((fret): fret is number => !!fret);
    const first = highest <= ROWS ? 1 : Math.min(...pressed);
    // La primera cuerda va a la derecha, o a la izquierda en espejo.
    const x = (string: number) => LEFT + (this.mirrored() ? string : 5 - string) * STRING_GAP;
    const y = (fret: number) => TOP + (fret - first + 0.5) * FRET_GAP;
    return {
      first,
      fretX: this.mirrored() ? 82 : 7,
      strings: frets.map((_, string) => x(string)),
      rows: Array.from({ length: ROWS + 1 }, (_, row) => TOP + row * FRET_GAP),
      marks: frets.flatMap((fret, string) =>
        fret === null || fret === 0 ? [{ x: x(string), text: fret === null ? '×' : '○' }] : [],
      ),
      barres: barres.map(({ fret, from, to }) => ({
        x: Math.min(x(from), x(to)) - 4.5,
        y: y(fret) - 4.5,
        width: (to - from) * STRING_GAP + 9,
      })),
      dots: frets.flatMap((fret, string) =>
        fret ? [{ x: x(string), y: y(fret), finger: fingers[string] }] : [],
      ),
    };
  });
}
