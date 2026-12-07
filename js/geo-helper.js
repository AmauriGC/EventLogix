/*
 * geo-helper.js · Módulo 3 · GPS para validar la zona de descarga (RN-04)
 *
 * Script clásico: expone el objeto global `Geo` colgado de `self`.
 * No toca el DOM. Toda función asíncrona regresa una Promesa (.then / .catch).
 */
(function (global) {
  'use strict';

  var TIMEOUT_POR_DEFECTO = 10000; // 10 s

  // Los códigos de GeolocationPositionError traducidos a texto, para que la
  // vista decida: con 'TIMEOUT' (muelle techado o subterráneo) pasa al Plan B.
  var CODIGOS = {
    1: 'DENEGADO',      // PERMISSION_DENIED
    2: 'NO_DISPONIBLE', // POSITION_UNAVAILABLE
    3: 'TIMEOUT'        // TIMEOUT
  };

  var Geo = {
    RADIO_DESCARGA_METROS: 100, // RN-04

    /**
     * Pide la ubicación actual una sola vez.
     * Regresa Promise<{ lat, lng, precisionMetros }>.
     * Rechaza con 'TIMEOUT', 'DENEGADO' o 'NO_DISPONIBLE'.
     * Solo se llama DESPUÉS de App.prePermiso (regla del profe).
     */
    obtenerPosicion: function (timeoutMs) {
      return new Promise(function (resolve, reject) {
        if (!global.navigator.geolocation) {
          reject('NO_DISPONIBLE');
          return;
        }

        // getCurrentPosition usa callbacks; aquí se envuelve en una Promesa.
        global.navigator.geolocation.getCurrentPosition(
          function (posicion) {
            resolve({
              lat: posicion.coords.latitude,
              lng: posicion.coords.longitude,
              precisionMetros: Math.round(posicion.coords.accuracy)
            });
          },
          function (error) {
            reject(CODIGOS[error.code] || 'NO_DISPONIBLE');
          },
          {
            enableHighAccuracy: true, // GPS real, no solo la red
            timeout: timeoutMs || TIMEOUT_POR_DEFECTO,
            maximumAge: 0 // nada de posiciones guardadas: tiene que ser la de ahora
          }
        );
      });
    }
  };

  global.Geo = Geo;
})(self);
