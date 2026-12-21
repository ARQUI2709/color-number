const sinFormato = (celda: string): string =>
  celda
    .trim()
    .replace(/\[([^\]]*)\]\(([^)]*)\)/g, (_, texto: string, url: string) =>
      texto === url ? url : `${texto} (${url})`,
    )
    .replace(/[`*]/g, '');

/**
 * Filas de las tablas de CREDITOS.md como texto plano, sin encabezados. Los enlaces quedan
 * escritos y no se pueden tocar: nada saca de la app.
 */
export function leerCreditos(markdown: string): string[][] {
  const lineas = markdown.split(/\r?\n/);
  const esSeparador = (linea: string | undefined): boolean => /^\s*\|[\s:|-]+$/.test(linea ?? '');
  return lineas
    .filter(
      (linea, i) => /^\s*\|/.test(linea) && !esSeparador(linea) && !esSeparador(lineas[i + 1]),
    )
    .map((linea) =>
      linea
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map(sinFormato),
    );
}
