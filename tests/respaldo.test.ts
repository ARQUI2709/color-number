import { describe, expect, it } from 'vitest';
import type { Progreso } from '../src/datos/progreso';
import type { Respaldo } from '../src/datos/respaldo';
import {
  elegirProgreso,
  escribirRespaldo,
  interpretarRespaldo,
  sirvePara,
} from '../src/logica/respaldo';
import { dino } from './ayudas';

const propio = { ...dino(), id: 'propio-1', titulo: 'Dragón ñato' };

function progreso(dibujoId: string, casillas = 3, cambios: Partial<Progreso> = {}): Progreso {
  return {
    dibujoId,
    version: 1,
    pintadas: new Uint8Array(144).fill(1, 0, casillas),
    completado: false,
    actualizado: '2026-12-21T10:00:00.000Z',
    ...cambios,
  };
}

const respaldo = (): Respaldo => ({
  progreso: [progreso('dino-verde'), progreso('propio-1', 144, { completado: true })],
  ajustes: { sonido: false, tema: 'selva' },
  dibujosPropios: [propio],
});

/** Texto de un respaldo valido con algo cambiado. */
function alterado(cambiar: (json: any) => void): string {
  const json = JSON.parse(escribirRespaldo(respaldo()));
  cambiar(json);
  return JSON.stringify(json);
}

describe('respaldo', () => {
  it('lo que se exporta se recupera igual', () => {
    expect(interpretarRespaldo(escribirRespaldo(respaldo()))).toEqual(respaldo());
  });

  it('acepta un respaldo vacio', () => {
    const vacio: Respaldo = {
      progreso: [],
      ajustes: { sonido: true, tema: 'cielo' },
      dibujosPropios: [],
    };
    expect(interpretarRespaldo(escribirRespaldo(vacio))).toEqual(vacio);
  });

  it('acepta un respaldo anterior, sin tema', () => {
    const texto = alterado((j) => delete j.ajustes.tema);
    expect(interpretarRespaldo(texto).ajustes).toEqual({ sonido: false, tema: 'cielo' });
  });

  it('al exportar omite el progreso propio sin dibujo o de otra version', () => {
    const conRestos = respaldo();
    conRestos.progreso.push(progreso('propio-borrado'));
    conRestos.progreso[1]!.version = 2;
    const leido = interpretarRespaldo(escribirRespaldo(conRestos));
    expect(leido.progreso.map(({ dibujoId }) => dibujoId)).toEqual(['dino-verde']);
  });

  it.each<[string, string, RegExp]>([
    ['vacio', '', /dañado o no es un respaldo/],
    ['cortado', escribirRespaldo(respaldo()).slice(0, -20), /dañado o no es un respaldo/],
    ['JSON ajeno', '{"hola":1}', /no es un respaldo de color-number/],
    ['null', 'null', /no es un respaldo de color-number/],
    ['de un formato futuro', alterado((j) => (j.formato = 2)), /más nueva/],
    ['sin formato', alterado((j) => delete j.formato), /formato desconocido/],
    ['sin ajustes', alterado((j) => delete j.ajustes), /ajustes/],
    ['con sonido de otro tipo', alterado((j) => (j.ajustes.sonido = 'si')), /ajustes/],
    ['con un tema que no existe', alterado((j) => (j.ajustes.tema = 'otro')), /ajustes/],
    ['sin progreso', alterado((j) => delete j.progreso), /lista de progreso/],
    ['sin dibujos', alterado((j) => delete j.dibujosPropios), /lista de dibujos/],
    ['con una fila corta', alterado((j) => (j.dibujosPropios[0].filas[0] = '.')), /fila 1/],
    ['con id ajeno', alterado((j) => (j.dibujosPropios[0].id = 'dino')), /no es un dibujo propio/],
    ['con dibujos repetidos', alterado((j) => j.dibujosPropios.push(propio)), /repetidos/],
    ['con progreso repetido', alterado((j) => j.progreso.push(j.progreso[0])), /repetidos/],
    ['con progreso nulo', alterado((j) => (j.progreso[0] = null)), /no es un objeto/],
    ['con casillas raras', alterado((j) => (j.progreso[0].pintadas = '012')), /casillas/],
    ['con version cero', alterado((j) => (j.progreso[0].version = 0)), /versión/],
    ['con fecha rara', alterado((j) => (j.progreso[0].actualizado = 'ayer')), /fecha/],
    ['con progreso sin su dibujo', alterado((j) => (j.dibujosPropios = [])), /no corresponde/],
    [
      'con una casilla menos',
      alterado((j) => (j.progreso[1].pintadas = '1'.repeat(143))),
      /no corresponde/,
    ],
  ])('rechaza un archivo %s', (_, texto, mensaje) => {
    expect(() => interpretarRespaldo(texto)).toThrow(mensaje);
  });
});

describe('sirvePara', () => {
  it('exige la misma version y el mismo tamano', () => {
    const corto = { ...progreso('dino-verde'), pintadas: new Uint8Array(143) };
    expect(sirvePara(progreso('dino-verde'), dino())).toBe(true);
    expect(sirvePara(progreso('dino-verde', 3, { version: 2 }), dino())).toBe(false);
    expect(sirvePara(corto, dino())).toBe(false);
  });
});

describe('elegirProgreso', () => {
  it('prefiere version, luego casillas y luego fecha', () => {
    const base = progreso('dino-verde', 5);
    const nueva = progreso('dino-verde', 1, { version: 2 });
    const avanzado = progreso('dino-verde', 6, { actualizado: '2025-01-01T00:00:00.000Z' });
    const reciente = progreso('dino-verde', 5, { actualizado: '2026-12-22T00:00:00.000Z' });
    for (const mejor of [nueva, avanzado, reciente]) {
      expect(elegirProgreso(base, mejor)).toBe(mejor);
      expect(elegirProgreso(mejor, base)).toBe(mejor);
    }
  });
});
