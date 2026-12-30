import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MAX_TEMPO, MIN_TEMPO } from '../core/progression/progression';
import { ProgressionPlayer } from '../core/progression/progression-player';
import { ProgressionStore } from '../core/progression/progression.store';

const TEMPO_STEP = 5;

/** Reproducción de la progresión, a mano desde cualquier pestaña. */
@Component({
  selector: 'app-transport-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="play"
      [attr.aria-label]="player.playing() ? 'Pausar' : 'Reproducir la progresión'"
      (click)="player.toggle()"
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        @if (player.playing()) {
          <path d="M4 3h4v14H4ZM12 3h4v14h-4Z" />
        } @else {
          <path d="M4 2 18 10 4 18Z" />
        }
      </svg>
    </button>

    <div class="now">
      @if (player.counting(); as count) {
        <strong>{{ count }}</strong>
      } @else {
        <strong>{{ current()?.label }}</strong>
        @if (store.next(); as next) {
          <span>luego {{ next.label }}</span>
        }
      }
      <div class="beats" aria-hidden="true">
        @for (beat of beats(); track $index) {
          <i [class.on]="beat"></i>
        }
      </div>
    </div>

    <div class="tempo" role="group" aria-label="Tempo">
      <button
        type="button"
        class="outlined"
        aria-label="Más lento"
        [disabled]="store.tempo() === min"
        (click)="store.setTempo(store.tempo() - step)"
      >
        −
      </button>
      <span
        ><b>{{ store.tempo() }}</b
        ><small>bpm</small></span
      >
      <button
        type="button"
        class="outlined"
        aria-label="Más rápido"
        [disabled]="store.tempo() === max"
        (click)="store.setTempo(store.tempo() + step)"
      >
        +
      </button>
    </div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.5rem 1.25rem calc(0.5rem + env(safe-area-inset-bottom));
      border-top: 2px solid var(--ink);
      background: var(--panel);
    }
    .play {
      display: grid;
      flex: none;
      place-items: center;
      width: 52px;
      height: 52px;
      padding: 0;
      border: 0;
      background: var(--ink);
      color: #fff;
    }
    .play svg {
      width: 22px;
      fill: currentColor;
    }
    .now {
      flex: 1;
      min-width: 0;
      line-height: 1.2;
      white-space: nowrap;
    }
    .now strong {
      margin-right: 0.4rem;
      font-size: 1.35rem;
      font-weight: 600;
    }
    .now span {
      color: var(--ink-soft);
      font-size: 0.9rem;
    }
    .beats {
      display: flex;
      gap: 4px;
      height: 8px;
      margin-top: 4px;
    }
    .beats i {
      width: 8px;
      height: 8px;
      background: var(--idle);
    }
    .beats .on {
      background: var(--ink);
    }
    .tempo {
      display: flex;
      flex: none;
      align-items: center;
    }
    .tempo span {
      display: grid;
      width: 2.6rem;
      line-height: 1.1;
      text-align: center;
    }
    .tempo b {
      font-weight: 600;
    }
    .tempo small {
      color: var(--ink-soft);
      font-size: 0.75rem;
    }
    .tempo .outlined {
      padding: 0;
      font-size: 1.25rem;
    }
  `,
})
export class TransportBar {
  protected readonly store = inject(ProgressionStore);
  protected readonly player = inject(ProgressionPlayer);
  protected readonly min = MIN_TEMPO;
  protected readonly max = MAX_TEMPO;
  protected readonly step = TEMPO_STEP;

  protected readonly current = computed(() => this.store.views()[this.store.active() ?? 0]);

  /** Un cuadro por tiempo, llenos hasta el que suena. */
  protected readonly beats = computed(() => {
    const position = this.player.position();
    const total = position?.step === null ? 4 : (this.current()?.beats ?? 0);
    return Array.from({ length: total }, (_, beat) => !!position && beat <= position.beat);
  });
}
