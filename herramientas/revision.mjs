const ENTIDADES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escapar = (texto) => String(texto).replace(/[&<>"]/g, (c) => ENTIDADES[c]);

function dibujarSvg(dibujo, numerado, caracterANumero) {
  const casillas = dibujo.filas.flatMap((fila, y) =>
    [...fila].map((caracter, x) => {
      const numero = caracterANumero(caracter);
      if (numero === 0) return '';
      const estilo = numerado
        ? 'fill="#fff" stroke="#989a9c" stroke-width=".05"'
        : `fill="${dibujo.paleta[numero - 1]}"`;
      const texto = numerado ? `<text x="${x + 0.5}" y="${y + 0.7}">${numero}</text>` : '';
      return `<rect x="${x}" y="${y}" width="1.01" height="1.01" ${estilo}/>${texto}`;
    }),
  );
  const caja = `-.1 -.1 ${dibujo.ancho + 0.2} ${dibujo.alto + 0.2}`;
  return `<svg viewBox="${caja}">${casillas.join('')}</svg>`;
}

function crearSeccion({ nombre, original, dibujo, avisos, error }, caracterANumero) {
  const titulo = `<h2>${escapar(nombre)}</h2>`;
  if (error) {
    return `<section>${titulo}<p class="error">No se convirtió: ${escapar(error)}</p></section>`;
  }
  const { dificultad, ancho, alto, paleta, credito } = dibujo;
  const muestras = paleta.map((c, i) => `<li><i style="background:${c}"></i>${i + 1}</li>`);
  return `<section>${titulo}
<p>${dificultad} · ${ancho}×${alto} · ${paleta.length} colores · licencia: ${escapar(credito.licencia)}</p>
${avisos.map((aviso) => `<p class="aviso">${escapar(aviso)}</p>`).join('')}
<div>
<figure><img src="data:image/png;base64,${original.toString('base64')}" alt=""><figcaption>Original</figcaption></figure>
<figure>${dibujarSvg(dibujo, true, caracterANumero)}<figcaption>Numerado</figcaption></figure>
<figure>${dibujarSvg(dibujo, false, caracterANumero)}<figcaption>Resultado</figcaption></figure>
</div>
<ul>${muestras.join('')}</ul></section>`;
}

export function crearRevision(resultados, caracterANumero) {
  return `<!doctype html>
<html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Revisión de dibujos</title>
<style>
body{font-family:system-ui,sans-serif;background:#fff8e7;color:#123c36;margin:2rem}
section{border-top:2px solid #1f5a4f;padding:1rem 0}
div{display:grid;grid-template-columns:repeat(3,1fr);gap:1rem}
figure{margin:0}img,svg{width:100%;height:60vh;object-fit:contain}
figcaption{text-align:center}text{font-size:.55px;text-anchor:middle;fill:#123c36}
ul{display:flex;flex-wrap:wrap;gap:.75rem;list-style:none;padding:0}
i{display:inline-block;width:1.5rem;height:1.5rem;border:1px solid;vertical-align:middle;margin-right:.3rem}
.aviso{color:#9a4a10}.error{color:#a02020}
</style>
<h1>Revisión de dibujos</h1>
${resultados.map((resultado) => crearSeccion(resultado, caracterANumero)).join('\n')}
</html>
`;
}
