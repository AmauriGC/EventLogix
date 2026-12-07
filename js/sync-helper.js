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
          return total;
        }, function (error) {
          sincronizacionEnCurso = null;
          throw error;
        });

      return sincronizacionEnCurso;
    }
  };

  global.Sync = Sync;
})(self);
