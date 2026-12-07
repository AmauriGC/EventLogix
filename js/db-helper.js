/*
 * db-helper.js · Módulo 2 · Persistencia IndexedDB y patrón Outbox
 *
 * Script clásico: expone el objeto global `DB` colgado de `self`, para que
 * funcione igual en la página (window) y en el Service Worker (importScripts).
 * No toca el DOM. Toda función asíncrona regresa una Promesa.
 *
 * Uso dentro del Service Worker (sw.js):
 *   importScripts('./js/db-helper.js');   // en el nivel superior de sw.js
 *   ...
 *   self.DB.pendientes('outbox_accesos').then(...)   // p. ej. en el evento sync
 * - `importScripts` solo se permite mientras el SW se instala o arranca, así
 *   que va en el nivel superior de sw.js y NO dentro de un evento o de un
 *   `.then`. Con la ruta relativa `./js/db-helper.js` se resuelve contra la
 *   ubicación de sw.js.
 * - La página y el SW comparten la misma base `eventlogix-db`: lo que guarda
 *   uno lo ve el otro.
 * - `DB.abrir()` reutiliza una sola conexión; no la cierres con `close()`.
 */
(function (global) {
  'use strict';

  var NOMBRE_BD = 'eventlogix-db';
  var VERSION_BD = 1;

  // Los 4 Object Stores: los dos de catálogo (copia local del padrón) y los
  // dos outbox donde se guarda lo capturado sin red hasta que se sincroniza.
  var ESQUEMA = [
    { nombre: 'padron_asistentes', keyPath: 'folioBoleto', indices: [] },
    { nombre: 'proveedores_logistica', keyPath: 'idProveedor', indices: [] },
    {
      nombre: 'outbox_accesos',
      keyPath: 'folioCheckIn',
      indices: ['folioBoleto', 'idSala', 'estatusSync']
    },
    {
      nombre: 'outbox_logistica_encuestas',
      keyPath: 'folioRegistro',
      indices: ['tipoRegistro', 'estatusSync']
    }
  ];

  // Conexión abierta que se reutiliza para no abrir la base en cada llamada.
  var conexion = null;

  /**
   * Corre una operación dentro de UNA transacción y regresa su resultado.
   * - `operacion(store, control)` recibe el IDBObjectStore.
   *   · Caso simple (guardar, obtener...): regresa la IDBRequest y la
   *     Promesa resuelve con su `result`.
   *   · Caso leer-y-escribir (marcarSincronizado, actualizar): no regresa
   *     nada; lee con `store.get`, y dentro de su `onsuccess` decide. Como
   *     todo ocurre en la misma transacción, nadie puede colar un cambio
   *     entre la lectura y la escritura. Usa `control.resolverCon(valor)`
   *     para fijar lo que regresa la Promesa y `control.rechazarCon(error)`
   *     para cancelar la transacción (no se guarda nada) con su propio error.
   * - Resuelve en `tx.oncomplete` (cuando los datos ya quedaron confirmados
   *   en disco) y NO en `request.onsuccess`, que corre antes del commit y
   *   podría avisar "listo" de algo que luego se aborta.
   * - Rechaza en `tx.onerror` / `tx.onabort`. Los errores que IndexedDB lanza
   *   al instante (store inexistente, objeto sin la clave) también rechazan.
   */
  function ejecutar(nombreStore, modo, operacion) {
    return DB.abrir().then(function (bd) {
      return new Promise(function (resolve, reject) {
        var tx;
        var peticion;
        var resultado;
        var errorPropio = null;

        var control = {
          resolverCon: function (valor) {
            resultado = valor;
          },
          rechazarCon: function (error) {
            errorPropio = error;
            tx.abort();
          }
        };

        try {
          tx = bd.transaction(nombreStore, modo);
          peticion = operacion(tx.objectStore(nombreStore), control);
        } catch (error) {
          reject(falla(nombreStore, error));
          return;
        }

        tx.oncomplete = function () {
          resolve(peticion ? peticion.result : resultado);
        };
        tx.onerror = function () {
          reject(errorPropio || falla(nombreStore, tx.error));
        };
        tx.onabort = function () {
          reject(errorPropio || falla(nombreStore, tx.error));
        };
      });
    });
  }

  // Error legible que dice en qué store pasó y por qué.
  function falla(nombreStore, causa) {
    var detalle = causa && causa.message ? ': ' + causa.message : '';
    return new Error('Falló la operación en ' + nombreStore + detalle);
  }

  // Lee un JSON por fetch y regresa Promise<valor>. Ruta relativa (./): en la
  // página se resuelve contra index.html y en el SW contra sw.js.
  function leerJSON(ruta) {
    return global.fetch(ruta).then(
      function (respuesta) {
        if (!respuesta.ok) {
          throw new Error('No se pudo leer ' + ruta + ' (HTTP ' + respuesta.status + ')');
        }
        return respuesta.json().catch(function () {
          throw new Error(ruta + ' no es un JSON válido');
        });
      },
      function (error) {
        throw new Error('No se pudo leer ' + ruta + ': ' + (error && error.message ? error.message : error));
      }
    );
  }

  // Revisa que el JSON sea un arreglo y que cada elemento traiga su clave,
  // ANTES de escribir nada. Así un dato malo no deja el padrón a medias.
  function validarLista(lista, ruta, campoClave) {
    if (!Array.isArray(lista)) {
      throw new Error(ruta + ' debe ser un arreglo de objetos');
    }
    lista.forEach(function (elemento, posicion) {
      var clave = elemento && elemento[campoClave];
      if (clave === undefined || clave === null || clave === '') {
        throw new Error(ruta + ': el elemento ' + posicion + ' no tiene ' + campoClave);
      }
    });
  }

  var DB = {
    NOMBRE_BD: NOMBRE_BD,
    VERSION_BD: VERSION_BD,

    /**
     * Abre la base `eventlogix-db` y regresa Promise<IDBDatabase>.
     * - onupgradeneeded: corre solo al crear la base o al subir la versión;
     *   es el ÚNICO lugar donde se crean los Object Stores.
     * - onsuccess: resuelve con la conexión.
     * - onerror / onblocked: rechazan con un Error legible.
     */
    abrir: function () {
      if (conexion) {
        return Promise.resolve(conexion);
      }

      return new Promise(function (resolve, reject) {
        if (!global.indexedDB) {
          reject(new Error('IndexedDB no está disponible en este navegador'));
          return;
        }

        var peticion = global.indexedDB.open(NOMBRE_BD, VERSION_BD);

        peticion.onupgradeneeded = function () {
          DB._crearStores(peticion.result);
          // Si algo falla creando los stores, la transacción de versión se
          // aborta y onerror rechaza la Promesa; no queda una base a medias.
        };

        peticion.onsuccess = function () {
          var bd = peticion.result;

          // Si otra pestaña sube la versión, cerramos para no bloquearla
          // y la próxima llamada a abrir() volverá a abrir la base.
          bd.onversionchange = function () {
            bd.close();
            conexion = null;
          };

          conexion = bd;
          resolve(bd);
        };

        peticion.onerror = function () {
          var causa = peticion.error && peticion.error.message;
          reject(new Error('No se pudo abrir la base ' + NOMBRE_BD + (causa ? ': ' + causa : '')));
        };

        peticion.onblocked = function () {
          reject(new Error('La base ' + NOMBRE_BD + ' está bloqueada por otra pestaña abierta'));
        };
      });
    },

    /**
     * Guarda (o reemplaza) un objeto en el store. Usa `put`: si ya existe una
     * entrada con la misma clave la sobrescribe. Regresa Promise<clave>.
     */
    guardar: function (nombreStore, objeto) {
      return ejecutar(nombreStore, 'readwrite', function (store) {
        return store.put(objeto);
      });
    },

    /**
     * Busca un objeto por su clave. Regresa Promise<objeto | undefined>;
     * si no existe resuelve con `undefined` (no es un error).
     */
    obtener: function (nombreStore, clave) {
      return ejecutar(nombreStore, 'readonly', function (store) {
        return store.get(clave);
      });
    },

    /**
     * Regresa todos los objetos de un store como Promise<Array>.
     * Si el store está vacío resuelve con un arreglo vacío.
     */
    obtenerTodos: function (nombreStore) {
      return ejecutar(nombreStore, 'readonly', function (store) {
        return store.getAll();
      });
    },

    /**
     * Regresa los objetos cuyo campo indexado vale `valor`, como
     * Promise<Array>. Ej.: DB.buscarPorIndice('outbox_accesos',
     * 'folioBoleto', 'B-100') trae todos los intentos de ese boleto.
     *
     * OJO: IndexedDB trata `getAll(undefined)` como "tráeme todo". Para que un
     * valor que se quedó sin definir no devuelva toda la tabla por error,
     * aquí se rechaza.
     */
    buscarPorIndice: function (nombreStore, indice, valor) {
      if (valor === undefined || valor === null) {
        return Promise.reject(
          new Error('buscarPorIndice necesita un valor para el índice ' + indice + ' de ' + nombreStore)
        );
      }

      return ejecutar(nombreStore, 'readonly', function (store) {
        return store.index(indice).getAll(valor);
      });
    },

    /**
     * Regresa los registros de un outbox que todavía faltan por enviar:
     * solo los que tienen `estatusSync === 'pendiente'`. Ignora a propósito
     * los `sincronizado` (ya se enviaron) y los `duplicado_bloqueado`
     * (bitácora local de intentos de doble check-in que el sync no debe
     * mandar, decisión D2). Es lo que lee `Sync.sincronizarOutbox()`.
     *
     * Solo aplica a los stores outbox, que son los que tienen el índice
     * `estatusSync`; con un store de catálogo rechaza con un error claro.
     */
    pendientes: function (nombreStore) {
      return DB.buscarPorIndice(nombreStore, 'estatusSync', 'pendiente');
    },

    /**
     * Pasa un registro del outbox de 'pendiente' a 'sincronizado' y guarda
     * `fechaSync` (ISO 8601). Lo llama el sync cuando la API confirma el envío.
     * Regresa Promise<objeto actualizado>. Es idempotente: si ya estaba
     * sincronizado conserva su `fechaSync` original y resuelve igual, para que
     * un reintento del sync no falle. Rechaza si el registro no existe o si es un
     * 'duplicado_bloqueado'.
     */
    marcarSincronizado: function (nombreStore, clave) {
      return ejecutar(nombreStore, 'readwrite', function (store, control) {
        var lectura = store.get(clave);

        lectura.onsuccess = function () {
          var registro = lectura.result;

          if (!registro) {
            control.rechazarCon(
              new Error('No existe el registro ' + clave + ' en ' + nombreStore)
            );
            return;
          }

          // Un intento duplicado es bitácora local: nunca se envía (D2).
          if (registro.estatusSync === 'duplicado_bloqueado') {
            control.rechazarCon(
              new Error('El registro ' + clave + ' es un duplicado bloqueado y no se puede sincronizar')
            );
            return;
          }

          if (registro.estatusSync !== 'sincronizado') {
            registro.estatusSync = 'sincronizado';
            registro.fechaSync = new Date().toISOString();
            store.put(registro);
          }

          control.resolverCon(registro);
        };
      });
    },

    /**
     * Actualiza un registro que ya existe. RN-07: si el registro guardado ya
     * está 'sincronizado' NO se puede editar y la Promesa rechaza; no se
     * escribe nada. Regresa Promise<clave>. Rechaza también si no existe
     * (para crear registros nuevos se usa `guardar`).
     *
     * La revisión se hace sobre lo que hay GUARDADO, no sobre el objeto que
     * llega: así no se puede saltar la regla mandando `estatusSync: 'pendiente'`.
     * El `estatusSync` guardado se conserva: `actualizar` no lo puede cambiar.
     */
    actualizar: function (nombreStore, objeto) {
      return ejecutar(nombreStore, 'readwrite', function (store, control) {
        var clave = objeto && objeto[store.keyPath];
        var lectura = store.get(clave);

        lectura.onsuccess = function () {
          var guardado = lectura.result;

          if (!guardado) {
            control.rechazarCon(
              new Error('No existe el registro ' + clave + ' en ' + nombreStore + ' para actualizar')
            );
            return;
          }

          if (guardado.estatusSync === 'sincronizado') {
            control.rechazarCon(
              new Error('El registro ' + clave + ' ya está sincronizado y no se puede editar (RN-07)')
            );
            return;
          }

          // El estatus solo lo cambia marcarSincronizado: se conserva el guardado.
          if (guardado.estatusSync !== undefined) {
            objeto.estatusSync = guardado.estatusSync;
          }

          var escritura = store.put(objeto);
          escritura.onsuccess = function () {
            control.resolverCon(escritura.result);
          };
        };
      });
    },

    /**
     * Copia el padrón del evento a IndexedDB para poder trabajar sin red:
     * lee asistentes.json -> padron_asistentes y
     * proveedores.json -> proveedores_logistica.
     * `rutaBase` es la carpeta de esos archivos, con la diagonal final; por
     * defecto './data/'. `fetch` la resuelve contra la URL de quien llama, así
     * que una página en una subcarpeta debe mandar la suya (p. ej. '../data/').
     * Regresa Promise<{ asistentes: n, proveedores: m }> con cuántos guardó.
     *
     * - Todo o nada: primero lee y valida los dos archivos; solo si están bien
     *   escribe, y los dos stores en UNA transacción. Si algo falla no queda
     *   un padrón a medias.
     * - Se puede llamar varias veces: usa `put`, así que actualiza lo que ya
     *   estaba y agrega lo nuevo, sin duplicar. No borra lo que ya no venga
     *   en el JSON.
     * - Funciona en la página y en el SW (usa `fetch`, no el DOM).
     */
    cargarPadron: function (rutaBase) {
      var base = rutaBase || './data/';
      var rutaAsistentes = base + 'asistentes.json';
      var rutaProveedores = base + 'proveedores.json';

      return Promise.all([
        leerJSON(rutaAsistentes),
        leerJSON(rutaProveedores)
      ]).then(function (archivos) {
        var asistentes = archivos[0];
        var proveedores = archivos[1];

        validarLista(asistentes, rutaAsistentes, 'folioBoleto');
        validarLista(proveedores, rutaProveedores, 'idProveedor');

        return DB.abrir().then(function (bd) {
          return new Promise(function (resolve, reject) {
            var tx;

            try {
              tx = bd.transaction(['padron_asistentes', 'proveedores_logistica'], 'readwrite');
              asistentes.forEach(function (asistente) {
                tx.objectStore('padron_asistentes').put(asistente);
              });
              proveedores.forEach(function (proveedor) {
                tx.objectStore('proveedores_logistica').put(proveedor);
              });
            } catch (error) {
              // Un put pudo fallar a mitad del bucle (p. ej. clave de tipo no
              // válido). Sin abort, la transacción confirmaría los anteriores.
              if (tx) {
                tx.abort();
              }
              reject(falla('el padrón', error));
              return;
            }

            tx.oncomplete = function () {
              resolve({ asistentes: asistentes.length, proveedores: proveedores.length });
            };
            tx.onerror = function () {
              reject(falla('el padrón', tx.error));
            };
            tx.onabort = function () {
              reject(falla('el padrón', tx.error));
            };
          });
        });
      });
    },

    /**
     * Crea los 4 Object Stores con su keyPath e índices (docs/contratos.md §3).
     * Se llama solo desde onupgradeneeded, que es el único lugar donde
     * IndexedDB permite crear stores. Si un store ya existe no se vuelve a
     * crear, así una futura subida de versión puede agregar stores nuevos
     * sin tocar los viejos.
     */
    _crearStores: function (bd) {
      ESQUEMA.forEach(function (definicion) {
        if (bd.objectStoreNames.contains(definicion.nombre)) {
          return;
        }

        var store = bd.createObjectStore(definicion.nombre, { keyPath: definicion.keyPath });

        definicion.indices.forEach(function (indice) {
          // Cada índice se llama igual que el campo que indexa.
          store.createIndex(indice, indice, { unique: false });
        });
      });
    }
  };

  global.DB = DB;
})(self);
