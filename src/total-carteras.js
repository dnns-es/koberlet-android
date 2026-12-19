// Koberlet Android - Copyright 2026 DNNS.es (Oberluss)
// SPDX-License-Identifier: Apache-2.0

// LO QUE HAY EN TODAS LAS CARTERAS, SUMADO.
//
// El Panel enseña UNA cartera cada vez -en un móvil, tres carteras seguidas no caben-, y
// con eso se perdió la respuesta a la pregunta más sencilla que uno le hace a un monedero:
// «¿cuánto tengo?». Aquí se contesta esa: la suma de todas, en la moneda elegida.
//
// Tres reglas, que son las mismas del resto de la app y por las que esto va aparte:
//
//   1. LO QUE NO SE SABE NO SE INVENTA. Una cartera que no se pudo leer, o un token sin
//      precio, NO entra en la suma, y la suma lo dice: «faltan 2». Un total que se come
//      una cartera en silencio es peor que no enseñar total, porque se lee como completo.
//   2. CADA CARTERA POR SU CUENTA. Un nodo que no conteste en una cartera no se lleva por
//      delante a las demás: cada una atrapa su propio fallo y lo cuenta como incompleta.
//   3. AQUÍ NO SE TOCA LA PANTALLA. Esto devuelve números; pintarlos es de main.js, igual
//      que valor.js devuelve valores y no DOM. Así se puede probar sin navegador.

import { saldoKda, saldoTokens } from './lib/kda.js';
import { valorDeToken } from './valor.js';

/**
 * Lo que vale UNA cartera, en la moneda del `precio`.
 *
 * `grupo` es lo que da `agrupaCarteras()`: { id, nombre, cuentas:[{tipo,cuenta,...}] }.
 * Devuelve `{ id, nombre, fiat, completo }`, con `fiat` null si no se pudo leer nada.
 */
export async function valorDeCartera(grupo, opts) {
    // Las tres lecturas entran POR LA PUERTA, no por el import: asi esto se prueba con
    // nodos de mentira y sin navegador, que es como estan probadas las demas cuentas de
    // esta app. Por defecto son las de verdad, para que quien llame no tenga que saberlo.
    const { red, chains, tokens, precio } = opts;
    const leerKda = opts.leerKda || saldoKda;
    const leerTokens = opts.leerTokens || saldoTokens;
    const saldosEvm = opts.saldosEvm;
    let fiat = 0;
    let completo = true;
    let leidoAlgo = false;

    for (const cu of (grupo.cuentas || [])) {
        if (cu.tipo === 'kda') {
            try {
                const s = await leerKda(cu.cuenta, { nodo: red.nodo, networkId: red.networkId, chains });
                // Si NINGUNA chain contestó no hay saldo, hay un problema de red: no es cero.
                if (s.fallos.length >= s.consultadas) { completo = false; continue; }
                if (s.fallos.length) completo = false;
                fiat += Number(s.total) * Number(precio.unidad);
                leidoAlgo = true;
            } catch (_) { completo = false; }
            try {
                const kt = await leerTokens(cu.cuenta, { nodo: red.nodo, networkId: red.networkId, tokens, chains });
                for (const t of kt) {
                    if (!(t.cantidad > 0)) continue;
                    const v = valorDeToken(t.simbolo, t.cantidad, precio);
                    // Un token sin precio -PCO, SPT, cBTC...- no suma: ver valor.js. No es
                    // un fallo de lectura, pero el total tampoco lo lleva dentro, y eso se
                    // cuenta como incompleto para que el pie lo diga.
                    if (v === null) completo = false; else fiat += v;
                }
            } catch (_) { completo = false; }
        } else if (cu.tipo === 'evm') {
            try {
                const saldos = await saldosEvm(cu.cuenta);
                for (const s of saldos) {
                    if (s.saldo === null) { completo = false; continue; }
                    if (!(s.saldo > 0)) { leidoAlgo = true; continue; }
                    const v = valorDeToken(s.simbolo, s.saldo, precio);
                    if (v === null) completo = false; else { fiat += v; leidoAlgo = true; }
                }
            } catch (_) { completo = false; }
        }
    }

    return { id: grupo.id, nombre: grupo.nombre, fiat: leidoAlgo ? fiat : null, completo };
}

/**
 * Todas las carteras, cada una por su lado, y la suma de las que se pudieron leer.
 *
 * `alPaso(parcial)` se llama cada vez que cae una cartera, para que la pantalla pueda ir
 * enseñando la suma mientras llegan las demás en vez de esperar a la más lenta.
 *
 * Devuelve `{ fiat, carteras, faltan }`: `faltan` son las que no se pudieron leer enteras,
 * y es lo que hay que decirle a quien mire el número.
 */
export async function totalDeTodas(grupos, opts) {
    const lista = Array.from(grupos.values ? grupos.values() : grupos);
    const carteras = [];
    let fiat = 0;
    let faltan = 0;

    for (const g of lista) {
        const r = await valorDeCartera(g, opts);
        carteras.push(r);
        if (r.fiat !== null) fiat += r.fiat;
        if (r.fiat === null || !r.completo) faltan += 1;
        if (typeof opts.alPaso === 'function') opts.alPaso({ fiat, carteras: carteras.slice(), faltan, hechas: carteras.length, total: lista.length });
    }

    return { fiat, carteras, faltan };
}
