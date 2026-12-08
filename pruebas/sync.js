/*
 * pruebas/sync.js · Página de prueba de sync-helper.js (Módulo 3)
 *
 * Guarda registros de prueba en el outbox REAL (folios TEST-...), los manda
 * a MockAPI con Sync y muestra los avisos de Sync.alTerminar. Al final se
 * pueden borrar de la API los registros TEST.
 */
(function () {
  'use strict';

  var bitacora = document.getElementById('bitacora');
  var estado = document.getElementById('estado');

  function anotar(clase, texto) {
    var linea = document.createElement('div');
    linea.className = clase;
    linea.textContent = new Date().toLocaleTimeString() + '  ' + texto;
    bitacora.prepend(linea);
  }

  function pintarEstado() {
    estado.textContent =
      'Red: ' + (navigator.onLine ? 'en línea' : 'sin red') +
      ' · SyncManager: ' + ('SyncManager' in window ? 'sí (Background Sync)' : 'no (respaldo online)') +
      ' · SW: ' + (navigator.serviceWorker && navigator.serviceWorker.controller ? 'controla la página' : 'todavía no controla (recarga)');
  }

  function folio(prefijo) {
    return 'TEST-' + prefijo + '-' + Date.now();
  }

  // Foto de verdad, chica: un dibujo en canvas a 600 px, JPEG 0.7.
  function fotoChica() {
    var lienzo = document.createElement('canvas');
    lienzo.width = 600;
    lienzo.height = 400;
    var ctx = lienzo.getContext('2d');
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(0, 0, 600, 400);
    ctx.fillStyle = '#fff';
    ctx.font = '48px sans-serif';
    ctx.fillText('Foto de prueba', 140, 215);
    return lienzo.toDataURL('image/jpeg', 0.7);
  }

  // "Foto" de ~120 KB en base64 para forzar la regla D7 (no es una imagen real).
  function fotoGrande() {
    return 'data:image/jpeg;base64,' + new Array(120 * 1024 + 1).join('A');
  }

  function guardarAcceso(foto) {
    var registro = {
      folioCheckIn: folio('CHK'),
      folioBoleto: 'TEST-BOL',
      idSala: 'SALA-TEST',
      timestampIngreso: new Date().toISOString(),
      fotoGafeteBase64: foto,
      metodoValidacion: 'padron_local',
      estatusSync: 'pendiente'
    };
    return DB.guardar('outbox_accesos', registro).then(function () {
      anotar('ok', 'Guardado ' + registro.folioCheckIn + ' (~' + Math.round(foto.length / 1024) + ' KB de foto)');
    });
  }

  function guardarEncuesta() {
    var registro = {
      folioRegistro: folio('ENC'),
      tipoRegistro: 'encuesta_salida',
      calificacionEstrellas: 5,
      comentario: 'Prueba de sync',
      timestamp: new Date().toISOString(),
      estatusSync: 'pendiente'
    };
    return DB.guardar('outbox_logistica_encuestas', registro).then(function () {
      anotar('ok', 'Guardado ' + registro.folioRegistro);
    });
  }

  // Trae de la API los registros de prueba (folio TEST-...) de un recurso.
  function registrosTest(recurso) {
    return fetch(Sync.API_URL + '/' + recurso)
      .then(function (respuesta) {
        if (!respuesta.ok) {
          throw new Error('HTTP ' + respuesta.status);
        }
        return respuesta.json();
      })
      .then(function (lista) {
        return lista.filter(function (item) {
          var f = String(item.folioCheckIn || item.folioRegistro || '');
          return f.indexOf('TEST-') === 0;
        });
      });
  }

  function verApi() {
    return Promise.all([registrosTest('accesos'), registrosTest('logistica')]).then(function (listas) {
      anotar('', 'API accesos: ' + listas[0].length + ' · logistica: ' + listas[1].length);
      listas[0].concat(listas[1]).forEach(function (item) {
        var foto = item.fotoGafeteBase64 || item.evidenciaFotoBase64;
        anotar('', '  ' + (item.folioCheckIn || item.folioRegistro) +
          ' · foto: ' + (foto ? Math.round(foto.length / 1024) + ' KB' : 'null') +
          ' · fotoSoloLocal: ' + item.fotoSoloLocal);
      });
    });
  }

  function limpiarApi() {
    var recursos = ['accesos', 'logistica'];
    return Promise.all(recursos.map(function (recurso) {
      return registrosTest(recurso).then(function (lista) {
        return Promise.all(lista.map(function (item) {
          return fetch(Sync.API_URL + '/' + recurso + '/' + item.id, { method: 'DELETE' });
        })).then(function (borrados) {
          return borrados.length;
        });
      });
    })).then(function (cuantos) {
      anotar('ok', 'Borrados de la API: ' + cuantos[0] + ' accesos y ' + cuantos[1] + ' de logística');
    });
  }

  var acciones = {
    accesoChico: function () { return guardarAcceso(fotoChica()); },
    accesoGrande: function () { return guardarAcceso(fotoGrande()); },
    encuesta: guardarEncuesta,
    pendientes: function () {
      return Promise.all([DB.pendientes('outbox_accesos'), DB.pendientes('outbox_logistica_encuestas')])
        .then(function (listas) {
          anotar('', 'Pendientes: ' + listas[0].length + ' accesos, ' + listas[1].length + ' logística/encuestas');
        });
    },
    encolar: function () {
      return Sync.encolar().then(function () {
        anotar('ok', 'Sync.encolar() listo ' + ('SyncManager' in window
          ? '(sync registrado; el SW envía cuando haya red)'
          : '(sin SyncManager: se envió desde la página si había red)'));
      });
    },
    sincronizar: function () {
      return Sync.sincronizarOutbox().then(function (resultado) {
        anotar(resultado.fallidos ? 'error' : 'ok', 'sincronizarOutbox → enviados: ' + resultado.enviados + ', fallidos: ' + resultado.fallidos);
      });
    },
    verApi: verApi,
    limpiarApi: limpiarApi
  };

  document.addEventListener('click', function (evento) {
    var boton = evento.target.closest('[data-accion]');
    if (!boton) {
      return;
    }
    acciones[boton.dataset.accion]().catch(function (error) {
      anotar('error', boton.textContent + ' falló: ' + (error && error.message ? error.message : error));
    });
  });

  Sync.alTerminar(function (mensaje) {
    anotar('aviso', 'Sync.alTerminar → ' + JSON.stringify(mensaje));
  });

  // Se registra el SW de la app (alcance: la carpeta de la app) para que
  // Sync.encolar tenga a quién pedirle el evento sync.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('../sw.js', { scope: '../' }).then(pintarEstado);
  }
  window.addEventListener('online', pintarEstado);
  window.addEventListener('offline', pintarEstado);
  pintarEstado();
})();
