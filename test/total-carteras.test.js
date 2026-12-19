// Koberlet Android - Copyright 2026 DNNS.es (Oberluss)
// SPDX-License-Identifier: Apache-2.0

// EL TOTAL DE TODAS LAS CARTERAS. Lo que vigila esto:
//
//   1. QUE SUME BIEN lo que se puede valorar: KDA al precio del KDA, los pegados al dólar
//      a un dólar (pasado a la moneda elegida) y el ETH a su propio precio.
//   2. QUE NO SE INVENTE NADA. Una cartera cuyo nodo no contesta NO entra como cero -eso
//      diría «no tienes nada» de algo que sí tienes- y queda contada en `faltan`.
//   3. QUE UNA CARTERA NO SE LLEVE A LAS DEMÁS. Si una revienta, el resto se suma igual.
//   4. QUE AVISE CUANDO FALTA ALGO: un token sin precio no suma y marca la cartera como
//      incompleta, porque el pie del Panel tiene que decirlo.

import { test } from 'node:test';
import assert from 'node:assert/strict';

const almacen = new Map();
globalThis.localStorage = {
    getItem: (k) => (almacen.has(k) ? almacen.get(k) : null),
    setItem: (k, v) => almacen.set(k, String(v)),
    removeItem: (k) => almacen.delete(k),
};

const { valorDeCartera, totalDeTodas } = await import('../src/total-carteras.js');

// 1 KDA = 0,50 $ = 0,40 € (así el cambio dólar→euro es 0,8) y 1 ETH = 2.000 €.
const PRECIO = { unidad: 0.4, usd: 0.5, eth: { unidad: 2000 } };
const RED = { nodo: 'https://nodo.prueba', networkId: 'mainnet01' };

const grupo = (id, cuentas) => ({ id, nombre: id, cuentas });
const kdaOk = (total) => async () => ({ total, porChain: {}, fallos: [], consultadas: 20 });
const kdaMudo = async () => ({ total: 0, porChain: {}, fallos: new Array(20).fill({}), consultadas: 20 });
const sinTokens = async () => [];
const base = { red: RED, chains: [0, 1, 2], tokens: [], precio: PRECIO, leerTokens: sinTokens, saldosEvm: async () => [] };

test('una cartera de Kadena vale sus KDA al precio del KDA', async () => {
    const r = await valorDeCartera(grupo('c1', [{ tipo: 'kda', cuenta: 'k:aa' }]), { ...base, leerKda: kdaOk(100) });
    assert.equal(r.fiat, 40);          // 100 KDA × 0,40 €
    assert.equal(r.completo, true);
});

test('los tokens pegados al dólar se cuentan en la moneda elegida', async () => {
    const r = await valorDeCartera(grupo('c1', [{ tipo: 'kda', cuenta: 'k:aa' }]), {
        ...base, leerKda: kdaOk(0),
        leerTokens: async () => [{ simbolo: 'kb-USDC', cantidad: 10 }],
    });
    assert.equal(r.fiat, 8);           // 10 $ × 0,8
});

test('un token sin precio no suma y deja la cartera marcada como incompleta', async () => {
    const r = await valorDeCartera(grupo('c1', [{ tipo: 'kda', cuenta: 'k:aa' }]), {
        ...base, leerKda: kdaOk(100),
        leerTokens: async () => [{ simbolo: 'PCO', cantidad: 5000 }],
    });
    assert.equal(r.fiat, 40);          // solo el KDA
    assert.equal(r.completo, false);
});

test('una cartera de Ethereum suma el ETH y sus estables', async () => {
    const r = await valorDeCartera(grupo('c2', [{ tipo: 'evm', cuenta: '0x' + 'a'.repeat(40) }]), {
        ...base, leerKda: kdaOk(0),
        saldosEvm: async () => [{ simbolo: 'ETH', saldo: 0.5 }, { simbolo: 'USDC', saldo: 100 }],
    });
    assert.equal(r.fiat, 1080);        // 0,5 × 2.000 + 100 $ × 0,8
});

test('si NINGUNA chain contesta, la cartera no vale cero: vale «no se sabe»', async () => {
    const r = await valorDeCartera(grupo('c1', [{ tipo: 'kda', cuenta: 'k:aa' }]), { ...base, leerKda: kdaMudo });
    assert.equal(r.fiat, null);
    assert.equal(r.completo, false);
});

test('una cartera que revienta no se lleva por delante a las demás', async () => {
    let n = 0;
    const leerKda = async (cuenta) => {
        n += 1;
        if (cuenta === 'k:mala') throw new Error('el nodo no contesta');
        return { total: 50, porChain: {}, fallos: [], consultadas: 20 };
    };
    const r = await totalDeTodas([
        grupo('buena1', [{ tipo: 'kda', cuenta: 'k:aa' }]),
        grupo('mala', [{ tipo: 'kda', cuenta: 'k:mala' }]),
        grupo('buena2', [{ tipo: 'kda', cuenta: 'k:bb' }]),
    ], { ...base, leerKda });
    assert.equal(n, 3);
    assert.equal(r.fiat, 40);          // 50 + 50 KDA × 0,40 €
    assert.equal(r.faltan, 1);
    assert.equal(r.carteras.length, 3);
});

test('el total se va dando según llega, no solo al final', async () => {
    const pasos = [];
    await totalDeTodas([
        grupo('c1', [{ tipo: 'kda', cuenta: 'k:aa' }]),
        grupo('c2', [{ tipo: 'kda', cuenta: 'k:bb' }]),
    ], { ...base, leerKda: kdaOk(100), alPaso: (p) => pasos.push([p.hechas, p.fiat]) });
    assert.deepEqual(pasos, [[1, 40], [2, 80]]);
});

test('un Map de grupos vale igual que una lista (es lo que da agrupaCarteras)', async () => {
    const m = new Map([['c1', grupo('c1', [{ tipo: 'kda', cuenta: 'k:aa' }])]]);
    const r = await totalDeTodas(m, { ...base, leerKda: kdaOk(10) });
    assert.equal(r.fiat, 4);
});
