# De la teoría musical al grafo

El grafo es fijo: 36 acordes y 48 conexiones. Al elegir una tonalidad se destacan siete de esos acordes y se numeran como grados. Al elegir uno de los siete, unas flechas señalan a qué grados suele ir y a qué acordes de fuera puede saltar.

## Nodos

El círculo tiene doce posiciones separadas por quintas justas. En sentido horario, cada posición suma un sostenido a la armadura; en sentido contrario, un bemol. En cada posición hay tres acordes que comparten armadura:

- el mayor que le da nombre;
- su relativa menor, una tercera menor por debajo;
- el disminuido sobre la sensible, un semitono por debajo del mayor.

| Posición | Mayor | Menor | Disminuido |
| -------: | ----- | ----- | ---------- |
|        0 | C     | Am    | B°         |
|        1 | G     | Em    | F♯°        |
|        2 | D     | Bm    | C♯°        |
|        3 | A     | F♯m   | G♯°        |
|        4 | E     | C♯m   | D♯°        |
|        5 | B     | G♯m   | A♯°        |
|        6 | F♯    | D♯m   | E♯°        |
|        7 | D♭    | B♭m   | C°         |
|        8 | A♭    | Fm    | G°         |
|        9 | E♭    | Cm    | D°         |
|       10 | B♭    | Gm    | A°         |
|       11 | F     | Dm    | E°         |

Esta es la grafía por defecto. La posición 6 admite F♯ y G♭ con el mismo número de alteraciones; como tonalidad se usa siempre F♯. Los acordes de la tonalidad elegida se escriben según ella: en D♭ mayor aparecen G♭ y E♭m, y en F♯ mayor, C♯ y A♯m. Los demás también se escriben según la tonalidad (C♯ y no D♭ en E mayor), salvo que eso exija una doble alteración; entonces conservan la grafía de la tabla.

### La línea de quintas

Las notas se representan con un entero: C = 0, G = 1, D = 2, F = −1, B♭ = −2. De él salen el nombre y el semitono (`índice × 7 mod 12`). Así F♯ (6) y G♭ (−6) son notas distintas que suenan igual, y se puede escribir cada acorde como corresponde a su tonalidad.

Si el acorde mayor está en el índice `n`, la fundamental de su relativa menor está en `n + 3` y la de su disminuido en `n + 5`. Con C = 0: A = 3 y B = 5.

## Conexiones estructurales

No dependen de la tonalidad y están siempre a la vista.

| Tipo       | Une                                                    | Cantidad | Ejemplo            |
| ---------- | ------------------------------------------------------ | -------: | ------------------ |
| `fifth`    | Vecinos del círculo, mayor con mayor y menor con menor |       24 | C con G, Am con Em |
| `relative` | Mayor con su relativa menor                            |       12 | C con Am           |
| `leading`  | Disminuido con el mayor en el que resuelve             |       12 | B° con C           |

## Grados

Los siete acordes diatónicos de la posición `p` son siempre vecinos: mayores y menores en `p−1`, `p` y `p+1`, más el disminuido de `p`. Las posiciones se cuentan módulo 12.

| Calidad    | `p−1` | `p`  | `p+1` |
| ---------- | ----- | ---- | ----- |
| Mayor      | IV    | I    | V     |
| Menor      | ii    | vi   | iii   |
| Disminuido |       | vii° |       |

La relativa menor usa los mismos siete acordes con otra numeración:

| Calidad    | `p−1` | `p` | `p+1` |
| ---------- | ----- | --- | ----- |
| Mayor      | VI    | III | VII   |
| Menor      | iv    | i   | v     |
| Disminuido |       | ii° |       |

### Función armónica

La función decide el color. Los acordes ajenos a la tonalidad quedan en gris.

| Función      | Color    | Modo mayor | Modo menor  |
| ------------ | -------- | ---------- | ----------- |
| Tónica       | Azul     | I, iii, vi | i, III      |
| Subdominante | Amarillo | ii, IV     | ii°, iv, VI |
| Dominante    | Rojo     | V, vii°    | v, VII      |

## Movimientos entre grados

Son conexiones dirigidas que se recalculan con cada tonalidad: 16 en mayor y 18 en menor. La escena dibuja solo las que salen del acorde seleccionado, y el panel las lista en «Suele ir a».

| Desde | Hacia, en mayor |     | Desde | Hacia, en menor |
| ----- | --------------- | --- | ----- | --------------- |
| I     | IV, V, vi       |     | i     | iv, v, VI, VII  |
| ii    | V, vii°         |     | ii°   | v               |
| iii   | vi, IV          |     | III   | VI, iv          |
| IV    | I, V, ii        |     | iv    | i, v, ii°, VII  |
| V     | I, vi           |     | v     | i, VI           |
| vi    | ii, IV          |     | VI    | ii°, iv, VII    |
| vii°  | I, iii          |     | VII   | III, i          |

## Saltos fuera de la tonalidad

Los 29 acordes restantes quedan en plomo, pero no están aislados. `leaps.ts` calcula para cada tonalidad qué papel tienen (`chordRoles`) y por dónde se entra y se sale de ellos (`leapEdges`). Se dibujan con flechas a trazos.

| Tipo         | Qué es                                                                 | Ejemplo en C mayor                 |
| ------------ | ---------------------------------------------------------------------- | ---------------------------------- |
| `secondary`  | Dominante o sensible de un grado que no es la tónica                   | D → G, A → Dm, F♯° → G             |
| `borrowed`   | Acorde del modo homónimo, más el napolitano (♭II)                      | F → Fm → C, A♭ → B♭ → C, D♭ → G    |
| `modulation` | Paso a una tonalidad vecina a través de un acorde común                | Am → D (ii–V de G), Dm → Gm (de F) |
| `circle`     | Acorde sin otra salida: vuelve quinta a quinta, o resuelve su sensible | G♯m → C♯m → F♯m → Bm → Em          |

Un acorde puede tener varios papeles: en C mayor, Gm es v prestado de C menor y también ii de F mayor.

En modo menor los préstamos vienen del homónimo mayor. Así aparece la dominante de la menor armónica: en A menor, E → Am y G♯° → Am.

Desde cualquiera de los 36 acordes hay un camino de vuelta a la tónica, en las 24 tonalidades; lo comprueba `leaps.spec.ts`. Lo contrario no se cumple: a los acordes más lejanos no llega ninguna flecha y se eligen tocándolos.

## Qué tocar sobre cada acorde

`chordScale` propone notas según el acorde y la tonalidad:

1. **Acorde de la tonalidad:** la misma escala, sin cambios. Sobre Em en C mayor se sigue tocando C mayor; cambian las notas de apoyo (E, G, B).
2. **Acorde que cambia una nota:** la escala de la tonalidad con esa nota ajustada. Con D, F pasa a F♯; con Fm, A pasa a A♭.
3. **Acorde que cambia dos o más:** la escala del modo homónimo si basta con ajustarle una nota (A♭ en C mayor usa C menor). Si no, la de la tonalidad con dos ajustes (B usa D♯ y F♯), y los acordes lejanos, su propia escala.

La pentatónica es siempre la del acorde: mayor, menor, o menor con quinta rebajada en los disminuidos.

Se marcan «de paso» las notas que quedan medio tono por encima de una del acorde, como F sobre C. Es una guía para no sostenerlas, no una prohibición. Es una entre varias elecciones posibles: sobre un mismo acorde se pueden usar otras escalas.

## De un acorde al siguiente

`compareChords` separa las notas del acorde que viene en dos grupos:

- **Se quedan:** están en los dos acordes. De C a Em, E y G.
- **Se mueven:** cada nota nueva se empareja con una de las que se van, de modo que el movimiento total sea el menor. De C a Em, C baja a B; de C7 a F7, E baja a E♭, B♭ a A y G a F.

Al improvisar, apoyarse en una nota que se mueve justo cuando cambia el acorde hace que se oiga el cambio; una que se queda sirve para enlazar. Las parejas son el camino más corto entre notas, no una regla sobre qué tocar.

Las progresiones guardan los acordes por su lugar respecto a la tonalidad, por eso se transportan solas. El blues usa séptima de dominante en I, IV y V: B pasa a B♭ sobre C7, y E a E♭ sobre F7.

## Colores: 7, 9, 13, 6, add y sus

Un C9 ocupa el mismo lugar que C en el círculo, así que los colores no crean nodos: cambian las notas de uno existente. Están en `chord-color.ts`.

| Calidad    | Colores posibles                                                       |
| ---------- | ---------------------------------------------------------------------- |
| Mayor      | maj7, 6, add9, maj9, sus2, sus4; si es dominante, 7, 9, 13, sus2, sus4 |
| Menor      | m7, m9, sus2, sus4; m6 solo en acordes ajenos                          |
| Disminuido | m7♭5; °7 solo en acordes ajenos                                        |

- Se ofrecen solo los que encajan en la escala que se toca sobre el acorde. Por eso Em no tiene m9 en C mayor (pediría F♯) ni F tiene sus4 (pediría B♭).
- Los ajenos ofrecen además su séptima habitual, aunque traiga otra nota de fuera: Fm7 en C mayor incluye E♭.
- Son dominantes el V, las dominantes secundarias, el V mayor del modo menor y el ♭VII prestado.
- Con 7, 9 o 13, la flecha hacia el acorde una quinta por debajo se engrosa (G7 → C). Con m7♭5 y °7, la del acorde un semitono por encima (Bm7♭5 → C).
- Un sus no tiene tercera: primero resuelve en su propia tríada, que se dibuja como un bucle alrededor del nodo.

### Alterados

Se ofrecen en los acordes que actúan como dominantes. Traen notas de fuera a propósito, así que usan su propia escala en lugar de la de la tonalidad:

| Color     | Escala           | Mismas notas que, sobre G |
| --------- | ---------------- | ------------------------- |
| 7♭9       | Frigia dominante | C menor armónica          |
| 7♯9, 7♯5  | Alterada         | A♭ menor melódica         |
| 7♭5, 7♯11 | Lidia dominante  | D menor melódica          |

En ellas solo se marca «de paso» la cuarta justa, que choca con la tercera: las demás tensiones son lo que se busca.

El color elegido se conserva al recorrer la progresión y se borra al cambiar de tonalidad.

## Formas en la guitarra

`findVoicings` no usa un diccionario: prueba las combinaciones de trastes y se queda con las que cumplen estas reglas.

- Suenan al menos cuatro cuerdas y como mucho hay una muda en medio.
- Abarcan cuatro trastes o menos. Las cuerdas al aire solo se mezclan con los cuatro primeros.
- Se tocan con cuatro dedos, contando la cejilla y la media cejilla.
- Están todas las notas del acorde. Con cuatro o más se puede omitir la quinta justa y, en un 13, también la novena.
- La ♯9 queda por encima de la tercera mayor.

Después las ordena por comodidad y elige las mejores de cada zona y cuerda de bajo. La digitación es una propuesta: hay acordes que mucha gente toca con otros dedos.

## Ejemplo: C mayor

C mayor está en la posición 0, así que sus acordes ocupan las posiciones 11, 0 y 1.

| Grado | Acorde | Nodo           | Función      | Va hacia |
| ----- | ------ | -------------- | ------------ | -------- |
| I     | C      | `major-0`      | Tónica       | F, G, Am |
| ii    | Dm     | `minor-11`     | Subdominante | G, B°    |
| iii   | Em     | `minor-1`      | Tónica       | Am, F    |
| IV    | F      | `major-11`     | Subdominante | C, G, Dm |
| V     | G      | `major-1`      | Dominante    | C, Am    |
| vi    | Am     | `minor-0`      | Tónica       | Dm, F    |
| vii°  | B°     | `diminished-0` | Dominante    | C, Em    |

La progresión I–vi–ii–V–I recorre C, Am, Dm, G y C, siempre por movimientos del grafo. En A menor los nodos son los mismos: Am pasa a ser i y C pasa a ser III.

## Límites

- **Menor natural.** Los siete grados son los de la menor natural, con el quinto menor (v). El V mayor de la menor armónica aparece como salto.
- **Movimientos habituales, no reglas.** Que falte una conexión no significa que esa progresión sea incorrecta.
- **Los disminuidos no son tónica.** Se puede elegir una tonalidad mayor o menor, no una basada en un acorde disminuido.
- **Función simplificada.** Cada grado tiene una sola función, aunque iii, vi y VI cambian de papel según el contexto.
- **Alteraciones de una en una.** No hay combinaciones como 7♯5♯9 ni 13♭9. El bajo alternativo es siempre una nota del acorde (C/E), no una ajena.
