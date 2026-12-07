// sw.js · Service Worker de EventLogix
// Módulo 1 (Francisco): install, activate y fetch (caché).
// Módulo 3 (Cristian): evento sync, en su propia sección más abajo.

// Subir este número en cada cambio del App Shell: así el navegador detecta
// un sw.js distinto, instala la caché nueva y activate borra la vieja.
var CACHE_VERSION = 'v4';
var PREFIJO = 'eventlogix-';
var CACHE_SHELL = PREFIJO + 'shell-' + CACHE_VERSION;

// Todo lo necesario para que la app abra sin red.
// Al agregar un archivo nuevo al index.html, también va aquí.
var ARCHIVOS_SHELL = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
  './js/db-helper.js',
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
          return nombre.indexOf(PREFIJO) === 0 && nombre !== CACHE_SHELL;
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

// ===== fetch: App Shell con Cache First =====
self.addEventListener('fetch', function (evento) {
  var peticion = evento.request;

  // Solo GET de nuestro propio origen; lo demás (POST del sync, MockAPI)
  // pasa directo a la red.
  if (peticion.method !== 'GET' || new URL(peticion.url).origin !== self.location.origin) {
    return;
  }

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
