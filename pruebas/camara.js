/*
 * pruebas/camara.js · Página de prueba de camera-helper.js (Módulo 3)
 *
 * Cada botón llama a una función de `Camara` y anota en la bitácora lo que
 * regresó. Al cambiar de cámara revisa que los tracks viejos quedaron en
 * 'ended', o sea, que de verdad se les hizo stop().
 */
(function () {
  'use strict';

  var video = document.getElementById('video');
  var foto = document.getElementById('foto');
  var bitacora = document.getElementById('bitacora');
  var streamAnterior = null;

  function anotar(clase, texto) {
    var linea = document.createElement('div');
    linea.className = clase;
    linea.textContent = new Date().toLocaleTimeString() + '  ' + texto;
    bitacora.prepend(linea);
  }

  function describir(stream) {
    var ajustes = stream.getVideoTracks()[0].getSettings();
    return 'tracks: ' + stream.getTracks().length +
      ', ' + video.videoWidth + 'x' + video.videoHeight +
      ', facingMode: ' + (ajustes.facingMode || 'no lo reporta (normal en laptop)');
  }

  // true si todos los tracks del stream anterior ya se apagaron.
  function anterioresApagados() {
    if (!streamAnterior) {
      return 'no había cámara previa';
    }
    var vivos = streamAnterior.getTracks().filter(function (track) {
      return track.readyState !== 'ended';
    });
    return vivos.length === 0 ? 'tracks anteriores en ended ✔' : vivos.length + ' tracks anteriores siguen vivos ✘';
  }

  function abrir(nombre, promesa) {
    promesa
      .then(function (stream) {
        anotar('ok', nombre + ' → ' + describir(stream) + ' · ' + anterioresApagados());
        streamAnterior = stream;
      })
      .catch(function (motivo) {
        anotar('error', nombre + ' rechazó con: ' + motivo);
      });
  }

  function capturar(ancho) {
    Camara.capturar(video, ancho)
      .then(function (dataUrl) {
        foto.src = dataUrl;
        // base64 ocupa 4/3 del tamaño real; esto da los KB aproximados.
        var kb = Math.round((dataUrl.length - dataUrl.indexOf(',') - 1) * 3 / 4 / 1024);
        foto.onload = function () {
          anotar('ok', 'capturar(' + ancho + ') → ' + foto.naturalWidth + 'x' + foto.naturalHeight +
            ', ~' + kb + ' KB, ' + dataUrl.slice(0, 23) + '…');
        };
      })
      .catch(function (error) {
        anotar('error', 'capturar(' + ancho + ') rechazó con: ' + error.message);
      });
  }

  var acciones = {
    frontal: function () {
      abrir("Camara.iniciar(video, 'user')", Camara.iniciar(video, 'user'));
    },
    trasera: function () {
      abrir("Camara.cambiar(video, 'environment')", Camara.cambiar(video, 'environment'));
    },
    detener: function () {
      Camara.detener();
      anotar('ok', 'Camara.detener() → ' + anterioresApagados());
    },
    retrato: function () {
      capturar(Camara.ANCHO_RETRATO);
    },
    logistica: function () {
      capturar(Camara.ANCHO_LOGISTICA);
    }
  };

  document.addEventListener('click', function (evento) {
    var boton = evento.target.closest('[data-accion]');
    if (boton) {
      acciones[boton.dataset.accion]();
    }
  });
})();
