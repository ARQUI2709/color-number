import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runnerImport } from 'vite';
import { leerPng } from './png.mjs';
import { crearRevision } from './revision.mjs';

const AYUDA = `Convierte imágenes PNG en dibujos para pintar.

Uso: node herramientas/convertir.mjs <archivo.png | carpeta>... [opciones]

  --nivel facil|medio|dificil   Tamaño del dibujo (facil)
  --salida <carpeta>            Dónde guardar (revision/, que no se publica)
  --tema <texto>                Tema de los dibujos (varios)
  --autor, --licencia, --url    Crédito de las imágenes
  --conservar-fondo             No quitar el fondo
  --quitar-fondo                Quitarlo también en fotos (sin estas dos, se quita salvo en fotos)`;

const raiz = fileURLToPath(new URL('..', import.meta.url));

/** Vite carga el mismo TypeScript de la app: Node solo no resuelve imports sin extension. */
async function cargar(modulo) {
  const ruta = join(raiz, 'src/logica', modulo);
  const { module } = await runnerImport(ruta, { root: raiz, configFile: false, logLevel: 'error' });
  return module;
}

function buscarImagenes(ruta) {
  if (!statSync(ruta).isDirectory()) return [ruta];
  return readdirSync(ruta)
    .filter((nombre) => /\.(png|jpe?g|webp|gif)$/i.test(nombre))
    .sort()
    .map((nombre) => join(ruta, nombre));
}

function crearId(nombre, usados) {
  const base =
    nombre
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'dibujo';
  let id = base;
  for (let n = 2; usados.has(id); n++) id = `${base}-${n}`;
  usados.add(id);
  return id;
}

async function principal() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      nivel: { type: 'string', default: 'facil' },
      salida: { type: 'string', default: join(raiz, 'revision') },
      tema: { type: 'string', default: 'varios' },
      autor: { type: 'string', default: '' },
      licencia: { type: 'string', default: 'sin registrar' },
      url: { type: 'string', default: '' },
      'conservar-fondo': { type: 'boolean', default: false },
      'quitar-fondo': { type: 'boolean', default: false },
      ayuda: { type: 'boolean', default: false },
    },
  });
  if (values.ayuda || positionals.length === 0) {
    console.log(AYUDA);
    return values.ayuda;
  }
  if (!['facil', 'medio', 'dificil'].includes(values.nivel)) {
    throw new Error(`Nivel desconocido "${values.nivel}": usa facil, medio o dificil.`);
  }

  const { convertirImagen } = await cargar('convertir.ts');
  const { caracterANumero } = await cargar('numeros.ts');
  const salida = resolve(values.salida);
  mkdirSync(salida, { recursive: true });
  const usados = new Set();
  const resultados = [];
  const fallar = (nombre, causa) => {
    resultados.push({ nombre, error: causa.message });
    console.error(`✗ ${nombre}: ${causa.message}`);
  };
  const convertir = (ruta) => {
    const nombre = basename(ruta);
    try {
      if (extname(ruta).toLowerCase() !== '.png') {
        throw new Error('Aquí solo se admiten PNG; guarda la imagen en ese formato.');
      }
      const original = readFileSync(ruta);
      const titulo = basename(ruta, extname(ruta));
      const id = crearId(titulo, usados);
      const { dibujo, avisos } = convertirImagen(leerPng(original), {
        id,
        titulo,
        tema: values.tema,
        dificultad: values.nivel,
        credito: { autor: values.autor, licencia: values.licencia, url: values.url },
        quitarFondo: values['conservar-fondo'] ? false : values['quitar-fondo'] || undefined,
      });
      writeFileSync(join(salida, `${id}.json`), `${JSON.stringify(dibujo, null, 2)}\n`);
      resultados.push({ nombre, original, dibujo, avisos });
      console.log(`✓ ${nombre}: ${dibujo.ancho}×${dibujo.alto}, ${dibujo.paleta.length} colores`);
      for (const aviso of avisos) console.log(`  Aviso: ${aviso}`);
    } catch (causa) {
      fallar(nombre, causa);
    }
  };
  for (const entrada of positionals) {
    try {
      buscarImagenes(entrada).forEach(convertir);
    } catch (causa) {
      fallar(entrada, causa);
    }
  }
  const revision = join(salida, 'revision.html');
  writeFileSync(revision, crearRevision(resultados, caracterANumero));
  const buenas = resultados.filter(({ error }) => !error).length;
  console.log(`${buenas} de ${resultados.length} convertidas. Revisión: ${revision}`);
  return buenas > 0 && buenas === resultados.length;
}

try {
  process.exitCode = (await principal()) ? 0 : 1;
} catch (causa) {
  console.error(causa.message);
  process.exitCode = 1;
}
