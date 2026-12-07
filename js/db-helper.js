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

        peticion.onupgradeneeded = function (evento) {
          DB._crearStores(peticion.result, evento.oldVersion);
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
     * Crea los Object Stores. Se llama solo desde onupgradeneeded.
     * (Los 4 stores con sus keyPath e índices se agregan en el Issue #13.)
     */
    _crearStores: function (bd, versionAnterior) {
      void bd;
      void versionAnterior;
    }
  };

  global.DB = DB;
})(self);
