/*
 * sync-helper.js · Módulo 3 · Sincronización del outbox con la API
 *
 * Script clásico: expone el objeto global `Sync` colgado de `self`. Corre en
 * la página (<script>) y en el Service Worker (importScripts), así la lógica
 * de envío existe UNA sola vez. No toca el DOM.
 * Toda función asíncrona regresa una Promesa (.then / .catch).
 */
(function (global) {
  'use strict';

  // MockAPI: GitHub Pages solo sirve archivos y no acepta POST.
  var API_URL = 'https://6b17373b130972d84bdbac0d.mockapi.io/api/v1';

  // D7: MockAPI responde 413 si el cuerpo pasa de ~100 KB. Con margen, si el
  // registro pesa más de esto se manda sin la foto (la foto se queda local).
  var LIMITE_ENVIO = 90 * 1024;

  // Qué se manda de cada outbox y a dónde. Se mandan TODOS los campos del
  // esquema (null si no aplican): si falta uno, MockAPI lo rellena con datos
  // inventados ("condicionEntrega 1", calificacionEstrellas: 75...).
  // estatusSync no viaja: es un estado local del teléfono.
  var DESTINOS = [
    {
      store: 'outbox_accesos',
      recurso: 'accesos',
      clave: 'folioCheckIn',
      campoFoto: 'fotoGafeteBase64',
      campos: ['folioCheckIn', 'folioBoleto', 'idSala', 'timestampIngreso',
        'fotoGafeteBase64', 'metodoValidacion']
    },
    {
      store: 'outbox_logistica_encuestas',
      recurso: 'logistica',
      clave: 'folioRegistro',
      campoFoto: 'evidenciaFotoBase64',
      campos: ['folioRegistro', 'tipoRegistro', 'idProveedor', 'cantidadRecibida',
        'condicionEntrega', 'coordenadasPuerta', 'validacionZona', 'andenManual',
        'evidenciaFotoBase64', 'calificacionEstrellas', 'comentario', 'timestamp']
    }
  ];

  // Arma el JSON que viaja a la API a partir del registro guardado.
  // D7: si con la foto se pasa del límite, se manda sin ella y con
  // fotoSoloLocal: true; la foto sigue guardada en IndexedDB del teléfono.
  function armarEnvio(destino, registro) {
    var datos = {};
    destino.campos.forEach(function (campo) {
      datos[campo] = registro[campo] === undefined ? null : registro[campo];
    });
    datos.fotoSoloLocal = false;

    var cuerpo = JSON.stringify(datos);
    if (cuerpo.length > LIMITE_ENVIO && datos[destino.campoFoto]) {
      datos[destino.campoFoto] = null;
      datos.fotoSoloLocal = true;
      cuerpo = JSON.stringify(datos);
    }
    return cuerpo;
  }

  // Envía UN registro y, solo si la API confirmó, lo marca como sincronizado.
  // fetch no rechaza con un 4xx/5xx; por eso se revisa respuesta.ok a mano.
  function enviarRegistro(destino, registro) {
    return global.fetch(API_URL + '/' + destino.recurso, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: armarEnvio(destino, registro)
    })
      .then(function (respuesta) {
        if (!respuesta.ok) {
          throw new Error('HTTP ' + respuesta.status);
        }
        return global.DB.marcarSincronizado(destino.store, registro[destino.clave]);
      });
  }

  // Manda los pendientes de un outbox. Cada envío lleva su PROPIO .catch():
  // así un registro que falla no tumba el Promise.all ni a los demás, y los
  // que ya llegaron quedan marcados y no se vuelven a mandar.
  function sincronizarStore(destino) {
    return global.DB.pendientes(destino.store).then(function (registros) {
      var envios = registros.map(function (registro) {
        return enviarRegistro(destino, registro)
          .then(function () {
            return true;
          })
          .catch(function (error) {
            console.warn('[EventLogix] No se envió ' + registro[destino.clave] + ':', error.message || error);
            return false;
          });
      });

      return Promise.all(envios).then(function (resultados) {
        var enviados = resultados.filter(function (ok) { return ok; }).length;
        return {
          store: destino.store,
          enviados: enviados,
          fallidos: resultados.length - enviados
        };
      });
    });
  }

  // ¿Estamos en la página o dentro del Service Worker? El SW no tiene document.
  var esPagina = typeof global.document !== 'undefined';

  // Callbacks de Sync.alTerminar (solo en la página).
  var oyentes = [];

  // Arma los mensajes del contrato (§6), uno por outbox que tuvo pendientes.
  function armarMensajes(resultado) {
    return resultado.porStore
      .filter(function (parcial) {
        return parcial.enviados + parcial.fallidos > 0;
      })
      .map(function (parcial) {
        if (parcial.fallidos === 0) {
          return { tipo: 'SYNC_OK', store: parcial.store, cantidad: parcial.enviados };
        }
        return {
          tipo: 'SYNC_PARCIAL',
          store: parcial.store,
          enviados: parcial.enviados,
          fallidos: parcial.fallidos
        };
      });
  }

  function avisarOyentes(mensaje) {
    oyentes.forEach(function (callback) {
      callback(mensaje);
    });
  }

  // Avisa que terminó el envío. En el SW: postMessage a cada pestaña abierta
  // (la app puede estar cerrada y no hay a quién avisar; no pasa nada).
  // En la página (respaldo de iPhone): directo a los callbacks.
  function avisar(resultado) {
    var mensajes = armarMensajes(resultado);
    if (mensajes.length === 0) {
      return Promise.resolve();
    }

    if (esPagina) {
      mensajes.forEach(avisarOyentes);
      return Promise.resolve();
    }

    return global.clients.matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (pestanas) {
        pestanas.forEach(function (pestana) {
          mensajes.forEach(function (mensaje) {
            pestana.postMessage(mensaje);
          });
        });
      });
  }

  // En la página se escuchan los mensajes del SW y se pasan a los callbacks.
  if (esPagina && global.navigator.serviceWorker) {
    global.navigator.serviceWorker.addEventListener('message', function (evento) {
      var datos = evento.data;
      if (datos && typeof datos.tipo === 'string' && datos.tipo.indexOf('SYNC_') === 0) {
        avisarOyentes(datos);
      }
    });
  }

  // Si ya hay una sincronización corriendo en este contexto se reusa su
  // Promesa, para no mandar dos veces el mismo pendiente.
  var sincronizacionEnCurso = null;

  var Sync = {
    API_URL: API_URL,
    LIMITE_ENVIO: LIMITE_ENVIO,
    ETIQUETA: 'sync-outbox', // etiqueta del evento sync del Service Worker

    /**
     * Envía los pendientes de AMBOS outbox, cada registro por separado.
     * Resuelve con { enviados, fallidos, porStore: [{ store, enviados, fallidos }] }.
     * Rechaza solo si no se pudo ni leer IndexedDB.
     */
    sincronizarOutbox: function () {
      if (sincronizacionEnCurso) {
        return sincronizacionEnCurso;
      }

      sincronizacionEnCurso = Promise.all(DESTINOS.map(sincronizarStore))
        .then(function (porStore) {
          var total = { enviados: 0, fallidos: 0, porStore: porStore };
          porStore.forEach(function (parcial) {
            total.enviados += parcial.enviados;
            total.fallidos += parcial.fallidos;
          });
          sincronizacionEnCurso = null;
          // Si el aviso falla, el envío igual ya se hizo: no se rechaza.
          // Promise.resolve().then: si avisar truena de inmediato, también cae en el catch.
          return Promise.resolve()
            .then(function () {
              return avisar(total);
            })
            .catch(function (error) {
              console.warn('[EventLogix] No se pudo avisar a las pestañas:', error);
            })
            .then(function () {
              return total;
            });
        }, function (error) {
          sincronizacionEnCurso = null;
          throw error;
        });

      return sincronizacionEnCurso;
    },

    /**
     * Registra `callback(mensaje)` para cuando termine una sincronización.
     * `mensaje` es { tipo: 'SYNC_OK', store, cantidad } o
     * { tipo: 'SYNC_PARCIAL', store, enviados, fallidos }. Llega por
     * postMessage desde el SW o, en iPhone, desde la propia página.
     */
    alTerminar: function (callback) {
      oyentes.push(callback);
    },

    /**
     * Se llama después de guardar algo en un outbox.
     * - Con Background Sync (Chrome/Android): registra el sync 'sync-outbox'.
     *   El navegador lo dispara en cuanto haya red, aunque la app se cierre.
     * - Sin SyncManager (Safari/iPhone): si hay red, sincroniza desde la
     *   página; si no, lo hará el evento 'online' (abajo).
     * Regresa una Promesa que nunca rechaza: lo guardado sigue en el outbox.
     */
    encolar: function () {
      if (hayBackgroundSync()) {
        return global.navigator.serviceWorker.ready
          .then(function (registro) {
            return registro.sync.register(Sync.ETIQUETA);
          })
          .catch(function (error) {
            // Por ejemplo, si el usuario bloqueó la sincronización en segundo plano.
            console.warn('[EventLogix] No se pudo registrar el sync; se envía desde la página:', error);
            return sincronizarSiHayRed();
          });
      }
      return sincronizarSiHayRed();
    }
  };

  function hayBackgroundSync() {
    return esPagina && 'serviceWorker' in global.navigator && 'SyncManager' in global;
  }

  function sincronizarSiHayRed() {
    if (!global.navigator.onLine) {
      return Promise.resolve();
    }
    return Sync.sincronizarOutbox().catch(function (error) {
      console.warn('[EventLogix] Falló la sincronización desde la página:', error);
    });
  }

  // Respaldo SOLO para navegadores sin SyncManager (Safari/iPhone): al volver
  // la red se envía desde la página. Funciona solo con la app abierta.
  if (esPagina && !hayBackgroundSync()) {
    global.addEventListener('online', sincronizarSiHayRed);
  }

  // Al abrir la app se pide otra vez el envío, por si quedaron pendientes de
  // antes: en Chrome, porque el navegador deja de reintentar un sync que ya
  // falló varias veces; en Safari, porque no hay sync en segundo plano.
  if (esPagina) {
    global.addEventListener('load', function () {
      Sync.encolar();
    });
  }

  global.Sync = Sync;
})(self);
