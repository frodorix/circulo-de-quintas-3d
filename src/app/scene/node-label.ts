import {
  CanvasTexture,
  CustomBlending,
  OneFactor,
  OneMinusSrcAlphaFactor,
  SpriteMaterial,
  SRGBColorSpace,
} from 'three';
import { FONT_FAMILY } from '../design-tokens';

const SIZE = 320;
const MAX_TEXT_WIDTH = SIZE * 0.96;
/** Texturas que se guardan aunque ningún nodo las use, para volver rápido a una tonalidad. */
const MAX_CACHED = 120;

interface LabelEntry {
  readonly text: string;
  readonly kind: string | null;
  readonly numeral: string | null;
  readonly ink: string;
  readonly canvas: HTMLCanvasElement;
  readonly texture: CanvasTexture;
}

/** Caché de texturas de rótulo. Quien la crea debe llamar a `dispose`. */
export class NodeLabels {
  private readonly entries = new Map<string, LabelEntry>();
  private disposed = false;

  constructor(onRedraw: () => void) {
    // La primera pintura puede usar la fuente de reserva; al llegar Jost se redibuja.
    document.fonts
      ?.load("600 64px 'Jost Variable'")
      .then(() => {
        if (this.disposed) return;
        for (const entry of this.entries.values()) {
          draw(entry);
          entry.texture.needsUpdate = true;
        }
        onRedraw();
      })
      .catch(() => undefined);
  }

  get(text: string, kind: string | null, numeral: string | null, ink: string): CanvasTexture {
    const key = `${text}|${kind ?? ''}|${numeral ?? ''}|${ink}`;
    let entry = this.entries.get(key);
    if (entry) {
      // Reinsertar mantiene el orden de uso reciente.
      this.entries.delete(key);
    } else {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = SIZE;
      const texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      texture.premultiplyAlpha = true;
      entry = { text, kind, numeral, ink, canvas, texture };
      draw(entry);
    }
    this.entries.set(key, entry);
    return entry.texture;
  }

  /** Descarta las texturas más antiguas que no estén en uso. */
  prune(inUse: ReadonlySet<unknown>): void {
    for (const [key, { texture }] of this.entries) {
      if (this.entries.size <= MAX_CACHED) return;
      if (inUse.has(texture)) continue;
      texture.dispose();
      this.entries.delete(key);
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const { texture } of this.entries.values()) texture.dispose();
    this.entries.clear();
  }
}

/** Mezcla con alfa premultiplicado: evita el halo oscuro en el borde de las letras. */
export function createLabelMaterial(): SpriteMaterial {
  return new SpriteMaterial({
    transparent: true,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: OneFactor,
    blendDst: OneMinusSrcAlphaFactor,
  });
}

function draw({ text, kind, numeral, ink, canvas }: LabelEntry): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.clearRect(0, 0, SIZE, SIZE);
  context.fillStyle = ink;
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  if (kind && numeral) {
    drawLine(context, text, 128, 600, SIZE * 0.36);
    drawLine(context, kind, 100, 600, SIZE * 0.65);
    drawLine(context, numeral, 84, 500, SIZE * 0.92);
  } else if (kind) {
    drawLine(context, text, 156, 600, SIZE * 0.48);
    drawLine(context, kind, 124, 600, SIZE * 0.86);
  } else if (numeral) {
    drawLine(context, text, 158, 600, SIZE * 0.5);
    drawLine(context, numeral, 108, 500, SIZE * 0.86);
  } else {
    drawLine(context, text, 172, 600, SIZE * 0.68);
  }
}

/** Escribe una línea y reduce el cuerpo si no cabe a lo ancho. */
function drawLine(
  context: CanvasRenderingContext2D,
  text: string,
  size: number,
  weight: number,
  baseline: number,
): void {
  context.font = `${weight} ${size}px ${FONT_FAMILY}`;
  const width = context.measureText(text).width;
  if (width > MAX_TEXT_WIDTH) {
    const fitted = Math.floor((size * MAX_TEXT_WIDTH) / width);
    context.font = `${weight} ${fitted}px ${FONT_FAMILY}`;
    baseline -= (size - fitted) * 0.3;
  }
  context.fillText(text, SIZE / 2, baseline);
}
