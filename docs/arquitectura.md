# Arquitectura

La teoría musical, la escena y la interfaz están separadas. Comparten los tipos de `src/app/core/graph/graph.model.ts` y se comunican a través de `HarmonyStore`.

## Flujo de datos

```mermaid
flowchart LR
  T[theory/ y graph/] --> S[HarmonyStore]
  S -->|SceneState| C[GraphCanvas]
  C -->|update| G[GraphScene]
  G -->|onSelect| C
  C -->|selectNode| S
  S -->|signals| P[KeyPanel]
  P -->|select, setMode…| S
  S -->|semitonos| A[ChordPlayer]
```

1. Un clic en la escena o en el panel llama a un método del store, por ejemplo `select` o `setKeyPosition`.
2. El store actualiza sus signals. Los `computed` recalculan grados, movimientos, nombres y un `SceneState` nuevo.
3. Un `effect` de `GraphCanvas` pasa ese estado a `GraphScene.update`, que anima el cambio.

La escena no guarda decisiones musicales: solo dibuja el último `SceneState`.

## Responsabilidades

Rutas relativas a `src/app/`.

| Archivo                                | Responsabilidad                                                                            |
| -------------------------------------- | ------------------------------------------------------------------------------------------ |
| `core/graph/graph.model.ts`            | Tipos comunes. No contiene lógica.                                                         |
| `core/theory/pitch.ts`                 | Notas como índice en la línea de quintas; nombre y semitono.                               |
| `core/theory/harmony.ts`               | Notas y nombre de cada acorde, grados, funciones y movimientos.                            |
| `core/theory/leaps.ts`                 | Papel de los acordes ajenos a la tonalidad y saltos hacia y desde ellos.                   |
| `core/theory/chord-color.ts`           | Notas y nombre de cada color (7, 9, sus…) y cuáles ofrece cada acorde.                     |
| `core/theory/chord-scale.ts`           | Arpegio, pentatónica y escala de cada acorde; notas de paso y notas que cambian.           |
| `core/guitar/fretboard.ts`             | Dónde está cada nota en el mástil. Afinación estándar.                                     |
| `core/guitar/voicings.ts`              | Busca formas tocables de un acorde y les asigna dedos.                                     |
| `core/guitar/fretboard.store.ts`       | Zona, vista y mano. Se guarda en `localStorage` aparte del resto.                          |
| `panel/chord-diagram.ts`               | Diagrama pequeño de una forma, con dedos numerados.                                        |
| `panel/fretboard-view.ts`              | Dibujo del diapasón en SVG.                                                                |
| `core/graph/circle-of-fifths.graph.ts` | `buildCircleGraph`: 36 nodos y 48 aristas fijas.                                           |
| `core/harmony.store.ts`                | Tonalidad, selección, notación y sonido. Guarda en `localStorage` todo menos la selección. |
| `core/audio/chord-player.ts`           | Toca un acorde a partir de sus semitonos.                                                  |
| `scene/graph-layout.ts`                | Posiciones y giro. Funciones puras, sin Three.js.                                          |
| `scene/node-label.ts`                  | Rótulos como texturas, con caché.                                                          |
| `scene/graph-scene.ts`                 | Clase Three.js: nodos, aristas, flechas, cámara y puntero. No depende de Angular.          |
| `scene/graph-canvas.ts`                | Componente que crea, actualiza y libera `GraphScene`.                                      |
| `panel/key-panel.ts`                   | Controles y lectura del acorde. Alternativa accesible al canvas.                           |

## Decisiones

- **Three.js en un chunk aparte.** `app.html` carga `GraphCanvas` con `@defer`, así el panel aparece sin esperar a la escena. Para conservarlo, no importes `three` ni nada de `scene/` desde `core/` o `panel/`.
- **Dibujo bajo demanda.** `GraphScene` pide fotogramas solo mientras algo se mueve. Tras un cambio visual nuevo hay que llamar a `invalidate()`.
- **Canvas oculto a lectores de pantalla.** Lo necesario para explorar una tonalidad está en el panel, que también sirve si WebGL falla. Una función nueva de la escena necesita su equivalente ahí.
- **Movimiento reducido.** Con `prefers-reduced-motion` los cambios se aplican sin animación.
- **Colores en dos sitios.** `design-tokens.ts` (escena) y `styles.scss` (interfaz) deben coincidir.

## Geometría

| Calidad    | Forma               | Radio |    z |
| ---------- | ------------------- | ----: | ---: |
| Mayor      | Esfera              |     6 |    0 |
| Menor      | Cubo                |   4,1 | −1,6 |
| Disminuido | Pirámide triangular |   2,4 |   −3 |

Los siete acordes de la tonalidad avanzan 1,6 en z. `nearestSpin` elige el giro más corto que deja la tonalidad arriba.

## Cómo ampliar

### Añadir un tipo de arista

Ejemplo: unir cada mayor con su homónimo menor (C con Cm), que está tres posiciones atrás.

1. En `graph.model.ts`, añade `'parallel'` a `StructuralEdgeKind`.
2. En `buildCircleGraph`, añade dentro del `flatMap`:

   ```ts
   { kind: 'parallel', source: nodeId('major', p), target: nodeId('minor', p - 3) },
   ```

   `nodeId` ya reduce la posición a 0–11.

3. En `graph-scene.ts`, da un grosor a `parallel` en `EDGE_RADIUS`. Se dibujará como una barra continua; para otro trazo, cambia la elección de geometría en `buildEdges`.
4. Actualiza `circle-of-fifths.graph.spec.ts`: pasan a ser 60 aristas.

Para cambiar los movimientos entre grados basta con editar `MOVES` en `harmony.ts`. Los saltos fuera de la tonalidad están en `MOVES` y `BORROWED` de `leaps.ts`, con códigos relativos: `M2` es el mayor situado dos posiciones en sentido horario.

### Añadir un color de acorde

Ejemplo: 13♭9.

1. Añade `'13♭9'` a `ChordColor` en `graph.model.ts`.
2. En `chord-color.ts`, da sus notas en `INTERVALS`, en quintas desde la fundamental: `[0, 4, 1, -2, -5, 3]`.
3. Inclúyelo en la familia que corresponda dentro de `colorChoices`. Si es alterado, va en `ALTERED` y necesita escala en `ALTERED_SCALES`; las escalas se definen en `NAMED_SCALES` (`chord-scale.ts`).
4. Añádelo a la lista `COLORS` de `voicings.spec.ts`, que comprueba que tenga formas tocables en las doce fundamentales.

El nombre, el sonido, los satélites, el diapasón y las formas de guitarra salen de ahí.

### Otra afinación u otro instrumento de cuerda

`locateNotes` recibe la afinación como último argumento, de la cuerda aguda a la grave y en la línea de quintas (`STANDARD_TUNING` es E B G D A E). Para ofrecer varias, guarda la elegida en `FretboardStore` y pásala desde `FretboardView`, que calcula las filas a partir de ella. `voicings.ts` tiene además sus notas al aire en `OPEN_STRINGS`, que habría que cambiar a la vez.

### Cambiar la geometría

- **Distribución:** `RINGS` y `KEY_ADVANCE` en `graph-layout.ts`. Las aristas y flechas siguen a los nodos.
- **Encuadre:** si crece el radio exterior, aumenta `FRAME_RADIUS` en `graph-scene.ts`; si no, los nodos pueden salirse de la vista.
- **Forma:** `createGeometries` tiene una geometría por calidad. Después ajusta en `SHAPES` la escala (`idle`, `active`), el borde donde empiezan las flechas (`reach`) y la distancia del rótulo (`front`). Cambia también la leyenda de `key-panel.html`.
- **Colocación distinta de un círculo:** reescribe `homePosition`. El giro supone doce posiciones a intervalos iguales, así que revisa también `nearestSpin` y `placeGraph`.

Las pruebas de `graph-layout.spec.ts` cubren la distribución y el giro.
