// Koberlet Android - Copyright 2026 DNNS.es (Oberluss)
// SPDX-License-Identifier: Apache-2.0

// EL AVISO DE VERSION NUEVA DEL IPHONE (reparto por UDID, desde el 06/12/2026).
//
// El iPhone compara lo instalado (version + compilacion) con el `bundle-version`
// del manifest.plist publicado. Si la comparacion falla al reves, o lee mal el
// plist, el aviso no sale nunca o sale siempre; los dos casos dejan a la gente en
// una version vieja sin saberlo. `canal.js` usa una constante que pone Vite, asi
// que aqui se define antes de importar.

import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.__CANAL__ = 'ios';
const { partesVersion, esMayor, versionDeManifest, PAGINA_IOS } = await import('../src/actualizar.js');

test('lee la bundle-version del manifest.plist que escribe iosDNNS', () => {
    const plist = '<dict>\n        <key>bundle-identifier</key><string>es.dnns.koberlet</string>\n'
        + '        <key>bundle-version</key><string>2.17.0.40</string>\n        <key>kind</key><string>software</string>';
    assert.equal(versionDeManifest(plist), '2.17.0.40');
    assert.equal(versionDeManifest('<dict></dict>'), '');
    assert.equal(versionDeManifest(null), '');
});

test('compara como versiones, no como texto', () => {
    assert.equal(esMayor(partesVersion('2.17.0.40'), partesVersion('0.63.5.37')), true);
    assert.equal(esMayor(partesVersion('2.10.0'), partesVersion('2.9.9')), true);
    assert.equal(esMayor(partesVersion('2.17.0.40'), partesVersion('2.17.0.40')), false);
    assert.equal(esMayor(partesVersion('2.16.9'), partesVersion('2.17.0')), false);
});

test('la misma version con compilacion nueva tambien avisa', () => {
    assert.equal(esMayor(partesVersion('2.17.0.41'), partesVersion('2.17.0.40')), true);
    assert.equal(esMayor(partesVersion('2.17.0.40'), partesVersion('2.17.0')), true);
});

test('la pagina de instalacion es la de descargas.dnns.es por https', () => {
    assert.match(PAGINA_IOS, /^https:\/\/descargas\.dnns\.es\//);
});
