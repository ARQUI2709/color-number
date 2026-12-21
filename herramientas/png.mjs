import { inflateSync } from 'node:zlib';

const FIRMA = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CANALES = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function quitarFiltro(tipo, valor, a, b, c) {
  if (tipo === 0) return valor;
  if (tipo === 1) return valor + a;
  if (tipo === 2) return valor + b;
  if (tipo === 3) return valor + ((a + b) >> 1);
  if (tipo !== 4) throw new Error('PNG dañado: filtro desconocido');
  const p = a + b - c;
  const [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
  return valor + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
}

/** Decodifica un PNG sin entrelazar a pixeles RGBA de 8 bits. */
export function leerPng(archivo) {
  if (!archivo.subarray(0, 8).equals(FIRMA)) throw new Error('El archivo no es un PNG.');
  let cabecera = null;
  let colores = null;
  let transparencia = null;
  const partes = [];
  for (let i = 8; i + 8 <= archivo.length;) {
    const largo = archivo.readUInt32BE(i);
    const tipo = archivo.toString('latin1', i + 4, i + 8);
    const datos = archivo.subarray(i + 8, i + 8 + largo);
    if (datos.length < largo) throw new Error('PNG incompleto.');
    if (tipo === 'IHDR') cabecera = datos;
    else if (tipo === 'PLTE') colores = datos;
    else if (tipo === 'tRNS') transparencia = datos;
    else if (tipo === 'IDAT') partes.push(datos);
    i += largo + 12;
  }
  if (!cabecera || partes.length === 0) throw new Error('PNG incompleto.');

  const ancho = cabecera.readUInt32BE(0);
  const alto = cabecera.readUInt32BE(4);
  const [bits, tipo, , , entrelazado] = cabecera.subarray(8);
  const canales = CANALES[tipo];
  if (!canales || (tipo === 3 && !colores)) throw new Error('PNG dañado: color no válido.');
  if (entrelazado) throw new Error('PNG entrelazado: guárdalo de nuevo sin entrelazar.');

  const porFila = Math.ceil((ancho * canales * bits) / 8);
  const porPixel = Math.max(1, (canales * bits) / 8);
  const crudo = inflateSync(Buffer.concat(partes));
  if (crudo.length < (porFila + 1) * alto) throw new Error('PNG incompleto.');

  const maximo = 2 ** bits - 1;
  const datos = new Uint8ClampedArray(ancho * alto * 4);
  let anterior = new Uint8Array(porFila);
  for (let y = 0; y < alto; y++) {
    const inicio = y * (porFila + 1);
    const fila = new Uint8Array(porFila);
    for (let i = 0; i < porFila; i++) {
      const a = i >= porPixel ? fila[i - porPixel] : 0;
      const c = i >= porPixel ? anterior[i - porPixel] : 0;
      fila[i] = quitarFiltro(crudo[inicio], crudo[inicio + 1 + i], a, anterior[i], c);
    }
    const muestra = (n) => {
      if (bits === 8) return fila[n];
      if (bits === 16) return (fila[n * 2] << 8) | fila[n * 2 + 1];
      return (fila[(n * bits) >> 3] >> (8 - bits - ((n * bits) & 7))) & maximo;
    };
    for (let x = 0; x < ancho; x++) {
      const v = Array.from({ length: canales }, (_, c) => muestra(x * canales + c));
      let rgba;
      if (tipo === 3) {
        rgba = [...colores.subarray(v[0] * 3, v[0] * 3 + 3), transparencia?.[v[0]] ?? 255];
      } else {
        const oculto = transparencia && v.every((n, c) => n === transparencia.readUInt16BE(c * 2));
        const opaco = oculto ? 0 : 255;
        const n = v.map((valor) => (valor * 255) / maximo);
        if (tipo === 0) rgba = [n[0], n[0], n[0], opaco];
        else if (tipo === 2) rgba = [...n, opaco];
        else if (tipo === 4) rgba = [n[0], n[0], n[0], n[1]];
        else rgba = n;
      }
      datos.set(rgba, (y * ancho + x) * 4);
    }
    anterior = fila;
  }
  return { ancho, alto, datos };
}
