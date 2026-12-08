/*
 * geo-helper.js · Módulo 3 · GPS para validar la zona de descarga (RN-04)
 *
 * Script clásico: expone el objeto global `Geo` colgado de `self`.
 * No toca el DOM. Toda función asíncrona regresa una Promesa (.then / .catch).
 */
(function (global) {
  'use strict';

  var TIMEOUT_POR_DEFECTO = 10000; // 10 s
  var RADIO_TIERRA_METROS = 6371000; // radio medio de la Tierra

  function aRadianes(grados) {
    return grados * Math.PI / 180;
  }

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
    },

    /**
     * Distancia en metros entre dos puntos (lat/lng en grados) con la
     * fórmula de Haversine. Toma en cuenta que la Tierra es una esfera:
     * restar coordenadas directo no sirve, porque un grado de longitud mide
     * distinto según la latitud.
     */
    distanciaMetros: function (lat1, lng1, lat2, lng2) {
      var dLat = aRadianes(lat2 - lat1);
      var dLng = aRadianes(lng2 - lng1);

      // a = sen²(Δlat/2) + cos(lat1) · cos(lat2) · sen²(Δlng/2)
      var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(aRadianes(lat1)) * Math.cos(aRadianes(lat2)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);

      // c = ángulo entre los dos puntos visto desde el centro de la Tierra
      var c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

      return RADIO_TIERRA_METROS * c;
    }
  };

  global.Geo = Geo;
})(self);
