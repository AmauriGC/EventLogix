# Contratos entre módulos

> Lo que permite trabajar en paralelo: cada quien programa **contra estas funciones** aunque la del otro todavía no exista.
> **Si necesitas cambiar una firma, avísalo en el grupo antes** y actualiza este archivo en el mismo PR.

---

## 1. Decisiones de arquitectura

| Decisión | Motivo |
|---|---|
| **Scripts clásicos con un objeto global** (`DB`, `Camara`, `Geo`, `Sync`, `Reglas`, `App`), sin `import`/`export` | `sw.js` carga archivos con `importScripts()`, que no acepta módulos ES en todos los navegadores |
| Los helpers (`db-helper`, `sync-helper`, `camera-helper`, `geo-helper`) **no tocan el DOM** | Se reutilizan desde cualquier vista; `db-helper` y `sync-helper` además corren dentro del SW, que no tiene `document` |
| Todo se cuelga de `self` (`self.DB = {...}`) | `self` existe tanto en la página (`window`) como en el SW |
| Toda función asíncrona regresa una **Promesa** | Regla del profe: nada de `async`/`await` |
| Las vistas sí tocan el DOM y orquestan a los helpers | Separación: helpers = "cómo", vistas = "cuándo y qué mostrar" |
| Cachés con prefijo `eventlogix-` y base IndexedDB `eventlogix-db` | En `amaurigc.github.io` el dominio se comparte con otras PWAs (ver [`despliegue.md`](./despliegue.md)) |

## 2. Estructura de carpetas

```
/
├── index.html
├── manifest.json
├── sw.js                     Francisco (caché) · Cristian (sync)
├── README.md
├── .nojekyll
├── css/styles.css
├── icons/
│   ├── icon-192.png          exactamente 192x192
│   ├── icon-512.png          exactamente 512x512
│   └── apple-touch-icon.png  180x180
├── data/
│   ├── eventos.json
│   ├── asistentes.json
│   └── proveedores.json
├── js/
│   ├── app.js                Francisco
│   ├── db-helper.js          Maximiliano
│   ├── sync-helper.js        Cristian
│   ├── camera-helper.js      Cristian
│   ├── geo-helper.js         Cristian
│   ├── reglas.js             Viridiana
│   └── vistas/
│       ├── acceso.js         Viridiana
│       ├── proveedores.js    Cristian (D1; usa Reglas.validarZona y Reglas.requiereEvidencia)
│       ├── encuesta.js       Viridiana
│       └── tablero.js        Viridiana
├── docs/
└── (despliegue, Cristian) Dockerfile · docker-compose.yml · nginx.conf · .dockerignore · Jenkinsfile
```

---

## 3. `db-helper.js` → objeto global `DB`

**Dueño:** Maximiliano · Se usa en la página y en el SW.

| Función | Regresa | Notas |
|---|---|---|
| `DB.abrir()` | `Promise<IDBDatabase>` | Crea los 4 stores en `onupgradeneeded` |
| `DB.guardar(store, objeto)` | `Promise<clave>` | `put`; resuelve en `tx.oncomplete` |
| `DB.obtener(store, clave)` | `Promise<objeto \| undefined>` | |
| `DB.obtenerTodos(store)` | `Promise<Array>` | |
| `DB.buscarPorIndice(store, indice, valor)` | `Promise<Array>` | Ej. `outbox_accesos` por `folioBoleto` |
| `DB.pendientes(store)` | `Promise<Array>` | Solo `estatusSync === 'pendiente'` |
| `DB.marcarSincronizado(store, clave)` | `Promise` | Cambia a `'sincronizado'` y guarda `fechaSync` |
| `DB.actualizar(store, objeto)` | `Promise` | **Rechaza** si el registro ya está `'sincronizado'` (RN-07) |
| `DB.cargarPadron(rutaBase)` | `Promise` | Lee `asistentes.json` y `proveedores.json` y los guarda. `rutaBase` es opcional (por defecto `'./data/'`) |

### Object Stores

| Store | `keyPath` | Índices | Contenido |
|---|---|---|---|
| `padron_asistentes` | `folioBoleto` | — | Copia local de `asistentes.json` |
| `proveedores_logistica` | `idProveedor` | — | Copia local de `proveedores.json` |
| `outbox_accesos` | `folioCheckIn` | `folioBoleto`, `idSala`, `estatusSync` | `RegistroAcceso` |
| `outbox_logistica_encuestas` | `folioRegistro` | `tipoRegistro`, `estatusSync` | `EntregaLogisticaYEvaluacion` |

### Estados de `estatusSync`

```
             ┌─────────────┐  sync OK   ┌───────────────┐
 nuevo ────▶ │  pendiente  │ ─────────▶ │ sincronizado  │  🔒 ya no se edita (RN-07)
             └─────────────┘            └───────────────┘
 intento duplicado ──▶ duplicado_bloqueado   (bitácora local; el sync lo ignora · D2)
```

---

## 4. `camera-helper.js` → objeto global `Camara`

**Dueño:** Cristian

| Función | Regresa | Notas |
|---|---|---|
| `Camara.iniciar(videoEl, modo)` | `Promise<MediaStream>` | `modo`: `'user'` (gafete) o `'environment'` (proveedores). Rechaza con `'DENEGADO'` o `'NO_DISPONIBLE'` (mismos códigos que `Geo`) |
| `Camara.cambiar(videoEl, modo)` | `Promise<MediaStream>` | **Primero** hace `track.stop()` de todos los tracks |
| `Camara.detener()` | — | Apaga todos los tracks; llamarlo al salir de la vista |
| `Camara.capturar(videoEl, anchoMax)` | `Promise<string>` | Base64 JPEG calidad 0.7 desde un `<canvas>` oculto (RN-06) |

Constantes: `Camara.ANCHO_RETRATO = 600`, `Camara.ANCHO_LOGISTICA = 800`.
El `<video>` lo pone la vista y **siempre** lleva `autoplay playsinline muted`.

## 5. `geo-helper.js` → objeto global `Geo`

**Dueño:** Cristian

| Función | Regresa | Notas |
|---|---|---|
| `Geo.obtenerPosicion(timeoutMs)` | `Promise<{lat, lng, precisionMetros}>` | Rechaza con `'TIMEOUT'`, `'DENEGADO'` o `'NO_DISPONIBLE'` |
| `Geo.distanciaMetros(lat1, lng1, lat2, lng2)` | `number` | Fórmula de Haversine |

Constante: `Geo.RADIO_DESCARGA_METROS = 100` (RN-04).

## 6. `sync-helper.js` → objeto global `Sync`

**Dueño:** Cristian · Se usa en la página y en el SW (con `importScripts`), así la lógica de envío existe **una sola vez**.

| Función | Qué hace |
|---|---|
| `Sync.API_URL` | URL base de la API simulada (único lugar donde vive) |
| `Sync.sincronizarOutbox()` | Envía los pendientes de **ambos** outbox. Cada registro se envía y se marca por separado; resuelve con `{ enviados, fallidos, porStore }`. Si ya hay una corriendo, regresa la misma Promesa |
| `Sync.encolar()` | Registra `sync` con etiqueta `'sync-outbox'` (`Sync.ETIQUETA`). Sin `SyncManager` (iPhone), envía desde la página si hay red y escucha `online`. También se llama sola al abrir la app, por si quedaron pendientes (Chrome deja de reintentar un sync que falló varias veces). Regresa una Promesa que no rechaza |
| `Sync.alTerminar(callback)` | Llama a `callback(mensaje)` cuando el SW avisa por `postMessage` (o la página, en iPhone). Un mensaje por outbox que tuvo pendientes |

**Estrategia de reintento:** dentro del `Promise.all`, cada envío tiene su propio `.catch()`, así un registro que falla no tumba a los demás ni provoca reenvíos de los que ya llegaron. Si al final hubo fallidos, el evento `sync` rechaza para que el navegador reintente **solo esos**.

**Mensaje del SW a las pestañas:**

```js
{ tipo: 'SYNC_OK', store: 'outbox_accesos', cantidad: 3 }
{ tipo: 'SYNC_PARCIAL', store: 'outbox_logistica_encuestas', enviados: 2, fallidos: 1 }
```

### API

GitHub Pages solo sirve archivos; no acepta POST.

| Operación | Destino |
|---|---|
| Lectura del padrón (GET) | `./data/*.json` del propio repo |
| Escritura (POST) | MockAPI: `API_URL/accesos` y `API_URL/logistica` |

**Qué viaja en el POST:** todos los campos del modelo (§9) de ese outbox, con `null` en los que no apliquen (si falta uno, MockAPI lo rellena con datos inventados), más `fotoSoloLocal`. `estatusSync` no viaja.

**Fotos (D7):** MockAPI responde `413` si el cuerpo pasa de ~100 KB. Si el registro pesa más de `Sync.LIMITE_ENVIO` (90 KB) se manda con la foto en `null` y `fotoSoloLocal: true`; la foto sigue en IndexedDB.
| Tablero global (GET, Network First) | `API_URL/accesos` y `API_URL/logistica` (D6) |

## 7. `app.js` → objeto global `App`

**Dueño:** Francisco

| Función | Regresa |
|---|---|
| `App.prePermiso(titulo, motivo)` | `Promise`: **resuelve** con "Continuar"; **rechaza** con `'CANCELADO'` ("Ahora no" o Esc) o con `'OCUPADO'` (ya hay otra tarjeta abierta) |
| `App.mostrarVista(nombre)` | Cambia de vista (`'acceso'`, `'proveedores'`, `'encuesta'`, `'tablero'`) |
| `App.avisar(texto, tipo)` | Muestra un mensaje; `tipo`: `'ok'`, `'error'`, `'info'` |

```js
App.prePermiso('Cámara', 'Necesitamos tu foto para tu gafete digital.')
  .then(function () { return Camara.iniciar(video, 'user'); })
  .then(function () { /* mostrar botón capturar */ })
  .catch(function () { /* el usuario dijo que no: ofrecer otra opción */ });
```

## 8. `reglas.js` → objeto global `Reglas`

**Dueño:** Viridiana · Todas regresan `Promise<{ ok: boolean, motivo?: string, ... }>`.

| Función | Regla |
|---|---|
| `Reglas.validarCheckIn(folioBoleto, idSala)` | RN-01: si ya entró a esa sala hoy, `{ ok: false, motivo: 'DOBLE_CHECKIN', horaPrevia }` y guarda el intento como `duplicado_bloqueado` (D2, D5). Si el folio no está en el padrón, `{ ok: false, motivo: 'NO_EN_PADRON' }` |
| `Reglas.validarAforo(idSala)` | RN-02: si está llena, `{ ok: false, motivo: 'SALA_LLENA', aforoActual, cupoMaximo, salaAlterna }`; si la sala no existe, `motivo: 'SALA_NO_EXISTE'` (D4) |
| `Reglas.requiereFoto(asistente)` | RN-03: `{ ok: true, requiere, foto }`; `requiere` es `true` en alta en sitio o sin foto. Si ya se le tomó foto en un ingreso anterior, `requiere: false` y `foto` trae esa foto para reutilizarla |
| `Reglas.validarZona(puerta, posicion)` | RN-04: `validacionZona` = `dentro_zona`, `fuera_zona_descarga` o `plan_b_manual`, con `distanciaMetros` |
| `Reglas.requiereEvidencia(entrega, proveedor)` | RN-05: `{ ok: true, requiere, motivo }`; `motivo` = `INCOMPLETA`, `DANADA`, `CANTIDAD_MENOR` o `null` |

Funciones de apoyo que usan las vistas:

| Función | Regresa |
|---|---|
| `Reglas.registrarIngreso(folioBoleto, idSala, fotoGafeteBase64, metodoValidacion)` | `Promise<RegistroAcceso>`: guarda el ingreso válido en `outbox_accesos` como `pendiente` |
| `Reglas.aforoPorSala()` | `Promise<Array<{ idSala, nombreSala, aforoActual, cupoMaximo }>>` para el tablero |
| `Reglas.cargarEvento()` | `Promise<EventosYSalas>`: lee `./data/eventos.json` una vez y lo guarda en memoria |
| `Reglas.generarFolio(prefijo)` | `string` con formato `PREFIJO-timestamp-NNNN` (`CHK`, `DUP`, `LOG`, `ENC`) |

Notas:

- **Alta en sitio (RN-01 y RN-03):** la vista de Acceso primero guarda a la persona nueva en `padron_asistentes` (`DB.guardar`) y después llama a `validarCheckIn`. Así su folio también pasa por el bloqueo de doble check-in.
- **`yaIngreso: true` en el padrón** (ingreso registrado antes, fuera de la app): se trata como ingreso previo en **todas** las salas y sin hora conocida (`horaPrevia: null`). Es a propósito: es el caso que describe el enunciado.
- **RN-04:** `validarZona` manda a `plan_b_manual` cualquier `posicion` que no sea un objeto con `lat` numérico (`'TIMEOUT'`, `'DENEGADO'`, `'NO_DISPONIBLE'`, `'CANCELADO'` o `null`).

---

## 9. Modelo de datos

### `EventosYSalas` · `data/eventos.json`

| Campo | Tipo |
|---|---|
| `idEvento`, `nombreEvento`, `fecha`, `sede` | string |
| `salas[]` | `{ idSala, nombreSala, cupoMaximo, aforoActual }` |
| `puertasAcceso[]` | `{ idPuerta, nombrePuerta, latitudRef, longitudRef, esInteriorSinGPS }` |

### `Asistentes` · `data/asistentes.json` → `padron_asistentes`

`folioBoleto`, `nombreCompleto`, `correo`, `tipoPase` (`general` · `vip` · `ponente`), `fotoCredencialBase64`, `yaIngreso`

### `ProveedoresLogistica` · `data/proveedores.json` → `proveedores_logistica`

`idProveedor`, `empresa`, `contacto`, `recursoEntregado` (`audiovisual` · `mobiliario` · `catering`), `cantidadPactada`, `horaPactada`

### `RegistroAcceso` → `outbox_accesos`

`folioCheckIn`, `folioBoleto`, `idSala`, `timestampIngreso`, `fotoGafeteBase64`, `metodoValidacion` (`padron_local` · `alta_sitio`), `estatusSync`

### `EntregaLogisticaYEvaluacion` → `outbox_logistica_encuestas`

`folioRegistro`, `tipoRegistro` (`recepcion_proveedor` · `encuesta_salida`), `idProveedor`, `cantidadRecibida`, `condicionEntrega` (`completa` · `incompleta` · `danada`), `coordenadasPuerta` (`{ lat, lng, precisionMetros }`), `evidenciaFotoBase64`, `calificacionEstrellas` (1–5), `estatusSync`

Campos extra de `encuesta_salida`: `comentario` (opcional, máx. 200 caracteres) y `timestamp` (fecha ISO de la respuesta).

Campos de la zona de descarga (D3): `validacionZona` (`dentro_zona` · `fuera_zona_descarga` · `plan_b_manual`), `andenManual`.

### Folios

Formato sugerido para que no choquen entre teléfonos: `PREFIJO-timestamp-aleatorio`, por ejemplo `CHK-1733356800000-4821` o `LOG-...`. El folio viaja a la API para detectar reenvíos.
