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
