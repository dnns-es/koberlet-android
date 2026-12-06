// Koberlet Android - Copyright 2026 DNNS.es (Oberluss)
// SPDX-License-Identifier: Apache-2.0

// COMPROBACION DE ACTUALIZACIONES.
//
// Mira `latest.json` en el servidor de descargas y, si hay una version mas nueva,
// saca un aviso con un boton. La descarga, la comprobacion de la huella y la
// llamada al instalador las hace el plugin nativo; aqui solo se compara y se
// avisa.
//
// La comparacion va por `versionCode`, que es el numero entero que mira Android,
// y la version instalada se le pregunta al SISTEMA, no al JavaScript: lo que
// cuenta es el APK que hay puesto, no lo que diga la pagina.
//
// TODO ESTO ES SOLO DEL CANAL 'directa' (descargas.dnns.es). En la compilacion de
// Google Play no se ejecuta ni se empaqueta: ver `canal.js`. Alli actualiza la
// tienda. El codigo no se toca por eso: sigue siendo el mismo fichero y el mismo
// mecanismo, simplemente no viaja en esa variante.

import { registerPlugin } from '@capacitor/core';
import { getJson, getTexto } from './red.js';
import { esNativo } from './red.js';
import { t } from './idioma.js';
import { CANAL, HAY_ACTUALIZACION_PROPIA, HAY_AVISO_ADHOC } from './canal.js';

// El registro va en diferido a proposito. Si se hiciera al cargar el modulo, seria
// un efecto secundario que el empaquetador no puede quitar, y la compilacion de
// Play acabaria nombrando un plugin nativo que ahi no existe.
let Update = null;
function plugin() {
    if (!Update) Update = registerPlugin('KoberletUpdate');
    return Update;
}

const ORIGEN = 'https://descargas.dnns.es/kob7t2m9x4/koberlet-android/latest.json';

// iPhone por UDID (Ad Hoc). El manifest.plist lo escribe el panel iosDNNS al
// publicar cada compilacion; su `bundle-version` es la version mas el numero de
// compilacion (2.17.0.40). La pagina es la de instalacion de siempre: Safari la
// abre y el boton «Instalar» pone la version nueva encima, con la boveda intacta.
const MANIFEST_IOS = 'https://descargas.dnns.es/7701cf39d1/koberlet-ios/manifest.plist';
export const PAGINA_IOS = 'https://descargas.dnns.es/7701cf39d1/koberlet-ios/';

/** "2.17.0.40" -> [2, 17, 0, 40]. Lo que no sea numero cuenta como 0. */
export function partesVersion(v) {
    return String(v || '').split('.').map((x) => parseInt(x, 10) || 0);
}

/** Cierto si `a` es mayor que `b` (listas de partesVersion, de cualquier largo). */
export function esMayor(a, b) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
        if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
    }
    return false;
}

/** La `bundle-version` de un manifest.plist, o '' si no la trae. */
export function versionDeManifest(texto) {
    const m = String(texto || '').match(/<key>bundle-version<\/key>\s*<string>([0-9.]+)<\/string>/);
    return m ? m[1] : '';
}

/**
 * iPhone: compara lo instalado (version + compilacion, que se le pregunta al
 * SISTEMA) con lo publicado. Mira tambien la compilacion porque se puede volver a
 * publicar la misma version con un numero nuevo, p. ej. para añadir aparatos.
 */
async function comprobarIos() {
    const { App } = await import('@capacitor/app');
    const yo = await App.getInfo();
    const { status, texto } = await getTexto(MANIFEST_IOS + '?t=' + Date.now());
    if (status !== 200) return null;
    const publicada = versionDeManifest(texto);
    if (!publicada) return null;
    const p = partesVersion(publicada);
    const instalada = String(yo.version || '') + (yo.build ? '.' + yo.build : '');
    return {
        hay: esMayor(p, partesVersion(instalada)),
        version: p.slice(0, 3).join('.') + (p[3] ? ' (' + p[3] + ')' : ''),
        instalada: String(yo.version || '?') + (yo.build ? ' (' + yo.build + ')' : ''),
        url: PAGINA_IOS,
        ios: true
    };
}

/**
 * Devuelve { hay, version, versionCode, url, sha256, notas } o null si no se pudo
 * comprobar. No se considera un error grave: quedarse sin actualizar por estar
 * sin cobertura no puede romper la app.
 */
export async function comprobar() {
    if (HAY_AVISO_ADHOC) {
        if (!esNativo()) return null;
        try { return await comprobarIos(); } catch (_) { return null; }
    }
    if (!HAY_ACTUALIZACION_PROPIA) return null;   // en Play actualiza la tienda
    if (!esNativo()) return null;              // en el navegador no hay nada que instalar
    try {
        const actual = await plugin().version();
        const { json } = await getJson(ORIGEN + '?t=' + Date.now());   // sin cache: se pregunta de verdad
        const hay = Number(json.versionCode) > Number(actual.versionCode);
        return { hay, instalada: actual.version, ...json };
    } catch (_) {
        return null;
    }
}

/** Descarga, comprueba la huella y abre el instalador del sistema. */
export async function instalar(info) {
    if (CANAL === 'ios') throw new Error('En el iPhone se instala desde la página de instalación.');
    if (!HAY_ACTUALIZACION_PROPIA) throw new Error('Esta versión se actualiza desde Google Play.');
    return plugin().instalar({ url: info.url, sha256: info.sha256 });
}

/**
 * Pinta el aviso arriba del todo. Se llama al arrancar; si no hay nada nuevo, no
 * enseña nada: una app que avisa de que esta al dia es una app que molesta.
 */
export async function avisarSiHay(donde) {
    if (!HAY_ACTUALIZACION_PROPIA && !HAY_AVISO_ADHOC) return;
    const info = await comprobar();
    if (!info || !info.hay) return;

    if (info.ios) {
        // iPhone: no hay instalador al que llamar. Un enlace normal: Capacitor abre
        // en Safari lo que no es de la app, y alli esta el boton «Instalar».
        const c = document.createElement('div');
        c.className = 'caja avisa';
        const linea = document.createElement('p');
        linea.style.margin = '0 0 6px';
        linea.textContent = t('Hay una versión nueva: {0} (tienes la {1}).', info.version, info.instalada);
        const n = document.createElement('p');
        n.className = 'nota';
        n.textContent = t('Se abre en Safari: pulsa «Instalar» y, cuando acabe, vuelve a abrir Koberlet. Tu bóveda no se toca.');
        const a = document.createElement('a');
        a.className = 'boton-enlace';
        a.href = info.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = t('Abrir la página de instalación');
        c.append(linea, n, a);
        donde.prepend(c);
        return;
    }

    const c = document.createElement('div');
    c.className = 'caja avisa';

    const linea = document.createElement('p');
    linea.style.margin = '0 0 6px';
    linea.textContent = t('Hay una versión nueva: {0} (tienes la {1}).', info.version, info.instalada);
    c.append(linea);

    if (info.notas) {
        const n = document.createElement('p');
        n.className = 'nota';
        n.textContent = info.notas;
        c.append(n);
    }

    const b = document.createElement('button');
    b.textContent = t('Descargar e instalar');
    b.addEventListener('click', async () => {
        b.disabled = true;
        b.textContent = t('Descargando…');
        try {
            await instalar(info);
            b.textContent = t('Confirma la instalación en el aviso de Android');
        } catch (e) {
            b.disabled = false;
            b.textContent = t('Descargar e instalar');
            const err = document.createElement('p');
            err.className = 'malo';
            err.textContent = t(String(e.message || e));
            c.append(err);
        }
    });
    c.append(b);

    donde.prepend(c);
}
