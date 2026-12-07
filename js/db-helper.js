/*
 * db-helper.js · Módulo 2 · Persistencia IndexedDB y patrón Outbox
 *
 * Script clásico: expone el objeto global `DB` colgado de `self`, para que
 * funcione igual en la página (window) y en el Service Worker (importScripts).
 * No toca el DOM. Toda función asíncrona regresa una Promesa.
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
   * Corre UNA operación dentro de una transacción y regresa su resultado.
   * - `operacion(store)` recibe el IDBObjectStore y regresa la IDBRequest.
   * - Resuelve en `tx.oncomplete` (cuando los datos ya quedaron confirmados
   *   en disco) y NO en `request.onsuccess`, que corre antes del commit y
   *   podría avisar "listo" de algo que luego se aborta.
   * - Rechaza en `tx.onerror` / `tx.onabort`. Los errores que IndexedDB lanza
   *   al instante (store inexistente, objeto sin la clave) también rechazan,
   *   porque ocurren dentro del `.then`.
   */
  function ejecutar(nombreStore, modo, operacion) {
    return DB.abrir().then(function (bd) {
      return new Promise(function (resolve, reject) {
        var tx;
        var peticion;

        try {
          tx = bd.transaction(nombreStore, modo);
          peticion = operacion(tx.objectStore(nombreStore));
        } catch (error) {
          reject(falla(nombreStore, error));
          return;
        }

        tx.oncomplete = function () {
          resolve(peticion.result);
        };
        tx.onerror = function () {
          reject(falla(nombreStore, tx.error));
        };
        tx.onabort = function () {
          reject(falla(nombreStore, tx.error));
        };
      });
    });
  }

  // Error legible que dice en qué store pasó y por qué.
  function falla(nombreStore, causa) {
    var detalle = causa && causa.message ? ': ' + causa.message : '';
    return new Error('Falló la operación en ' + nombreStore + detalle);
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
