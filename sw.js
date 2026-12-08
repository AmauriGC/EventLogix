// sw.js · Service Worker de EventLogix
// Módulo 1 (Francisco): install, activate y fetch (caché).
// Módulo 3 (Cristian): evento sync, en su propia sección más abajo.

// Subir este número en cada cambio del App Shell: así el navegador detecta
// un sw.js distinto, instala la caché nueva y activate borra la vieja.
var CACHE_VERSION = 'v13';
var PREFIJO = 'eventlogix-';
var CACHE_SHELL = PREFIJO + 'shell-' + CACHE_VERSION;

// Caché de ./data/*.json. No lleva versión: cada archivo caduca por su
// cuenta según su TTL, así que no se borra al cambiar CACHE_VERSION.
var CACHE_DATOS = PREFIJO + 'datos';
// Caché del tablero (GET a la API). Tampoco lleva versión: son respuestas
// de la API, no archivos del shell. Máximo 30 entradas; al pasarse se
// expulsa la más vieja (FIFO) para no llenar la cuota del teléfono.
var CACHE_TABLERO = PREFIJO + 'tablero';
var MAX_TABLERO = 30;
// Carpeta data/ de la app (no cualquier ruta que contenga /data/).
var URL_DATOS = new URL('./data/', self.registration.scope).href;
var HORA = 60 * 60 * 1000;
var TTL_DATOS = {
  'eventos.json': 24 * HORA,
  'proveedores.json': 24 * HORA,
  'asistentes.json': 12 * HORA // el padrón cambia más (altas y bajas)
};

// Todo lo necesario para que la app abra sin red.
// Al agregar un archivo nuevo al index.html, también va aquí.
var ARCHIVOS_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  // Mismo orden que los <script> de index.html.
  './js/db-helper.js',
  './js/camera-helper.js',
  './js/geo-helper.js',
  './js/sync-helper.js',
  './js/reglas.js',
  './js/vistas/encuesta.js',
  './js/vistas/tablero.js',
  './js/vistas/acceso.js',
  './js/vistas/proveedores.js',
  './js/app.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

// ===== install: precarga del App Shell =====
self.addEventListener('install', function (evento) {
  evento.waitUntil(
    caches.open(CACHE_SHELL)
      .then(function (cache) {
        // addAll es todo o nada: si falta un archivo, la instalación falla
        // y se queda el SW anterior en lugar de uno con la caché incompleta.
        return cache.addAll(ARCHIVOS_SHELL);
      })
      .then(function () {
        // Activa la versión nueva sin esperar a que se cierren las pestañas.
        return self.skipWaiting();
      })
  );
});

// ===== activate: limpieza de cachés viejas =====
self.addEventListener('activate', function (evento) {
  evento.waitUntil(
    caches.keys()
      .then(function (nombres) {
        // Solo las nuestras: el dominio de GitHub Pages se comparte con otras
        // PWAs y sus cachés no se tocan (docs/despliegue.md).
        var viejas = nombres.filter(function (nombre) {
          return nombre.indexOf(PREFIJO) === 0 &&
            nombre !== CACHE_SHELL &&
            nombre !== CACHE_DATOS &&
            nombre !== CACHE_TABLERO;
        });

        return Promise.all(viejas.map(function (nombre) {
          return caches.delete(nombre);
        }));
      })
      .then(function () {
        // Toma el control de las pestañas abiertas sin tener que recargar.
        return self.clients.claim();
      })
  );
});

// ===== Datos (./data/*.json): Cache First con TTL =====

// Copia la respuesta agregándole el header x-sw-timestamp con la hora en
// que se guardó; así después se sabe qué tan vieja es.
function guardarConFecha(cache, peticion, respuesta) {
  return respuesta.blob().then(function (cuerpo) {
    var headers = new Headers(respuesta.headers);
    headers.set('x-sw-timestamp', String(Date.now()));

    var copia = new Response(cuerpo, {
      status: respuesta.status,
      statusText: respuesta.statusText,
      headers: headers
    });

    return cache.put(peticion, copia.clone()).then(function () {
      return copia;
    });
  });
}

function caducada(respuesta, ttl) {
  var guardada = Number(respuesta.headers.get('x-sw-timestamp'));
  return !guardada || Date.now() - guardada > ttl;
}

function datosConTTL(peticion, ttl) {
  return caches.open(CACHE_DATOS).then(function (cache) {
    return cache.match(peticion).then(function (enCache) {
      // Vigente: se responde desde la caché, sin red.
      if (enCache && !caducada(enCache, ttl)) {
        return enCache;
      }

      // No hay copia o ya caducó: se pide a la red y se guarda con fecha.
      return fetch(peticion)
        .then(function (respuesta) {
          // Error del servidor (404, 500): no se guarda. Se usa la copia
          // caducada si hay; si no, se regresa el error real para que quien
          // llama vea "404" y no "falló la red".
          if (!respuesta.ok) {
            return enCache || respuesta;
          }
          return guardarConFecha(cache, peticion, respuesta);
        })
        .catch(function () {
          // Sin red: es mejor validar en puerta con el padrón caducado que
          // no poder validar.
          return enCache || Response.error();
        });
    });
  });
}

// ===== Tablero (GET a la API): Network First con FIFO de 30 =====

// cache.keys() regresa las peticiones en el orden en que se guardaron (un
// put sobre una existente la manda al final). Las primeras son las más
// viejas: se borran hasta dejar MAX_TABLERO.
function recortarFIFO(cache) {
  return cache.keys().then(function (llaves) {
    var sobran = llaves.slice(0, Math.max(0, llaves.length - MAX_TABLERO));
    return Promise.all(sobran.map(function (llave) {
      return cache.delete(llave);
    }));
  });
}

// Copia de la caché marcada con x-sw-desde-cache, para que el tablero
// avise "sin red: datos de las HH:MM" (la hora viene en x-sw-timestamp).
function marcarDesdeCache(respuesta) {
  return respuesta.blob().then(function (cuerpo) {
    var headers = new Headers(respuesta.headers);
    headers.set('x-sw-desde-cache', '1');
    return new Response(cuerpo, {
      status: respuesta.status,
      statusText: respuesta.statusText,
      headers: headers
    });
  });
}

// Network First: las métricas globales cambian a cada rato (llegan datos de
// todos los teléfonos), así que siempre se intenta la red primero. La copia
// solo se usa sin red o si la API falla.
function tableroNetworkFirst(peticion) {
  return caches.open(CACHE_TABLERO).then(function (cache) {
    function usarCopia(siNoHay) {
      return cache.match(peticion).then(function (enCache) {
        return enCache ? marcarDesdeCache(enCache) : siNoHay;
      });
    }

    return fetch(peticion)
      .then(function (respuesta) {
        // 404/500: no se guarda; se usa la copia si hay, si no el error real.
        if (!respuesta.ok) {
          return usarCopia(respuesta);
        }
        return guardarConFecha(cache, peticion, respuesta).then(function (copia) {
          return recortarFIFO(cache).then(function () {
            return copia;
          });
        });
      })
      .catch(function () {
        return usarCopia(Response.error());
      });
  });
}

// ===== fetch =====
self.addEventListener('fetch', function (evento) {
  var peticion = evento.request;

  // GET a la API (tablero global, D6): Network First. Sync viene de
  // importScripts al final de este archivo; los POST del sync no entran aquí.
  if (peticion.method === 'GET' && peticion.url.indexOf(Sync.API_URL + '/') === 0) {
    evento.respondWith(tableroNetworkFirst(peticion));
    return;
  }

  // Solo GET de nuestro propio origen; lo demás (POST del sync a MockAPI)
  // pasa directo a la red.
  if (peticion.method !== 'GET' || new URL(peticion.url).origin !== self.location.origin) {
    return;
  }

  // ./data/*.json con TTL según el archivo.
  var url = new URL(peticion.url);
  var sinQuery = url.origin + url.pathname;
  var archivo = sinQuery.slice(URL_DATOS.length);
  if (sinQuery.indexOf(URL_DATOS) === 0 && TTL_DATOS[archivo]) {
    evento.respondWith(datosConTTL(peticion, TTL_DATOS[archivo]));
    return;
  }

  // Todo lo demás: App Shell con Cache First.
  evento.respondWith(
    caches.match(peticion).then(function (enCache) {
      // Cache First: si está guardado se responde al instante, sin red.
      if (enCache) {
        return enCache;
      }

      return fetch(peticion).catch(function () {
        // Sin red y sin copia: si era una página, se muestra el shell.
        if (peticion.mode === 'navigate') {
          return caches.match('./index.html');
        }
        return Response.error();
      });
    })
  );
});

// ===== Módulo 3 (Cristian): evento sync (Background Sync) =====

// importScripts solo se permite mientras el SW arranca, por eso va en el
// nivel superior y no dentro del evento. Las rutas se resuelven contra sw.js.
// Así el SW usa el MISMO código de envío que la página.
importScripts('./js/db-helper.js', './js/sync-helper.js');

// Chrome dispara 'sync' cuando vuelve la red, aunque la app esté cerrada.
// waitUntil mantiene vivo el SW hasta que termine el envío. Si hubo
// fallidos, la Promesa rechaza y el navegador vuelve a intentar más tarde;
// como los que llegaron ya están 'sincronizado', solo se reintentan esos.
self.addEventListener('sync', function (evento) {
  if (evento.tag !== Sync.ETIQUETA) {
    return;
  }

  evento.waitUntil(
    Sync.sincronizarOutbox().then(function (resultado) {
      if (resultado.fallidos > 0) {
        throw new Error(resultado.fallidos + ' registros sin enviar; el navegador reintentará');
      }
    })
  );
});
