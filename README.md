# color-number

Juego de colorear por números para niños en edad preescolar: eligen un dibujo, eligen un número y arrastran el dedo. Sin publicidad, sin compras, sin cuentas y sin conexión después de la primera carga.

**Jugar:** <https://arqui2709.github.io/color-number/>

## Instalar

Instálala **antes** de empezar a jugar: la app instalada guarda su avance aparte del navegador.

- **iPhone o iPad:** abre el enlace en Safari, toca Compartir y luego «Añadir a pantalla de inicio».
- **Android:** abre el enlace en Chrome y elige «Instalar app» en el menú.

Para que el niño no salga del juego en iPhone o iPad, activa Acceso guiado en Ajustes › Accesibilidad.

## Zona de adultos

En la galería, toca el engranaje y resuelve la suma. Ahí puedes crear dibujos desde una imagen, guardar o restaurar un respaldo, reiniciar dibujos, cambiar los colores de la app y apagar el sonido. Las imágenes no salen del dispositivo.

Guarda un respaldo antes de cambiar de dispositivo o borrar la app.

## Correr en local

Requiere Node 22 y pnpm.

```sh
pnpm install
pnpm dev      # desarrollo
pnpm test     # pruebas de la lógica
pnpm test:navegador  # recorrido completo; usa el Chrome instalado
pnpm build    # compila en dist/
```

Cada push a `main` ejecuta las pruebas y publica.

## Agregar un dibujo

1. Crea `public/dibujos/<id>.json` con el formato de [docs/PLAN.md](docs/PLAN.md), sección 5, a mano o con `herramientas/convertir.mjs`.
2. Agrega el `id` a `public/dibujos/catalogo.json`, en el orden en que debe aparecer.
3. Registra el origen y la licencia en [CREDITOS.md](CREDITOS.md). Usa solo imágenes con licencia libre.
4. Ejecuta `pnpm test`, que valida todos los dibujos.

Si cambias las filas o la paleta de un dibujo publicado, sube su `version`: el avance guardado de ese dibujo se reinicia.

## Licencia

[MIT](LICENSE). Los recursos de terceros están en [CREDITOS.md](CREDITOS.md). Los cambios de cada versión, en [CHANGELOG.md](CHANGELOG.md).
