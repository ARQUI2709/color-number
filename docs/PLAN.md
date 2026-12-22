# color-number — Plan de desarrollo

> Estado: Nivel 9/11 · niveles 1–3 **aprobados** · hito 1 cerrado · hitos 2 a 6 listos para revisión en el dispositivo · Última actualización: 2026-12-21 · v0.5.1

Juego de colorear por números en cuadrícula, para que un niño en edad preescolar pinte y **aprenda a reconocer los números**. Un adulto puede convertir cualquier imagen en un dibujo para pintar. Sin publicidad, sin compras, sin cuentas y sin internet después de la primera carga. Código abierto, publicado en GitHub Pages.

---

## 0. Instrucciones para Claude Code

1. Guarda este archivo como `docs/PLAN.md` en la raíz del repositorio y mantenlo actualizado.
2. Empieza por la tabla **Decisiones pendientes**. Pregúntale a David solo lo que siga sin respuesta; si te dice "sigue", usa el valor por defecto.
3. No escribas código de producción hasta que David apruebe los niveles 1–3.
4. Trabaja por hitos (sección 9). Al cerrar cada uno, muestra algo que funcione, resume en 3–6 líneas y espera su visto bueno.
5. Habla en español y de tú. Nombres del código en español, sin tildes ni ñ.
6. No agregues dependencias ni funciones que no estén aquí sin preguntar. Ante la duda, la opción más simple para el niño.
7. No publiques el repositorio ni actives GitHub Pages sin confirmación de David.

**Primer mensaje sugerido para Claude Code:**

> Lee docs/PLAN.md. Resuelve conmigo las decisiones pendientes, confirma los niveles 1–3 y luego arranca con el hito 1.

### Decisiones tomadas

| Tema | Decisión |
|---|---|
| Jugador | Un niño en edad preescolar que está aprendiendo los números; no lee |
| Dispositivo | iPhone y iPad, táctil, siempre en vertical |
| Temas | Dinosaurios, animales, vehículos y espacio |
| Dibujos nuevos | Un adulto elige una imagen y la app la vuelve pixel art numerado |
| Pintar | Arrastrando el dedo; se pintan solo las casillas del número elegido |
| Números | Solo en pantalla, en los botones y en el dibujo. Sin voz |
| Nombre | `color-number` |

### Decisiones pendientes

| # | Pregunta | Valor por defecto | Respuesta |
|---|---|---|---|
| 1 | ¿Un solo jugador o varios perfiles? | Uno solo | Uno solo |
| 2 | ¿Cuenta personal u organización de GitHub? | Cuenta personal | Cuenta personal: `ARQUI2709` (repositorio ya creado) |
| 3 | ¿Licencia del código? | MIT | MIT (`LICENSE` ya está en el repositorio) |
| 4 | ¿Cómo se abre la zona de adultos? | Mantener presionado 3 segundos y resolver una suma | Un toque y resolver una suma, sin espera |

---

## 1. Misión

- **Problema:** las apps de colorear por números interrumpen al niño con anuncios y monedas, y no le ayudan a aprender los números.
- **Para quién:** un niño preescolar que juega solo; un adulto instala, configura y agrega dibujos.
- **Cómo funciona:** elige un dibujo, elige un número y arrastra el dedo por el dibujo; las casillas con ese número se van pintando a medida que pasa por ellas. Todo se guarda solo.

**Fuera de alcance:** publicidad, compras, monedas, voz que diga los números, vidas, temporizadores, cuentas, analítica, notificaciones, ranking, servidor, enlaces externos visibles para el niño.

**Terminado cuando:**

- [ ] El niño abre la app y empieza a pintar en 3 toques (dibujo, número, lienzo), sin leer nada.
- [ ] Funciona completa en modo avión después de la primera carga.
- [ ] Al cerrar la app a la fuerza y reabrirla se conserva lo pintado, salvo como máximo el trazo en curso.
- [ ] No hace ninguna petición a dominios distintos del propio.
- [ ] Al arrastrar el dedo, las casillas correctas se pintan sin retraso visible y sin dejar huecos.
- [ ] Un adulto convierte una imagen en dibujo jugable en menos de 1 minuto.
- [ ] Incluye al menos 24 dibujos, con origen y licencia registrados.

---

## 2. Diseño

```mermaid
flowchart TD
  A[Abrir app] --> B[Galería]
  B --> C[Elegir dibujo]
  C --> D{¿Hay progreso guardado?}
  D -- Sí --> E[Continuar donde iba]
  D -- No --> F[Lienzo nuevo]
  E --> G[Elegir número y arrastrar el dedo]
  F --> G
  G --> H{¿La casilla bajo el dedo tiene ese número?}
  H -- Sí --> I[Pintar y guardar]
  H -- No --> J[Queda igual y el trazo sigue]
  J --> G
  I --> K{¿Dibujo completo?}
  K -- No --> G
  K -- Sí --> L[Celebración corta] --> B
```

### Pantallas

1. **Galería.** Miniaturas grandes, en gris las no pintadas y con color lo avanzado. Primero, los dibujos en curso; al final, los terminados. Sin textos necesarios.
2. **Lienzo.** Dibujo al centro, colores abajo, botón de volver y botón de ayuda. Nada más.
3. **Celebración.** Animación de 2–3 segundos y regreso a la galería.
4. **Zona de adultos.** Se abre tocando un botón y resolviendo una suma. Contiene colores, sonido, respaldo, reiniciar dibujos, crear dibujo desde una imagen y créditos.

### Reglas de experiencia

- Botones de 64 px o más, con el número grande. Todos los números visibles a la vez, en una o más filas y sin deslizar; si no caben en una pantalla pequeña, reducir los botones hasta 48 px. Con 24 colores en un iPhone vertical son unas 4 filas.
- **Siempre en vertical:** si se gira el dispositivo, el juego no cambia de forma ni de lugar; queda fijo respecto al aparato.
- Tocar mal nunca borra, resta ni regaña.
- **Lienzo fijo:** en la pantalla del lienzo nada se mueve con un dedo, en ninguna dirección: ni desplazamiento, ni rebote, ni recarga al halar. Solo dos dedos sobre el dibujo lo mueven o amplían; los botones y la paleta quedan siempre en su sitio.
- **Círculo de avance:** cada botón tiene un anillo alrededor del número que se va llenando mientras el niño pinta, según las casillas pintadas de ese número sobre su total.
- **Número completo:** al pintar la última casilla, el anillo se cierra y el botón **desaparece** con una animación corta. Los demás se acomodan al levantar el dedo, para que no se muevan durante el trazo. El siguiente número lo elige el niño.
- Las casillas pendientes **no** se resaltan de entrada: si se iluminan, el niño sigue la luz y no lee el número. Se resaltan como ayuda.
- **Pintar arrastrando** es la única forma de pintar; un toque simple es un trazo de una casilla:
  - Mientras el dedo se mueve, cada casilla pendiente del número elegido se pinta al instante.
  - Las casillas de otro número, vacías o ya pintadas no cambian y **no interrumpen el trazo**. Sin temblor, sonido ni aviso de error.
  - El trazo puede empezar en cualquier punto, incluso sobre una casilla que no corresponde o fuera del dibujo.
  - **Pincel generoso:** también pinta las casillas correctas que queden hasta a 12 px del dedo, medidos al borde de la casilla.
- **Ayudas ilimitadas y gratis:** la bombilla hace brillar las casillas pendientes del número elegido.

- No depender solo del color: cada botón y cada casilla pendiente llevan su número.
- Sonidos suaves, activables. Respetar `prefers-reduced-motion`.

### Paleta de la interfaz

Tres temas que se eligen en la zona de adultos; el inicial es **Cielo**. Son solo para la interfaz: cada dibujo trae su propia paleta.

| Variable | Cielo | Selva | Arcoíris | Uso |
|---|---|---|---|---|
| `--fondo` | `#CFE9FF` | `#CBF7D0` | `#FFFFFF` | Fondo de todas las pantallas |
| `--texto` | `#12305C` | `#0F3D2C` | `#261D4F` | Textos y números de las casillas |
| `--contorno` | `#2458A6` | `#1C7048` | `#4A3AA8` | Bordes y contornos |
| `--principal` | `#62C3FF` | `#6FDC78` | `#3FD9CB` | Botones y selección |
| `--avance` | `#1560CC` | `#7A3FD6` | `#CF1F86` | Anillo de avance y dibujo en curso |
| `--pista` | `#A9D0F0` | `#A3DCAA` | `#E0DCF5` | Parte vacía del anillo |
| `--acento` | `#FFD02E` | `#FFB01F` | `#FFCB2B` | Ayuda y celebración |
| `--brillo` | `#FFE14A` | `#FFF04A` | `#FFE552` | Brillo de las casillas pendientes al pedir ayuda |
| `--detalle` | `#FF8FAB` | `#FF9EC4` | `#FF94C8` | Detalles; nunca como señal de error |
| `--gris` | `#6B7F95` | `#688373` | `#827E99` | Engranaje de la zona de adultos |
| `--tarjeta` | `#FFFFFF` | `#F8FFF2` | `#D9EBFF` | Tarjetas de la galería |
| `--suave` | `#BCD9F0` | `#B9E5BF` | `#E0DCF5` | Superficies suaves en la zona de adultos |
| `--peligro` | `#A8275A` | `#A3245F` | `#A32246` | Borrar, solo en la zona de adultos |

En Arcoíris las tarjetas alternan cuatro colores (`--tarjeta` a `--tarjeta-4`); en los otros temas son iguales. Las cifras de los botones de color van en negro o en blanco, lo que mejor se lea sobre cada color. La pantalla de carga de la app instalada siempre es Cielo, porque el manifiesto es fijo.

**Casillas sin pintar:** cada color del dibujo tiene su propio gris neutro, de `#9E9E9E` a `#F4F4F4`, repartido por orden de claridad. Así la figura se entiende antes de pintar, igual en el lienzo, la galería y la vista previa de adultos. Un contorno oscuro separa los números distintos, porque con muchos colores dos grises vecinos se parecen.

### Reconocer los números

- **Solo visual:** el número aparece grande en cada botón y en **cada casilla pendiente**. La app nunca lo dice en voz alta.
- **Al pintar,** el número de la casilla desaparece y queda el color.
- **Cantidad:** cada botón muestra también tantos puntos como su valor, para unir símbolo y cantidad. Solo del 1 al 10; con más, los puntos no se leen.
- **Guía visual:** tras 6 segundos sin pintar una casilla, brillan las pendientes del número elegido. Si ese número ya está completo o no hay ninguno elegido, brilla un botón pendiente.
- **Progresión:** los primeros dibujos usan 1–5; luego 1–9; al final, del 10 al 24. Ningún dibujo se bloquea: solo cambia el orden sugerido.
- **Colores siempre distintos:** el número no se asocia a un color fijo entre dibujos, para que reconozca el símbolo y no el color.
- **Trazo claro:** tipografía redondeada incluida en la app, con 1, 4, 6, 7 y 9 fáciles de distinguir; 6 y 9 nunca rotados.
- **Sin evaluación:** no hay puntajes ni registro de errores.

### Dificultad

| Nivel | Cuadrícula (lado mayor) | Colores | Zoom |
|---|---|---|---|
| Fácil (inicio) | 8–16 | 5–10 | No hace falta |
| Medio | 17–24 | 9–18 | Opcional: dos dedos |
| Difícil (más adelante) | 25–48 | 12–24 | Opcional; ayuda en zonas con mucho detalle |

Un dedo siempre pinta; dos dedos siempre mueven o amplían. Si entra un segundo dedo, el trazo termina y se conserva lo pintado.

**Los números se ven siempre**, también con el dibujo completo a la vista:

- Cada casilla pendiente lleva su propio número, centrado y siempre dentro de ella: nunca ocupa varias casillas ni se omite.
- Todos los números del dibujo tienen el mismo tamaño a cada zoom: el 68 % de la casilla (mínimo 13 px si cabe). Con el dibujo muy alejado se achican; el niño amplía con dos dedos.
- Las dos cifras se estrechan lo justo para caber en la casilla; una cifra nunca se estrecha.

---

## 3. Arquitectura

- **Stack:** Vite + TypeScript, sin framework de interfaz. Canvas 2D para el lienzo; HTML y CSS para lo demás. Son cuatro pantallas y React no aporta aquí.
- **PWA:** `vite-plugin-pwa`, con precarga de la app y de todos los dibujos.
- **Datos:** IndexedDB con la librería `idb`.
- **Pruebas:** Vitest para la lógica y Playwright para el recorrido completo.
- **Despliegue:** GitHub Pages mediante GitHub Actions. Con el plan gratuito, el repositorio debe ser público.
- **Credenciales:** ninguna.

| Capa | Responsabilidad | Regla |
|---|---|---|
| Interfaz | Pantallas, canvas, gestos, sonido | No toca IndexedDB |
| Lógica | Pintar, validar, zonas, avance, convertir imagen | Funciones puras, sin DOM |
| Datos | Catálogo, progreso, respaldo | Única que lee y escribe |

```text
color-number/
├── .github/workflows/deploy.yml
├── docs/PLAN.md
├── fuentes/                 # imágenes originales con licencia
├── herramientas/convertir.mjs   # usa la misma lógica que la app
├── public/
│   ├── dibujos/             # *.json + catalogo.json
│   └── iconos/
├── src/
│   ├── interfaz/
│   ├── logica/
│   ├── datos/
│   └── main.ts
├── tests/
├── CREDITOS.md
├── LICENSE
└── README.md
```

### Detalles que suelen fallar

- **Ruta base:** en Pages la app vive en `/color-number/`. Configurar `base` en Vite y usar rutas relativas en el manifiesto y el service worker.
- **Origen compartido:** todos los proyectos de `usuario.github.io` comparten almacenamiento. Llamar la base `color-number-db` y prefijar los cachés. Nunca borrar cachés ajenos.
- **iOS, instalar primero:** Safari y la app instalada guardan datos por separado. Hay que añadirla a la pantalla de inicio **antes** de empezar a jugar. Mostrar esa guía al adulto cuando no esté en modo `standalone`.
- **iOS, borrado de datos:** Safari puede borrar los datos de un sitio no instalado tras 7 días de uso sin visitarlo. Instalada no aplica igual, pero conviene llamar a `navigator.storage.persist()` y ofrecer respaldo.
- **Trazo fluido:** usar Pointer Events con captura del puntero y `getCoalescedEvents()` si existe; interpolar entre puntos.
- **Gestos:** `touch-action: none` en **toda** la pantalla del lienzo, no solo en el dibujo; evitar zoom por doble toque, selección de texto y menú contextual.
- **Pantalla fija:** contenedor con `position: fixed; inset: 0; overflow: hidden` y `overscroll-behavior: none` en `html` y `body`. En iOS, además, cancelar `touchmove` con un escucha no pasivo y `gesturestart`. El movimiento con dos dedos se aplica al dibujo dentro del canvas, nunca a la página. La galería sí se desplaza normalmente.
- **Límites del zoom:** no permitir alejar más que el dibujo completo ni sacarlo de la vista. Los gestos del sistema en los bordes no se pueden bloquear desde una web; dejar margen y recomendar *Acceso guiado*.
- **Orientación:** Safari en iOS no deja bloquearla desde una web, así que la app se gira en sentido contrario (`src/interfaz/orientacion.ts`). En el hito 3, poner además `orientation: portrait` en el manifiesto, que Android sí respeta.
- **Audio en iOS:** iniciar el contexto de audio con el primer toque. No depender de la vibración.
- **Canvas nítido:** escalar por `devicePixelRatio` y redibujar solo lo que cambia.
- **Actualizaciones:** aplicar la versión nueva al volver a la galería, nunca mientras el niño pinta.

### Privacidad

- Política de contenido en una etiqueta `<meta>`: `default-src 'self'`, con `blob:` y `data:` solo para imágenes si se necesitan.
- Sin fuentes, scripts ni imágenes desde CDN.
- Las imágenes elegidas por el adulto se procesan y guardan únicamente en el dispositivo.
- **El repositorio es público:** nunca subir fotos, nombre, edad ni datos del niño, ni imágenes convertidas sin licencia libre.

---

## 4. Imágenes: de dónde salen

Hay dos caminos con el mismo convertidor:

- **Dibujos incluidos:** se preparan en el computador, tienen licencia libre y van al repositorio.
- **Dibujos de casa:** el adulto elige una imagen en la app y el resultado queda solo en ese dispositivo.

| Orden | Fuente | Licencia | Uso |
|---|---|---|---|
| 1 | Dibujos propios en JSON, creados con Claude Code | La del proyecto | Primeros 8–12 fáciles, vehículos, espacio y personajes de la familia |
| 2 | [Kenney Animal Pack Redux](https://kenney.nl/assets/animal-pack-redux) y [Tiny Creatures](https://opengameart.org/content/tiny-creatures) | CC0 | Animales y criaturas; Tiny Creatures ya viene en 16×16 |
| 3 | Cualquier imagen que elija el adulto | Uso personal | Conversión dentro de la app, sin subir ni publicar nada |

**No publicar en el repositorio:** imágenes de otras apps de colorear, personajes comerciales, resultados de buscadores sin licencia clara.

### Reglas

- Antes de descargar un paquete, verificar la licencia en su página o repositorio y guardar una copia junto a los originales.
- Registrar en `CREDITOS.md` autor, enlace, licencia y cambios de cada fuente, aunque sea CC0.
- No publicar ningún dibujo que David no haya aprobado visualmente.

### Crear dibujo desde una imagen (zona de adultos)

1. El adulto busca la imagen en el navegador (por ejemplo, "dinosaurio dibujo fondo blanco") y la guarda en Fotos.
2. En la app toca **Nuevo dibujo** y la elige. También se admite pegar desde el portapapeles, si el navegador lo permite.
3. Recorta y elige tamaño: **Fácil**, **Medio** o **Difícil**. Nada de parámetros técnicos.
4. Ve al instante el resultado pintado y la versión numerada.
5. Retoca si hace falta: tocar una zona para cambiarle el color, unirla a la vecina o borrarla.
6. Guarda y aparece de primera en la galería.

La app **no busca en internet**: exigiría un servicio externo, mostraría resultados sin filtrar y rompería la regla de cero peticiones externas.

**Qué imágenes funcionan mejor:** una sola figura, fondo liso, colores planos y contorno claro. Las fotos reales suelen salir confusas en cuadrículas pequeñas; mostrar este consejo junto al botón.

### Convertidor: `src/logica/convertir.ts`

Recibe píxeles RGBA y opciones; devuelve un `Dibujo`. No depende del navegador, así lo usan la app y `herramientas/convertir.mjs`.

1. **Preparar:** reducir la imagen a máximo 1024 px y respetar la orientación.
2. **Quitar fondo:** usar la transparencia; si no hay, borrar desde los bordes hacia adentro los colores parecidos al borde, y la sombra del piso. Se puede desactivar.
3. **Recortar** márgenes vacíos y ajustar a la cuadrícula sin deformar. Probar varios tamaños y posiciones, con el eje de simetría si lo hay, y elegir la que menos daña la figura.
4. **Reducir colores** por agrupación en espacio Lab, con semilla fija para que el resultado sea repetible.
5. **Asignar a cada casilla el color dominante**, no el promedio, que ensucia los bordes. Si la fuente ya es pixel art, leer píxel a píxel. Las líneas finas (contornos, sonrisas) se separan del relleno y se pintan continuas.
6. **Fusionar** colores que un niño no distinguiría. El máximo es un tope, no una meta: usar solo los colores que aporten detalle. El mínimo del nivel es una meta: si faltan, buscar más colores reales de la imagen; si no los hay, el dibujo queda con menos (decisión de David, 2026-12-21: no inventar franjas de luz y sombra).
7. **Limpiar:** absorber zonas diminutas en la vecina más parecida, salvo las de alto contraste, que suelen ser ojos, narices y brillos.
8. **Numerar** desde 1, de la mayor a la menor cantidad de casillas.
9. **Avisar** si quedó con un solo color, casi vacío o con demasiadas zonas, y sugerir otro recorte o tamaño.

La herramienta de computador genera además `revision.html`, con original, versión numerada y resultado lado a lado.

---

## 5. Modelo de datos

### Dibujo (`public/dibujos/<id>.json`)

| Campo | Tipo | Notas |
|---|---|---|
| `id` | texto | Único, minúsculas y guiones |
| `version` | entero | Sube si cambian las filas o la paleta |
| `titulo` | texto | Para el adulto y accesibilidad |
| `tema` | texto | `dinosaurios`, `animales`… |
| `dificultad` | `facil` \| `medio` \| `dificil` | |
| `ancho`, `alto` | entero | |
| `paleta` | lista de `#RRGGBB` | Posición 0 = número 1; máximo 24 |
| `filas` | lista de textos | `.` = vacío; `1`–`9` = colores 1–9; `a`–`o` = colores 10–24. En pantalla siempre se muestra el número, nunca la letra |
| `credito` | objeto | `autor`, `licencia`, `url` |

Ejemplo válido, útil como primer dibujo y dato de prueba:

```json
{
  "id": "dino-verde",
  "version": 1,
  "titulo": "Dinosaurio verde",
  "tema": "dinosaurios",
  "dificultad": "facil",
  "ancho": 12,
  "alto": 12,
  "paleta": ["#4CAF50", "#C5E1A5", "#263238", "#FF9800", "#2E7D32"],
  "filas": [
    ".....111111.",
    "....41111311",
    "....41111111",
    "...411112222",
    "...41111....",
    "..41111221..",
    "1.411112211.",
    "1411111221..",
    "1111111221..",
    ".11111111...",
    "..111..11...",
    "..555..555.."
  ],
  "credito": { "autor": "color-number", "licencia": "MIT", "url": "" }
}
```

### Progreso (IndexedDB)

| Campo | Tipo | Notas |
|---|---|---|
| `dibujoId` | texto | Clave |
| `version` | entero | Versión del dibujo al empezar |
| `pintadas` | `Uint8Array` | Una posición por casilla: 0 o 1 |
| `completado` | booleano | |
| `actualizado` | fecha ISO | Para ordenar la galería |

Otros almacenes: `ajustes` (sonido y tema de colores) y `dibujosPropios` (mismo formato de dibujo, creados desde imágenes; la imagen original no se guarda).

**Respaldo:** un archivo JSON con versión de formato, progreso, ajustes y dibujos propios. Exportar con `navigator.share` si admite archivos; si no, por descarga. Al importar, validar todo antes de escribir y pedir confirmación.

---

## 6. Reglas y validaciones

| Regla | Caso límite | Resultado esperado |
|---|---|---|
| Los números se ven siempre | Dibujo de 48 casillas completo en un iPhone | Toda casilla pendiente tiene su número, propio o compartido con sus vecinas |
| Los terminados van al final | Se termina un dibujo / se reinicia | Pasa al último lugar / vuelve a su sitio |
| La zona de adultos abre con un toque | Suma mal resuelta | No entra |
| Se pinta si el número coincide y está pendiente | Casilla ya pintada | No cambia nada, sin error |
| Las casillas vacías no se pintan | Toque en `.` o fuera de la cuadrícula | Se ignora |
| Completo = todas las casillas no vacías pintadas | Falta exactamente 1 | No celebra todavía |
| El número distinto no detiene el trazo | El dedo cruza de un 3 a un 2 y vuelve a un 3 | Pinta ambos 3; el 2 queda igual |
| El pincel alcanza casillas correctas cercanas | A 12 px exactos del borde | La pinta; a 13 px, no |
| La guía aparece por inactividad | A los 6 s exactos | Brillan las pendientes; pintar una casilla reinicia la cuenta |
| El anillo muestra el avance de su número | Falta exactamente 1 casilla | Anillo casi lleno, con un hueco siempre visible; el botón sigue |
| El botón desaparece al completar su número | Se pinta la última casilla | Anillo cerrado, animación y botón fuera; ningún número queda elegido |
| Al reabrir se conserva el avance | Números ya completos | Sus botones no aparecen; los demás muestran su anillo como estaba |
| Un dedo nunca mueve la pantalla | Arrastre desde el fondo, la paleta o el borde del dibujo | Todo queda quieto; solo pinta si cruza casillas correctas |
| El juego siempre está en vertical | Acostado a la izquierda / a la derecha / ventana ancha de computador | Se compensa el giro hacia cada lado; en computador no se gira, pero conserva la distribución vertical |
| Dos dedos no sacan el dibujo de la vista | Alejar o mover más allá del límite | Se detiene en el límite; el dibujo sigue visible |
| Tras el zoom no se pinta por accidente | Se levanta uno de los dos dedos | El dedo restante no pinta ni mueve hasta levantarse |
| Dos dedos no pintan | Entra un segundo dedo a mitad del trazo | Termina el trazo y empieza el zoom |
| La imagen debe ser legible | Archivo dañado o formato no admitido | Aviso claro al adulto; no se crea nada |
| Los colores no pasan del máximo del nivel | Fácil: 1 y 10 / 11 | 1 y 10 se aceptan; 11 no. Igual en medio (hasta 18) y difícil (hasta 24) |
| La imagen tiene pocos colores | Menos que el mínimo del nivel (5/9/12) | Queda con los colores reales de la imagen, sin inventar tonos ni avisar |
| La paleta respeta el máximo | 24 colores / 25 colores | 24 se acepta; 25 se rechaza con mensaje claro |
| La ayuda muestra pendientes del número elegido | Número ya completo | Brilla un botón pendiente |
| El arrastre pinta lo que cruza | Movimiento rápido entre eventos | Interpolar la línea; no dejar huecos |
| Las filas coinciden con `ancho` y `alto` | Una fila con un carácter menos | La compilación falla con mensaje claro |
| Progreso compatible con la versión | Versión distinta | Reinicia solo ese dibujo |
| Guardado disponible | IndexedDB falla o está lleno | Se sigue jugando y se avisa en zona de adultos |
| Respaldo válido | Archivo dañado o ajeno | Se rechaza y no se modifica nada |

---

## 7. Procesos repetitivos

- **Pintado:** acumular cambios y redibujar una vez por `requestAnimationFrame`.
- **Trazo:** por cada punto interpolado, revisar las casillas al alcance del pincel y pintar las correctas.
- **Guardado:** al levantar el dedo y al pasar a segundo plano (`visibilitychange`).
- **Conversión:** si una imagen falla, informar y continuar con la siguiente.
- **Zonas contiguas** (solo en el convertidor, 4 vecinos): recorrido con cola, no recursivo.

## 8. Funciones principales

```ts
leerDibujo(json: unknown): Dibujo            // valida o lanza un error descriptivo
pintarCasilla(estado, x, y, numero): Resultado // 'pintada' | 'otroNumero' | 'ignorada'
pintarTrazo(estado, desde, hasta, numero, radio): number[] // casillas recien pintadas
obtenerZona(dibujo, x, y): number[]
buscarPendientes(estado, numero): number[]
contarPendientes(estado): Map<number, number>
calcularAvance(estado, numero): number       // de 0 a 1, para el anillo del boton
estaCompleto(estado): boolean
guardarProgreso(estado): Promise<void>
convertirImagen(pixeles: PixelesRGBA, opciones: OpcionesConversion): Dibujo
exportarRespaldo(): Promise<Blob>
importarRespaldo(archivo: File): Promise<Resumen>
```

---

## 9. Hitos

| Hito | Contenido | Se aprueba cuando |
|---|---|---|
| 1. Esqueleto ✅ | Vite, TypeScript, pruebas y despliegue mínimo | Abre desde la URL de Pages en el celular |
| 2. Pintar arrastrando 🔎 | `dino-verde`, números en botones y casillas, anillo de avance, pantalla fija, zoom con dos dedos, trazo continuo, ayuda y guía visual | Se completa el dibujo arrastrando el dedo, sin huecos ni retraso y sin que la pantalla se mueva |
| 3. Guardar 🔎 | Progreso, galería, PWA sin conexión | Sobrevive a cierre y modo avión |
| 4. Convertir imágenes 🔎 | Convertidor, vista previa y retoque en zona de adultos | Un dinosaurio de internet queda jugable en menos de 1 minuto |
| 5. Contenido y respaldo 🔎 | 24 dibujos, créditos, exportar e importar | David aprueba la revisión y restaura un respaldo |
| 6. Pulir 🔎 | Celebración, accesibilidad, README | El niño juega 10 minutos sin ayuda |

🔎 = desarrollado y probado en Chrome; falta que David lo apruebe en un iPhone o iPad.

Después del hito 3 conviene probarlo con el niño. Lo que haga ahí pesa más que este plan.

## 10. Pruebas — 296/296 superadas (208 de lógica y 88 en navegador)

- Una prueba normal, una de límite y una inválida por cada regla de la sección 6.
- Validación automática de todos los JSON en cada despliegue.
- Convertidor: tres imágenes de prueba con licencia libre (figura plana, pixel art y fondo de color); el resultado debe ser válido y repetible.
- Trazo: lento, muy rápido, cruzando varios números y saliendo del dibujo para volver a entrar.
- Playwright: abrir, pintar arrastrando, recargar, continuar, completar.
- Playwright sin conexión y verificando cero peticiones externas.
- Prueba manual en el dispositivo real: instalación, gestos, sonido y rotación.

## 11. Entrega y mantenimiento

- **URL:** `https://arqui2709.github.io/color-number/`
- **Versión:** etiquetas `v0.x` y `CHANGELOG.md`.
- **README:** qué es, instalación en iOS y Android, correr en local, agregar un dibujo, licencias.
- **Consejo para el adulto:** en iPhone o iPad, *Acceso guiado* evita que el niño salga de la app.
- **Respaldo:** exportar antes de cambiar de dispositivo o borrar la app.
- **Revisión:** dos veces al año, dependencias y prueba en la versión actual de iOS.

---

## Registro de decisiones

- 2026-12-21 — PWA en GitHub Pages, código abierto, progreso local — requisitos de David.
- 2026-12-21 — Sin framework de interfaz — *propuesta*: pocas pantallas y carga ligera.
- 2026-12-21 — Dibujos como JSON de texto — *propuesta*: fáciles de crear, revisar y versionar.
- 2026-12-21 — Nombre `color-number`; iPhone y iPad; temas aprobados — David.
- 2026-12-21 — El juego ayuda a reconocer números, solo en pantalla y sin voz — David.
- 2026-12-21 — Se pinta arrastrando el dedo; solo cambian las casillas del número elegido — David. Reemplaza el toque que rellenaba zonas completas.
- 2026-12-21 — Anillo de avance alrededor de cada número; al completarse, el botón desaparece — David.
- 2026-12-21 — En el lienzo la pantalla queda fija; solo dos dedos mueven o amplían el dibujo — David.
- 2026-12-21 — Convertir imágenes a pixel art numerado — David. Dentro de la app y sin buscador integrado — *propuesta*.
- 2026-12-21 — Dibujos incluidos solo con licencia libre — *propuesta*.
- 2026-12-21 — Máximo de colores duplicado: de 12 a 24, y el tope de cada nivel al doble — David.
- 2026-12-21 — Mínimo de colores por nivel: 5, 9 y 12 — David.
- 2026-12-21 — No usar bibliotecas de emojis como fuente de dibujos — David.
- 2026-12-21 — Niveles 1–3 aprobados, con un solo jugador y zona de adultos por presión de 3 segundos y suma — David.
- 2026-12-21 — Publicar en `main` y activar GitHub Pages con GitHub Actions — David.
- 2026-12-21 — Paleta de la interfaz tomada del dinosaurio del ícono — David. Usos de cada color — *propuesta*.
- 2026-12-21 — Hito 1 cerrado: la app abre desde Pages en el celular — David.
- 2026-12-21 — El icono es un T-Rex a medio pintar — David.
- 2026-12-21 — Elegir un número también reinicia los 6 s de la guía, para dar tiempo de buscarlo — *propuesta*.
- 2026-12-21 — Un dedo apoyado en los botones no cuenta como segundo dedo — *propuesta*: así se puede pintar sosteniendo el iPad.
- 2026-12-21 — Tipografía Nunito incluida en la app (licencia OFL) — *propuesta*.
- 2026-12-21 — El juego se mantiene siempre en vertical — David. Contragirar la app en vez de mostrar un aviso de "gira el dispositivo" — *propuesta*: no interrumpe al niño.
- 2026-12-21 — Desarrollar los hitos 3 a 6 en paralelo y publicarlos juntos, sin pausa entre hitos — David.
- 2026-12-21 — Los 23 dibujos nuevos, aprobados para publicar — David.
- 2026-12-21 — Restaurar un respaldo combina en vez de reemplazar: de cada dibujo queda el avance más completo — *propuesta*: así no se pierde nada.
- 2026-12-21 — La conversión de imágenes corre en un Web Worker — *propuesta*: la pantalla no se congela.
- 2026-12-21 — La zona de adultos abre con un toque y la suma, sin espera — David. Reemplaza la presión de 3 segundos.
- 2026-12-21 — Los dibujos terminados pasan al final de la galería — David.
- 2026-12-21 — Los números se ven siempre y los grises muestran la figura — David. Un número compartido por bloques y contorno entre números distintos — *propuesta*.
- 2026-12-21 — Paleta «Cielo» para la interfaz, elegida entre tres alternativas — David. Reemplaza la del dinosaurio.
- 2026-12-21 — Convertidor más fiel a la imagen: contornos continuos, simetría y colores reales antes que inventados — David pidió la mejora; la técnica, *propuesta*.
- 2026-12-21 — Tres temas de colores a elegir en la zona de adultos: Cielo, Selva y Arcoíris — David.
- 2026-12-21 — Números del mismo tamaño en todo el dibujo; gris un poco más oscuro que su casilla y más oscuro al elegir su color; cuadrícula de un solo tono sin contorno entre números — David. Una cifra nunca se estrecha: un trozo donde no cabe queda sin número hasta ampliar — *propuesta*.
- 2026-12-21 — No pasar el convertidor a Python (servidor o Pyodide): las bibliotecas tal cual dan más casillas sueltas, y Pyodide pesa decenas de MB. Se portan a TypeScript solo las técnicas que mejoran fotos — David pidió validar; la ruta, *propuesta*.
- 2026-12-21 — Al elegir un color, las casillas de los demás colores y sus números se apagan hacia el blanco; las del color elegido conservan su gris y su número va en negro (variante D, elegida entre cuatro en capturas de iPhone) — David.
- 2026-12-21 — Difícil: convertidor por regiones (zonas de color parejo antes de la cuadrícula) con contornos oscuros continuos y cuadrícula de lado máximo 64 — David, entre variantes probadas con su imagen. Se porta a TypeScript sin dependencias; Python solo como laboratorio — *propuesta* aprobada.
- 2026-12-21 — Distancia mínima entre colores de la paleta (ΔE2000) en todos los niveles, para que no haya colores casi iguales — David.
- 2026-12-21 — Se reemplaza la variante D por la A: números del color elegido en negro y Nunito 900, los demás aclarados, fondos sin cambios. Tocar de nuevo el color elegido lo deselecciona — David.
