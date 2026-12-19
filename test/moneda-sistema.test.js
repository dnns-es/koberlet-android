// Koberlet Android - Copyright 2026 DNNS.es (Oberluss)
// SPDX-License-Identifier: Apache-2.0

// LA MONEDA DE FÁBRICA ES LA DEL APARATO (19-12-2026).
//
// Hasta ahora se arrancaba siempre en euros, que es la moneda de quien escribe esto. A un
// inglés o a un americano le salía el total en una moneda que no es la suya hasta que lo
// descubría en Ajustes, y un total en otra moneda no se lee como un error: se lee como una
// cifra, y se toman decisiones con ella. Esto comprueba que la región del sistema elige
// bien entre las cuatro que hay, y que lo guardado en Ajustes sigue mandando por encima.

import { test } from 'node:test';
import assert from 'node:assert/strict';

const almacen = new Map();
globalThis.localStorage = {
    getItem: (k) => (almacen.has(k) ? almacen.get(k) : null),
    setItem: (k, v) => almacen.set(k, String(v)),
    removeItem: (k) => almacen.delete(k),
};

// El `navigator` de Node no trae idioma; se pone uno de mentira que sí.
let IDIOMA = 'es-ES';
Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    get: () => ({ language: IDIOMA, languages: [IDIOMA] }),
});

const { monedaDelSistema, monedaElegida, fijarMoneda } = await import('../src/moneda.js');

const conIdioma = (l) => { IDIOMA = l; return monedaDelSistema(); };

test('la región del sistema elige la moneda', () => {
    assert.equal(conIdioma('es-ES'), 'eur');
    assert.equal(conIdioma('pt-PT'), 'eur');
    assert.equal(conIdioma('en-GB'), 'gbp');
    assert.equal(conIdioma('de-CH'), 'chf');
    assert.equal(conIdioma('en-US'), 'usd');
    assert.equal(conIdioma('es-AR'), 'usd');   // fuera de Europa, el dólar
});

test('un idioma sin región no revienta', () => {
    assert.equal(conIdioma('en'), 'usd');
    assert.equal(conIdioma('es'), 'eur');
    assert.ok(['eur', 'usd', 'gbp', 'chf'].includes(conIdioma('')));
});

test('sin nada guardado se usa la del aparato', () => {
    almacen.clear();
    IDIOMA = 'en-GB';
    assert.equal(monedaElegida(), 'gbp');
});

test('lo elegido en Ajustes manda por encima del aparato', () => {
    almacen.clear();
    IDIOMA = 'en-GB';
    fijarMoneda('usd');
    assert.equal(monedaElegida(), 'usd');
});
