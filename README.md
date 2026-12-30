# Círculo de quintas 3D

Grafo interactivo en tres dimensiones del círculo de quintas. Muestra 36 acordes (mayores, menores y disminuidos), los grados de la tonalidad elegida, los movimientos habituales entre ellos y los saltos hacia acordes de fuera. Hecho con Angular 22 y Three.js.

Sitio: <https://frodorix.github.io/circulo-de-quintas-3d/>

## Cómo se usa

- Elige la tonalidad y el modo en el panel. La rueda gira hasta dejarla arriba y sus siete acordes avanzan.
- Pulsa un acorde, en la escena o en el panel, para oírlo, ver sus notas y saber a dónde suele ir. Las flechas continuas siguen en la tonalidad; las de trazos salen de ella o vuelven.
- En un acorde plomo, el panel explica su papel (por ejemplo, «V/V dominante de G») y permite pasar a la tonalidad a la que lleva.
- Cada acorde admite colores (7, 9, 13, 6, add9, sus2, sus4…). Las notas añadidas aparecen como satélites del nodo y en el diapasón. «Poner séptima a todo el círculo» los cambia todos a la vez.
- «Acorde» enseña distintas formas de hacerlo en la guitarra: abiertas, con cejilla, en otras zonas y con otra nota en el bajo, con los dedos numerados. Al cambiar de acorde propone la forma más cercana.
- Los acordes dominantes admiten además alteraciones: 7♭9, 7♯9, 7♭5, 7♯5 y 7♯11.
- «Improvisar» muestra qué tocar sobre el acorde: arpegio, pentatónica o escala. La zona del mástil se mantiene al cambiar de acorde. Tiene vista completa (trastes 0 a 15) y modo para zurdos.
- «Progresión» arma una secuencia de hasta 32 acordes: con una plantilla o tocando nodos y grados. Cada acorde tiene su duración y su tipo. Cambiar la tonalidad la transporta entera.
- La barra inferior la toca en bucle, de 40 a 200 bpm, con cuenta de entrada y metrónomo opcionales. El grafo y el mástil siguen al acorde que suena, y en el último tiempo el mástil adelanta las notas del siguiente: con anillo continuo las que se quedan y con anillo a trazos las que llegan. En pausa quedan fijas.
- «Compartir» crea un enlace con la progresión, la tonalidad y el tempo.
- «Usar … como tónica» cambia a la tonalidad del acorde seleccionado. No aparece en los disminuidos.
- Arrastra para girar la vista y usa la rueda del ratón o dos dedos para acercarla. «Centrar vista» vuelve al inicio.
- El panel también cambia los nombres de las notas (C D E o Do Re Mi) y activa o quita el sonido.

La forma indica el tipo de acorde: esfera mayor, cubo menor, pirámide disminuido. El color indica la función: azul tónica, amarillo subdominante, rojo dominante, gris fuera de la tonalidad.

## Puesta en marcha

Requiere Node `^22.22.3 || ^24.15.0 || >=26`.

```bash
git clone https://github.com/frodorix/circulo-de-quintas-3d.git
cd circulo-de-quintas-3d
npm ci
npm start
```

La aplicación queda en <http://localhost:4200/>.

| Comando                     | Qué hace                                                          |
| --------------------------- | ----------------------------------------------------------------- |
| `npm start`                 | Servidor de desarrollo con recarga automática                     |
| `npm test -- --watch=false` | Pruebas unitarias, una sola pasada                                |
| `npm run build`             | Compilación de producción en `dist/circulo-de-quintas-3d/browser` |

## Estructura

```text
src/app/
  core/
    theory/            notas, acordes, grados y movimientos
    graph/             contrato de tipos y grafo de 36 nodos y 48 aristas
    guitar/            posiciones y ajustes del diapasón
    progression/       progresiones, enlace para compartir y reproducción en bucle
    audio/             guitarra y metrónomo con Web Audio
    harmony.store.ts   estado de la aplicación
  scene/               escena Three.js y componente que la conecta con Angular
  panel/               controles e información de la tonalidad
  design-tokens.ts     colores y tipografía de la escena
```

## Despliegue

Cada push a `main` ejecuta `.github/workflows/deploy.yml`: prueba, compila y publica en GitHub Pages. Los pull requests solo se prueban y compilan. También se puede lanzar a mano desde Actions.

Antes del primer despliegue, y una sola vez, elige **Settings → Pages → Source: GitHub Actions**.

El `base-href` sale del nombre del repositorio. Si lo renombras, no hay que tocar el flujo: basta con volver a desplegar.

## Documentación

- [Arquitectura](docs/arquitectura.md): flujo de datos, responsabilidades y cómo ampliar el proyecto.
- [Teoría musical](docs/teoria-musical.md): cómo se convierten el círculo y los grados en nodos y conexiones.
