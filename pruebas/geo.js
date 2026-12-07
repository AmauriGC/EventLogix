/*
 * pruebas/geo.js · Página de prueba de geo-helper.js (Módulo 3)
 *
 * Pide la posición y calcula la distancia a cada puerta del evento para ver
 * qué marcaría RN-04. La decisión real la toma reglas.js (Módulo 4); aquí
 * solo se muestra para probar el helper.
 */
(function () {
  'use strict';

  var bitacora = document.getElementById('bitacora');
  var tablaPuertas = document.getElementById('puertas');
  var campoTimeout = document.getElementById('timeout');

  function anotar(clase, texto) {
    var linea = document.createElement('div');
    linea.className = clase;
    linea.textContent = new Date().toLocaleTimeString() + '  ' + texto;
    bitacora.prepend(linea);
  }

  function celda(fila, texto) {
    var td = document.createElement('td');
    td.textContent = texto;
    fila.appendChild(td);
  }

  function leerPuertas() {
    return fetch('../data/eventos.json')
      .then(function (respuesta) {
        if (!respuesta.ok) {
          throw new Error('HTTP ' + respuesta.status);
        }
        return respuesta.json();
      })
      .then(function (evento) {
        return evento.puertasAcceso;
      });
  }

  function pintarPuertas(posicion, puertas) {
    tablaPuertas.textContent = '';
    puertas.forEach(function (puerta) {
      var fila = document.createElement('tr');
      celda(fila, puerta.idPuerta + ' · ' + puerta.nombrePuerta);

      if (puerta.esInteriorSinGPS) {
        celda(fila, '—');
        celda(fila, 'Interior sin GPS → Plan B manual');
      } else {
        var metros = Geo.distanciaMetros(posicion.lat, posicion.lng, puerta.latitudRef, puerta.longitudRef);
        celda(fila, Math.round(metros) + ' m');
        celda(fila, metros <= Geo.RADIO_DESCARGA_METROS ? 'dentro_zona' : 'fuera_zona_descarga');
      }
      tablaPuertas.appendChild(fila);
    });
  }

  function pedir(timeoutMs) {
    anotar('', 'Geo.obtenerPosicion(' + timeoutMs + ')…');
    Geo.obtenerPosicion(timeoutMs)
      .then(function (posicion) {
        anotar('ok', '→ ' + JSON.stringify(posicion));
        return leerPuertas().then(function (puertas) {
          pintarPuertas(posicion, puertas);
        });
      })
      .catch(function (motivo) {
        var texto = motivo instanceof Error ? motivo.message : motivo;
        anotar('error', 'rechazó con: ' + texto + (motivo === 'TIMEOUT' ? ' → la vista pasaría al Plan B' : ''));
      });
  }

  var acciones = {
    posicion: function () {
      pedir(Number(campoTimeout.value) || 10000);
    },
    forzarTimeout: function () {
      pedir(1);
    }
  };

  document.addEventListener('click', function (evento) {
    var boton = evento.target.closest('[data-accion]');
    if (boton) {
      acciones[boton.dataset.accion]();
    }
  });
})();
