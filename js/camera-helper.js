/*
 * camera-helper.js · Módulo 3 · Cámara para gafete y evidencia
 *
 * Script clásico: expone el objeto global `Camara` colgado de `self`.
 * No toca el DOM de la app: solo usa el <video> que le pasa la vista.
 * Toda función asíncrona regresa una Promesa (.then / .catch).
 *
 * El <video> lo pone la vista y SIEMPRE lleva `autoplay playsinline muted`:
 * sin `playsinline`, Safari en iPhone abre el video en pantalla completa.
 */
(function (global) {
  'use strict';

  var CALIDAD_JPEG = 0.7; // RN-06

  // La cámara que está prendida ahora. Se guarda para poder apagarla.
  var streamActual = null;

  // Apaga TODOS los tracks del stream actual. Si no se apagan, el sensor
  // sigue ocupado (el foco de la cámara se queda encendido) y en muchos
  // teléfonos no se puede abrir la otra cámara.
  function apagarTracks() {
    if (streamActual) {
      streamActual.getTracks().forEach(function (track) {
        track.stop();
      });
      streamActual = null;
    }
  }

  // Traduce los errores de getUserMedia a los mismos códigos que usa Geo,
  // para que la vista los maneje igual.
  function codigoDeError(error) {
    var nombre = error && error.name;
    if (nombre === 'NotAllowedError' || nombre === 'SecurityError') {
      return 'DENEGADO';
    }
    if (nombre === 'NotFoundError' || nombre === 'OverconstrainedError' ||
        nombre === 'NotReadableError') {
      return 'NO_DISPONIBLE';
    }
    return error;
  }

  // Espera a que el video conozca su tamaño (videoWidth) y empieza a
  // reproducir. Así, cuando la Promesa resuelve, ya se puede capturar.
  function esperarVideo(videoEl) {
    return new Promise(function (resolve) {
      if (videoEl.readyState >= 1) {
        resolve();
        return;
      }
      videoEl.addEventListener('loadedmetadata', function () {
        resolve();
      }, { once: true });
    }).then(function () {
      // `autoplay` casi siempre basta; play() es por si el navegador no
      // arrancó solo. Si lo rechaza, el video igual ya tiene imagen.
      return videoEl.play().catch(function () {});
    });
  }

  var Camara = {
    ANCHO_RETRATO: 600,   // gafete (RN-03)
    ANCHO_LOGISTICA: 800, // evidencia de proveedores (RN-05)

    /**
     * Prende la cámara y la muestra en `videoEl`.
     * `modo`: 'user' (frontal, gafete) o 'environment' (trasera, proveedores).
     * Regresa Promise<MediaStream>. Rechaza con 'DENEGADO' si la persona no
     * dio permiso o 'NO_DISPONIBLE' si no hay cámara.
     * Solo se llama DESPUÉS de App.prePermiso (regla del profe).
     */
    iniciar: function (videoEl, modo) {
      if (!global.navigator.mediaDevices || !global.navigator.mediaDevices.getUserMedia) {
        return Promise.reject('NO_DISPONIBLE');
      }

      // Si ya había una cámara prendida, se apaga antes de abrir otra.
      apagarTracks();

      return global.navigator.mediaDevices.getUserMedia({
        video: { facingMode: modo || 'user' },
        audio: false
      })
        .then(function (stream) {
          streamActual = stream;
          videoEl.srcObject = stream;
          return esperarVideo(videoEl).then(function () {
            return stream;
          });
        })
        .catch(function (error) {
          throw codigoDeError(error);
        });
    },

    /**
     * Cambia entre cámara frontal y trasera.
     * PRIMERO hace track.stop() de todos los tracks y suelta el video; solo
     * después abre la otra. Si se abre la nueva con la vieja prendida, muchos
     * teléfonos responden NotReadableError porque el sensor sigue ocupado.
     * Regresa Promise<MediaStream>.
     */
    cambiar: function (videoEl, modo) {
      apagarTracks();
      videoEl.srcObject = null;
      return Camara.iniciar(videoEl, modo);
    },

    /**
     * Apaga la cámara. La vista lo llama al salir de la pantalla, para que
     * el foco de la cámara no se quede encendido.
     */
    detener: function () {
      apagarTracks();
    },

    /**
     * Toma la foto del cuadro actual del video y la comprime (RN-06).
     * - Dibuja en un <canvas> que nunca se agrega a la página.
     * - Escala a `anchoMax` (600 retrato, 800 logística) respetando la
     *   proporción; si la cámara da menos, no se agranda.
     * - JPEG calidad 0.7: una foto de 600 px pesa decenas de KB en vez de
     *   varios MB, así cabe en IndexedDB y en el POST del sync.
     * Regresa Promise<string> con el data URL 'data:image/jpeg;base64,...'.
     */
    capturar: function (videoEl, anchoMax) {
      return new Promise(function (resolve, reject) {
        if (!videoEl || !videoEl.videoWidth) {
          reject(new Error('La cámara todavía no tiene imagen; llama primero a Camara.iniciar'));
          return;
        }

        var limite = anchoMax || Camara.ANCHO_RETRATO;
        var ancho = Math.min(limite, videoEl.videoWidth);
        var alto = Math.round(videoEl.videoHeight * (ancho / videoEl.videoWidth));

        var lienzo = global.document.createElement('canvas');
        lienzo.width = ancho;
        lienzo.height = alto;
        lienzo.getContext('2d').drawImage(videoEl, 0, 0, ancho, alto);

        resolve(lienzo.toDataURL('image/jpeg', CALIDAD_JPEG));
      });
    }
  };

  global.Camara = Camara;
})(self);
