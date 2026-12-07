/*
 * pruebas/db.js · Página de prueba de las funciones de DB (Módulo 2, Issue #20)
 *
 * Cada botón de db.html llama a una función de `DB` y muestra en la bitácora
 * lo que regresó o el error con el que rechazó. Sirve para demostrar el
 * módulo en la defensa y para sacar las capturas del README.
 * Todo con Promesas (.then / .catch), sin librerías. Los datos se pintan con
 * textContent, nunca con innerHTML.
 */
(function () {
  'use strict';

  var STORES = [
    'padron_asistentes',
    'proveedores_logistica',
    'outbox_accesos',
    'outbox_logistica_encuestas'
  ];

  var campoStore = document.getElementById('store');
  var campoClave = document.getElementById('clave');
  var campoIndice = document.getElementById('indice');
  var campoValor = document.getElementById('valor');
  var bitacora = document.getElementById('bitacora');
  var estado = document.getElementById('estado');

  // ---------- bitácora ----------

  function formato(valor) {
    if (valor === undefined) {
      return 'undefined (no hay registro con esa clave)';
    }
    return JSON.stringify(valor, null, 2);
  }

  function pintar(tipo, titulo, detalle) {
    var registro = document.createElement('article');
    registro.className = 'registro ' + tipo;

    var cabecera = document.createElement('div');
    cabecera.className = 'cabecera';
    cabecera.textContent = (tipo === 'ok' ? '✅ ' : tipo === 'error' ? '❌ ' : 'ℹ️ ') + titulo;

    var hora = document.createElement('span');
    hora.className = 'hora';
    hora.textContent = new Date().toLocaleTimeString('es-MX');
    cabecera.appendChild(hora);

    var cuerpo = document.createElement('pre');
    cuerpo.textContent = detalle;

    registro.appendChild(cabecera);
    registro.appendChild(cuerpo);
    bitacora.insertBefore(registro, bitacora.firstChild);
  }

  /**
   * Corre `hacer()` (que regresa una Promesa) y deja el resultado en la
   * bitácora. Regresa Promise<{ ok, valor | error }> y nunca rechaza, para
   * poder encadenar pasos de una demostración.
   * Si `esperaError` es true, un rechazo se muestra en verde: es lo correcto.
   */
  function correr(titulo, hacer, esperaError) {
    var inicio = Date.now();
    return Promise.resolve()
      .then(hacer)
      .then(
        function (valor) {
          var ms = Date.now() - inicio;
          pintar(esperaError ? 'error' : 'ok', titulo, formato(valor) + '\n(' + ms + ' ms)');
          return { ok: true, valor: valor };
        },
        function (error) {
          var mensaje = error && error.message ? error.message : String(error);
          if (esperaError) {
            pintar('ok', titulo + ' → bloqueado, como debe ser', mensaje);
          } else {
            pintar('error', titulo, mensaje);
          }
          return { ok: false, error: mensaje };
        }
      );
  }

  // ---------- datos de ejemplo ----------

  function folioNuevo(prefijo) {
    return prefijo + '-' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 90 + 10);
  }

  function accesoDeEjemplo(estatus) {
    return {
      folioCheckIn: folioNuevo('CI'),
      folioBoleto: 'B-' + Math.floor(Math.random() * 900 + 100),
      idSala: 'S1',
      timestampIngreso: new Date().toISOString(),
      fotoGafeteBase64: '',
      metodoValidacion: 'padron_local',
      estatusSync: estatus
    };
  }

  function encuestaDeEjemplo() {
    return {
      folioRegistro: folioNuevo('R'),
      tipoRegistro: 'encuesta_salida',
      calificacionEstrellas: 5,
      estatusSync: 'pendiente'
    };
  }

  function usarFolio(store, clave) {
    campoStore.value = store;
    campoClave.value = clave;
    llenarIndices();
  }

  // ---------- parámetros ----------

  function llenarStores() {
    STORES.forEach(function (nombre) {
      var opcion = document.createElement('option');
      opcion.value = nombre;
      opcion.textContent = nombre;
      campoStore.appendChild(opcion);
    });
    campoStore.value = 'outbox_accesos';
  }

  // Los índices se leen de la base real, no de una lista copiada aquí.
  function llenarIndices() {
    var nombre = campoStore.value;
    return DB.abrir().then(function (bd) {
      var indices = Array.prototype.slice.call(
        bd.transaction(nombre, 'readonly').objectStore(nombre).indexNames
      );
      campoIndice.textContent = '';
      if (indices.length === 0) {
        var vacio = document.createElement('option');
        vacio.value = '';
        vacio.textContent = '(este store no tiene índices)';
        campoIndice.appendChild(vacio);
        return;
      }
      indices.forEach(function (indice) {
        var opcion = document.createElement('option');
        opcion.value = indice;
        opcion.textContent = indice;
        campoIndice.appendChild(opcion);
      });
    });
  }

  function mostrarEstado() {
    return DB.abrir().then(function (bd) {
      estado.textContent = '';
      var negrita = document.createElement('b');
      negrita.textContent = bd.name + ' v' + bd.version;
      estado.appendChild(negrita);
      estado.appendChild(
        document.createTextNode(' · ' + bd.objectStoreNames.length + ' stores · conexión abierta')
      );
    });
  }

  function pedirClave() {
    var clave = campoClave.value.trim();
    if (!clave) {
      return Promise.reject(new Error('Escribe una clave (folio) en el campo "Clave" o guarda un registro de ejemplo.'));
    }
    return Promise.resolve(clave);
  }

  // ---------- acciones ----------

  // pruebas/ comparte origen con la app: esta es la base REAL. Antes de
  // borrarla se avisa cuántos registros del outbox se perderían.
  function confirmarBorrado() {
    return Promise.all([
      DB.pendientes('outbox_accesos'),
      DB.pendientes('outbox_logistica_encuestas')
    ]).then(function (listas) {
      var total = listas[0].length + listas[1].length;
      return window.confirm(
        'Esto borra la base real de la app (' + DB.NOMBRE_BD + ') en este navegador.\n' +
        'Registros pendientes de sincronizar que se perderían: ' + total + '.\n\n¿Borrar?'
      );
    });
  }

  function borrarBD() {
    return confirmarBorrado().then(function (confirmado) {
      return confirmado ? eliminarBD() : 'Cancelado: no se borró nada.';
    });
  }

  function eliminarBD() {
    return new Promise(function (resolve, reject) {
      var peticion = indexedDB.deleteDatabase(DB.NOMBRE_BD);
      peticion.onsuccess = function () {
        resolve('Base ' + DB.NOMBRE_BD + ' eliminada. La próxima llamada la vuelve a crear vacía.');
      };
      peticion.onerror = function () {
        reject(new Error('No se pudo borrar la base'));
      };
      peticion.onblocked = function () {
        pintar('info', 'Borrar base', 'Hay otra pestaña con la base abierta; ciérrala y se completará.');
      };
    });
  }

  function resumen() {
    var resultado = {};
    return STORES.reduce(function (cadena, nombre) {
      return cadena
        .then(function () {
          return DB.obtenerTodos(nombre);
        })
        .then(function (registros) {
          var fila = { total: registros.length };
          var porEstatus = {};
          registros.forEach(function (registro) {
            if (registro.estatusSync) {
              porEstatus[registro.estatusSync] = (porEstatus[registro.estatusSync] || 0) + 1;
            }
          });
          if (Object.keys(porEstatus).length) {
            fila.porEstatusSync = porEstatus;
          }
          resultado[nombre] = fila;
        });
    }, Promise.resolve()).then(function () {
      return resultado;
    });
  }

  var acciones = {
    abrir: function () {
      return correr('DB.abrir()', function () {
        return DB.abrir().then(function (bd) {
          return {
            nombre: bd.name,
            version: bd.version,
            stores: Array.prototype.slice.call(bd.objectStoreNames)
          };
        });
      }).then(mostrarEstado);
    },

    guardarPendiente: function () {
      var objeto = accesoDeEjemplo('pendiente');
      return correr("DB.guardar('outbox_accesos', " + objeto.folioCheckIn + ')', function () {
        return DB.guardar('outbox_accesos', objeto);
      }).then(function (r) {
        if (r.ok) {
          usarFolio('outbox_accesos', r.valor);
        }
      });
    },

    guardarDuplicado: function () {
      var objeto = accesoDeEjemplo('duplicado_bloqueado');
      return correr("DB.guardar('outbox_accesos', " + objeto.folioCheckIn + ' · duplicado_bloqueado)', function () {
        return DB.guardar('outbox_accesos', objeto);
      }).then(function (r) {
        if (r.ok) {
          usarFolio('outbox_accesos', r.valor);
        }
      });
    },

    guardarEncuesta: function () {
      var objeto = encuestaDeEjemplo();
      return correr("DB.guardar('outbox_logistica_encuestas', " + objeto.folioRegistro + ')', function () {
        return DB.guardar('outbox_logistica_encuestas', objeto);
      }).then(function (r) {
        if (r.ok) {
          usarFolio('outbox_logistica_encuestas', r.valor);
        }
      });
    },

    obtener: function () {
      return pedirClave().then(
        function (clave) {
          return correr("DB.obtener('" + campoStore.value + "', '" + clave + "')", function () {
            return DB.obtener(campoStore.value, clave);
          });
        },
        function (error) {
          pintar('error', 'DB.obtener', error.message);
        }
      );
    },

    obtenerTodos: function () {
      return correr("DB.obtenerTodos('" + campoStore.value + "')", function () {
        return DB.obtenerTodos(campoStore.value);
      });
    },

    buscarPorIndice: function () {
      var store = campoStore.value;
      var indice = campoIndice.value;
      var valor = campoValor.value.trim();
      return correr(
        "DB.buscarPorIndice('" + store + "', '" + indice + "', " + (valor ? "'" + valor + "'" : 'vacío') + ')',
        function () {
          return DB.buscarPorIndice(store, indice, valor === '' ? undefined : valor);
        }
      );
    },

    pendientes: function () {
      return correr("DB.pendientes('" + campoStore.value + "')", function () {
        return DB.pendientes(campoStore.value);
      });
    },

    marcarSincronizado: function () {
      return pedirClave().then(
        function (clave) {
          return correr("DB.marcarSincronizado('" + campoStore.value + "', '" + clave + "')", function () {
            return DB.marcarSincronizado(campoStore.value, clave);
          });
        },
        function (error) {
          pintar('error', 'DB.marcarSincronizado', error.message);
        }
      );
    },

    actualizar: function () {
      var store = campoStore.value;
      return pedirClave().then(
        function (clave) {
          return correr("DB.actualizar('" + store + "', " + clave + ' · nota editada)', function () {
            return DB.obtener(store, clave).then(function (registro) {
              if (!registro) {
                throw new Error('No existe el registro ' + clave + ' en ' + store);
              }
              registro.nota = 'editado ' + new Date().toLocaleTimeString('es-MX');
              return DB.actualizar(store, registro);
            });
          });
        },
        function (error) {
          pintar('error', 'DB.actualizar', error.message);
        }
      );
    },

    cargarPadron: function () {
      return correr("DB.cargarPadron('../data/')", function () {
        return DB.cargarPadron('../data/');
      });
    },

    resumen: function () {
      return correr('Resumen de stores', resumen);
    },

    // Los 5 pasos de la regla RN-07, uno tras otro.
    demoRN07: function () {
      var objeto = accesoDeEjemplo('pendiente');
      var clave = objeto.folioCheckIn;
      pintar('info', 'Demo RN-07', 'Un registro sincronizado ya no se puede editar. Se guarda, se sincroniza y se intenta editar.');

      return correr('1) DB.guardar → ' + clave + ' queda pendiente', function () {
        return DB.guardar('outbox_accesos', objeto);
      })
        .then(function () {
          usarFolio('outbox_accesos', clave);
          return correr('2) DB.pendientes → debe incluir ' + clave, function () {
            return DB.pendientes('outbox_accesos');
          });
        })
        .then(function () {
          return correr('3) DB.marcarSincronizado → ' + clave, function () {
            return DB.marcarSincronizado('outbox_accesos', clave);
          });
        })
        .then(function () {
          return correr('4) DB.pendientes → ya no debe incluir ' + clave, function () {
            return DB.pendientes('outbox_accesos');
          });
        })
        .then(function () {
          return correr(
            '5) DB.actualizar sobre ' + clave + ' (intento de edición)',
            function () {
              return DB.actualizar('outbox_accesos', {
                folioCheckIn: clave,
                folioBoleto: objeto.folioBoleto,
                idSala: 'EDITADO',
                estatusSync: 'pendiente'
              });
            },
            true
          );
        });
    },

    borrarBD: function () {
      return correr('Borrar base de datos', borrarBD)
        .then(function (r) {
          if (!r.ok || String(r.valor).indexOf('Cancelado') === 0) {
            return;
          }
          campoClave.value = '';
          estado.textContent = 'Base eliminada. Pulsa cualquier botón para volver a crearla.';
        });
    },

    limpiar: function () {
      bitacora.textContent = '';
      return Promise.resolve();
    }
  };

  // ---------- arranque ----------

  document.addEventListener('click', function (evento) {
    var boton = evento.target.closest('button[data-accion]');
    if (!boton || !acciones[boton.dataset.accion]) {
      return;
    }
    boton.disabled = true;
    acciones[boton.dataset.accion]().then(
      function () {
        boton.disabled = false;
      },
      function (error) {
        boton.disabled = false;
        pintar('error', boton.dataset.accion, error && error.message ? error.message : String(error));
      }
    );
  });

  campoStore.addEventListener('change', function () {
    llenarIndices();
  });

  llenarStores();
  mostrarEstado()
    .then(llenarIndices)
    .catch(function (error) {
      estado.textContent = 'No se pudo abrir la base: ' + error.message;
      pintar('error', 'Arranque', error.message);
    });
})();
