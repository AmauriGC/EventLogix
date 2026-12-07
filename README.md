# EventLogix

> PWA *offline-first* de acreditación, control de acceso y logística para eventos masivos.
> Materia: **Desarrollo de Aplicaciones Web Progresivas (PWA)** · UTEZ · 10A

| | |
|---|---|
| **Repositorio** | https://github.com/AmauriGC/EventLogix |
| **App (GitHub Pages · entrega oficial)** | https://amaurigc.github.io/EventLogix/ |
| **App (servidor del equipo)** | https://eventlogix.duckdns.org/ |
| **Guía de estudio del equipo** | https://amaurigc.github.io/Presentacion-Ergon/eventlogix/ |
| **Estado** | 📄 Fase 0: documentación y organización del equipo |

> Las dos URLs se activan cuando exista el primer `index.html` en `main` y `prod`. Detalle en [`docs/despliegue.md`](./docs/despliegue.md).

### Ramas

| Rama | Rol |
|---|---|
| `develop` | **Trunk**: aquí se integra el trabajo diario (rama por defecto) |
| `main` | Versión estable → GitHub Pages |
| `prod` | Versión en el servidor → Jenkins |

---

## ¿Qué problema resuelve?

En congresos y ferias la red se satura y el registro se detiene. EventLogix permite que el staff siga trabajando **sin internet**:

- **Acceso en puerta:** valida boletos contra un padrón guardado en el teléfono y bloquea el doble check-in.
- **Credencial digital en sitio:** toma la foto con la cámara frontal y genera el gafete.
- **Recepción de proveedores:** registra entregas con GPS (o andén manual) y foto de evidencia con la cámara trasera.
- **Encuesta de salida:** modo kiosco que se reinicia solo.
- **Tablero:** aforo por sala, incidencias, satisfacción y pendientes de sincronizar.

Todo lo que se captura sin red se guarda en **IndexedDB** (patrón Outbox) y se envía solo con **Background Sync** cuando vuelve la conexión.

## Reglas que no se rompen

1. **JavaScript vanilla al 100 %.** Sin frameworks ni Workbox, Dexie, PouchDB o idb.
2. **Cero `async` / `await`.** Solo `new Promise()`, `.then()`, `.catch()` y `Promise.all()`.
3. **Rutas relativas `./`** en todo, para que funcione en GitHub Pages y en el servidor.
4. **Ningún permiso al abrir la app.** Cámara y GPS solo después de la tarjeta de pre-permiso.

## Equipo

| Integrante | Módulo |
|---|---|
| Francisco Cereth Alarcon | 1 · Arquitectura base, Cache API e instalabilidad |
| Maximiliano Torres Ménez | 2 · Persistencia IndexedDB y patrón Outbox |
| Cristian Amauri Gonzaga Castañeda | 3 · Background Sync, cámara y GPS |
| Viridiana Portilla Palestina | 4 · Reglas de negocio, anti-duplicidad y tablero |

## Documentación

| Documento | Para qué sirve |
|---|---|
| [`AGENTS.md`](./AGENTS.md) | **Lo primero que lee cualquier IA** (y buen resumen para personas): reglas del profe, arquitectura y Git |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md) | **Léanlo primero.** Guía rápida: configuración inicial y el flujo en un minuto |
| [`docs/git/`](./docs/git/) | Flujo de Git completo, convención de commits y qué no subir (como en Ergon) |
| [`docs/plan-de-trabajo.md`](./docs/plan-de-trabajo.md) | Reparto, fases y tareas de cada integrante |
| [`docs/contratos.md`](./docs/contratos.md) | Estructura de carpetas, funciones que expone cada módulo y modelo de datos |
| [`docs/despliegue.md`](./docs/despliegue.md) | Ambientes, ramas que se publican y qué cuidar para que funcione en Pages y en el servidor |
| [`docs/defensa.md`](./docs/defensa.md) | Guion de la demo y preguntas probables por módulo |
| [`docs/enunciado.md`](./docs/enunciado.md) | Requerimientos originales del profe |

## Estructura planeada

```
├── index.html            App Shell
├── manifest.json
├── sw.js                 Caché + sync
├── css/styles.css
├── icons/                192, 512 y apple-touch-icon
├── data/                 JSON de prueba (eventos, asistentes, proveedores)
├── js/                   Módulos (ver docs/contratos.md)
└── docs/                 Documentación del equipo
```

## Secciones técnicas (se llenan durante el desarrollo)

Estas secciones las pide el entregable. Cada dueño completa la suya en su PR:

- **Estrategias de caché** · Francisco
- **Esquema de Object Stores** · Maximiliano
- **Sincronización y hardware** · Cristian
- **Reglas de negocio (RN-01 a RN-07)** · Viridiana

## Estrategias de caché

Módulo 1 · Francisco · código en [`sw.js`](./sw.js) (eventos `install`, `activate` y `fetch`) y registro en [`js/app.js`](./js/app.js).

El Service Worker guarda la app en la **Cache API** para que abra y valide en puerta **sin internet**. Cada tipo de archivo usa la estrategia que conviene a qué tan seguido cambia.

### Las cachés

| Caché | Qué guarda | Estrategia | Cuándo se renueva |
|---|---|---|---|
| `eventlogix-shell-vN` | HTML, CSS, JS, `manifest.json` e iconos (`ARCHIVOS_SHELL`) | **Cache First** | Al subir `CACHE_VERSION` |
| `eventlogix-datos` | `data/eventos.json`, `asistentes.json` y `proveedores.json` | **Cache First con TTL** | Cuando caduca cada archivo |
| *(pendiente, #8)* | Respuestas del tablero (`GET` a la API) | **Network First**, máximo 30 entradas (FIFO) | En cada consulta con red |

Las peticiones que no son `GET` o que van a otro dominio (los `POST` del sync a MockAPI) **no pasan por la caché**: van directo a la red.

### App Shell: Cache First

```
petición ──▶ ¿está en caché? ── sí ──▶ responde al instante (sin red)
                   │ no
                   ▼
                red ──▶ falla ──▶ si es una página: index.html guardado
```

- En `install` se precargan todos los archivos de `ARCHIVOS_SHELL` con `cache.addAll()`, que es **todo o nada**: si falta uno, la instalación falla y se queda el SW anterior en lugar de uno con la caché incompleta.
- `self.skipWaiting()` y `self.clients.claim()` hacen que la versión nueva tome el control sin cerrar las pestañas.

### Datos del evento: Cache First con TTL

El padrón y el catálogo tienen que estar en el teléfono antes de abrir la puerta, pero no deben quedarse viejos para siempre. Por eso cada respuesta se guarda con el header **`x-sw-timestamp`** (la hora en que se guardó) y caduca según el archivo:

| Archivo | TTL | Por qué |
|---|---|---|
| `eventos.json` | 24 h | Salas y puertas casi no cambian durante el evento |
| `proveedores.json` | 24 h | Las entregas se pactan con anticipación |
| `asistentes.json` | 12 h | El padrón cambia más (altas y bajas de último momento) |

```
¿hay copia y no ha caducado? ── sí ──▶ responde desde la caché
          │ no
          ▼
        red ── OK ──▶ guarda con x-sw-timestamp nuevo y responde
          │
          ├── 404/500 ──▶ copia caducada si hay; si no, el error real
          └── sin red ──▶ copia caducada si hay
```

**Sin red se usa la copia aunque haya caducado:** es mejor validar en puerta con el padrón de ayer que no poder validar. El TTL solo aplica a la carpeta `./data/` de la app (se calcula con `self.registration.scope`).

### Versiones y limpieza (`activate`)

- `CACHE_VERSION` (por ejemplo `'v6'`) forma el nombre `eventlogix-shell-v6`. **Se sube cada vez que cambia un archivo de `ARCHIVOS_SHELL`**: así el navegador detecta un `sw.js` distinto, instala la caché nueva y borra la vieja.
- En `activate` se borran **solo** las cachés que empiezan con `eventlogix-` y no son la actual. El dominio `amaurigc.github.io` se comparte con otras PWAs y la Cache Storage es por dominio: borrar "todo lo que no sea la actual" también borraría las de ellas.
- `eventlogix-datos` no lleva versión y `activate` no la borra: cada archivo caduca por su propio TTL.

### Instalación

- **Android/Chrome:** se captura `beforeinstallprompt` con `preventDefault()` y se muestra un botón propio **"Instalar"** que llama a `prompt()`. El listener se registra al cargar el script para no perder el evento.
- **iPhone/Safari:** no existe `beforeinstallprompt`. Se muestra una guía "Compartir → Agregar a inicio" y las etiquetas `apple-touch-icon` y `apple-mobile-web-app-capable` hacen que abra sin la barra del navegador.
- `manifest.json` usa `start_url: "./index.html"` y `scope: "./"`, con rutas relativas para funcionar dentro de la subcarpeta de GitHub Pages.

### Cómo probarlo

```bash
python -m http.server 8080
# abrir http://localhost:8080
```

1. DevTools → **Application → Service Workers**: activo, con alcance `http://localhost:8080/`.
2. **Application → Cache Storage**: `eventlogix-shell-vN` con los archivos del shell y, después de cargar el padrón, `eventlogix-datos` con los JSON (cada uno con su `x-sw-timestamp`).
3. **Network → Offline** y recargar: la app abre completa desde la caché.
4. Al programar, activar **Update on reload** en Service Workers para ver los cambios sin subir la versión.

## Esquema de Object Stores

Módulo 2 · Maximiliano · código en [`js/db-helper.js`](./js/db-helper.js) · contrato en [`docs/contratos.md`](./docs/contratos.md#3-db-helperjs--objeto-global-db).

Todo lo que la app captura sin red vive en **IndexedDB**, en la base `eventlogix-db` (versión 1). El prefijo `eventlogix-` evita choques con otras PWAs del mismo dominio en GitHub Pages.

### Los 4 stores

| Store | `keyPath` | Índices | Qué guarda |
|---|---|---|---|
| `padron_asistentes` | `folioBoleto` | — | Copia local de `data/asistentes.json` (catálogo) |
| `proveedores_logistica` | `idProveedor` | — | Copia local de `data/proveedores.json` (catálogo) |
| `outbox_accesos` | `folioCheckIn` | `folioBoleto`, `idSala`, `estatusSync` | Check-ins capturados en sitio (`RegistroAcceso`) |
| `outbox_logistica_encuestas` | `folioRegistro` | `tipoRegistro`, `estatusSync` | Recepciones de proveedor y encuestas (`EntregaLogisticaYEvaluacion`) |

Los dos primeros son **catálogo**: se cargan una vez y solo se leen. Los dos **outbox** son la cola de lo que falta por enviar a la API. Los índices llevan el nombre del campo que indexan y no son únicos. IndexedDB no obliga a declarar todos los campos, así que agregar un campo al modelo (por ejemplo `validacionZona`, propuesta D3) no cambia el esquema.

### Patrón Outbox y estados de `estatusSync`

Cada registro nuevo se guarda primero en su outbox como `pendiente`. Cuando vuelve la red, el sync lee los pendientes, los envía uno por uno y los marca como `sincronizado`.

```
             ┌─────────────┐  sync OK   ┌───────────────┐
 nuevo ────▶ │  pendiente  │ ─────────▶ │ sincronizado  │  🔒 ya no se edita (RN-07)
             └─────────────┘            └───────────────┘
 intento duplicado ──▶ duplicado_bloqueado   (bitácora local; el sync lo ignora · propuesta D2)
```

### Funciones de `DB`

Todas regresan una Promesa y no tocan el DOM.

| Función | Regresa | Notas |
|---|---|---|
| `DB.abrir()` | `IDBDatabase` | Abre `eventlogix-db` y crea los stores en `onupgradeneeded`. Reutiliza una sola conexión |
| `DB.guardar(store, objeto)` | la clave | `put`: inserta o reemplaza |
| `DB.obtener(store, clave)` | objeto o `undefined` | Si no existe resuelve `undefined`, no es un error |
| `DB.obtenerTodos(store)` | arreglo | Vacío si no hay nada |
| `DB.buscarPorIndice(store, indice, valor)` | arreglo | Rechaza si `valor` es `undefined` o `null` (IndexedDB devolvería toda la tabla) |
| `DB.pendientes(store)` | arreglo | Solo `estatusSync === 'pendiente'`; ignora `sincronizado` y `duplicado_bloqueado`. Solo en los outbox |
| `DB.marcarSincronizado(store, clave)` | registro actualizado | Pone `estatusSync: 'sincronizado'` y `fechaSync` (ISO 8601). Si ya lo estaba, no cambia la fecha. Rechaza si es `duplicado_bloqueado` |
| `DB.actualizar(store, objeto)` | la clave | **Rechaza si el registro guardado ya está `sincronizado` (RN-07)**; también si no existe. Conserva el `estatusSync` guardado |
| `DB.cargarPadron(rutaBase)` | `{ asistentes, proveedores }` | Lee los JSON de `rutaBase` (por defecto `./data/`) y los guarda; todo o nada |

### Decisiones de diseño

- **Se resuelve en `tx.oncomplete`, no en `request.onsuccess`.** `onsuccess` avisa cuando se ejecutó la operación, antes de confirmar la transacción; `oncomplete`, cuando los datos ya quedaron guardados. Si la transacción se aborta, la Promesa rechaza en `tx.onerror` o `tx.onabort`.
- **Los stores solo se crean en `onupgradeneeded`**, que corre al crear la base o al subir la versión. Si un store ya existe no se vuelve a crear. Para agregar un store nuevo basta subir `VERSION_BD`; para agregar un índice a un store que ya existe habría que ampliar `_crearStores`.
- **RN-07 se revisa sobre lo guardado, no sobre lo que llega.** `actualizar` lee el registro y escribe dentro de la misma transacción, así nadie puede colar un cambio entre las dos cosas, y mandar `estatusSync: 'pendiente'` en el objeto no evita el bloqueo.
- **`cargarPadron` es todo o nada.** Valida los dos archivos antes de escribir y guarda ambos stores en una sola transacción. Se puede repetir sin duplicar (usa `put`), pero no borra lo que ya no venga en el JSON.
- **Funciona en la página y en el Service Worker.** No usa `document` ni `window`; todo cuelga de `self`. En `sw.js` se carga en el nivel superior con `importScripts('./js/db-helper.js')` y se usa como `self.DB`. Página y SW comparten la misma base.

### Cómo probar el módulo

Desde la raíz del repo:

```bash
python3 -m http.server 8080
# abrir http://localhost:8080/pruebas/db.html
```

[`pruebas/db.html`](./pruebas/db.html) tiene un botón por función y una bitácora con lo que regresó cada una o el error con el que rechazó. La página llama `DB.cargarPadron('../data/')` porque está en una subcarpeta; mostrará error mientras no existan los JSON. Comparte origen con la app, así que **"Borrar base de datos" borra la base real** (antes pide confirmación e indica cuántos registros pendientes se perderían).

![Página de prueba de DB: parámetros, un botón por función y la bitácora](./docs/img/db-prueba-botones.jpg)

El botón **Demo RN-07** guarda un acceso, lo marca como sincronizado e intenta editarlo; la edición queda bloqueada:

![Demo RN-07: el registro sincronizado ya no se puede editar](./docs/img/db-demo-rn07.jpg)

## Reglas de negocio (RN-01 a RN-07)

Módulo 4 · Viridiana · código en [`js/reglas.js`](./js/reglas.js) y [`js/vistas/`](./js/vistas/) · contrato en [`docs/contratos.md`](./docs/contratos.md#8-reglasjs--objeto-global-reglas) · enunciado en [`docs/enunciado.md`](./docs/enunciado.md).

`Reglas` **no toca el DOM**: cada función decide y regresa una Promesa con `{ ok, motivo, ... }`; la vista muestra el resultado. Todo se calcula con lo que ya está en el teléfono (IndexedDB y `data/eventos.json`), así que funciona sin red.

### Dónde vive cada regla

| Regla | Qué hace | Dónde vive | Estado |
|---|---|---|---|
| **RN-01** Doble check-in | Busca el folio en `padron_asistentes` y sus ingresos en `outbox_accesos`. Un folio entra **una vez por sala por día** (D5: turno = día local). El intento bloqueado se guarda como `duplicado_bloqueado` (D2) | `Reglas.validarCheckIn` | ✅ |
| **RN-02** Aforo por sala | Bloquea si `aforoActual >= cupoMaximo` y sugiere una sala alterna con lugar (D4) | `Reglas.validarAforo`, `Reglas.aforoPorSala` (tablero) | ✅ |
| **RN-03** Credencial en sitio | Pide foto en alta en sitio o si el asistente no tiene foto. La alta se guarda primero en `padron_asistentes`; la cámara `user` se abre después de `App.prePermiso` | `Reglas.requiereFoto` + vista Acceso | Regla ✅ · vista en progreso |
| **RN-04** Zona de descarga | Puerta exterior: más de **100 m** = `fuera_zona_descarga`. Puerta techada (`esInteriorSinGPS`) o **cualquier error de GPS** = Plan B manual (andén) | `Reglas.validarZona` · la vista de proveedores es de Cristian (D1) | ✅ |
| **RN-05** Evidencia de incidencia | Exige foto si la entrega es `incompleta`, `danada` o llegó menos de lo pactado; cámara `environment` | `Reglas.requiereEvidencia` (la vista la llama, D1) | ✅ |
| **RN-06** Compresión | `<canvas>` a 600 px (retratos) y 800 px (logística), JPEG 0.7, antes de guardar | `js/camera-helper.js` · Cristian | Referencia |
| **RN-07** Kiosco e inmutabilidad | La encuesta se guarda en el outbox y se reinicia sola a los 3 s. Lo `sincronizado` ya no se edita | `js/vistas/encuesta.js` · `DB.actualizar` (Maximiliano) | ✅ |

**Plan B con cualquier error de GPS.** `Geo.obtenerPosicion` rechaza con un texto (`'TIMEOUT'`, `'DENEGADO'`, `'NO_DISPONIBLE'`, `'CANCELADO'`). `validarZona` manda a `plan_b_manual` toda posición que no traiga `lat` numérico, incluido `null`: un texto no tiene `.lat`, la distancia daría `NaN` y `NaN > 100` es `false`, o sea "dentro de zona" sin GPS.

### Motivos que regresan las reglas

| Resultado | Regla | Qué significa |
|---|---|---|
| `motivo: 'NO_EN_PADRON'` | RN-01 | El folio no está en el padrón local |
| `motivo: 'DOBLE_CHECKIN'` | RN-01 | Ya entró hoy a esa sala (o trae `yaIngreso: true` del padrón). Trae `horaPrevia` para la alerta roja (`null` si vino del padrón) |
| `motivo: 'SALA_LLENA'` | RN-02 | `aforoActual >= cupoMaximo`. Trae `salaAlterna` (la primera con lugar) o `null` |
| `motivo: 'SALA_NO_EXISTE'` | RN-02 | El `idSala` no está en `eventos.json` |
| `requiere: true` | RN-03 | Alta en sitio o asistente sin `fotoCredencialBase64`: hay que tomar retrato |
| `validacionZona: 'dentro_zona'` | RN-04 | A 100 m o menos de la puerta; trae `distanciaMetros` |
| `validacionZona: 'fuera_zona_descarga'` | RN-04 | A más de 100 m (`ok: false`); trae `distanciaMetros` |
| `validacionZona: 'plan_b_manual'` | RN-04 | Puerta interior o sin posición: se pide el número de andén |
| `motivo: 'INCOMPLETA'` · `'DANADA'` · `'CANTIDAD_MENOR'` | RN-05 | Incidencia que exige foto de evidencia (`motivo: null` si no hay) |

### Anti-duplicidad sin internet (RN-01)

El ingreso se guarda en `outbox_accesos` **en cuanto se acepta**, antes de sincronizar. Por eso el teléfono puede detectar el segundo intento sin preguntarle a la API:

1. `validarCheckIn(folioBoleto, idSala)` busca el folio en `padron_asistentes`. Si no está: `NO_EN_PADRON`.
2. Lee sus ingresos con `DB.buscarPorIndice('outbox_accesos', 'folioBoleto', folio)`; cuentan los `pendiente` y los `sincronizado`.
3. Se queda con los de **la misma sala**, **de hoy** (fecha local, no UTC, para que un ingreso de noche no cambie de día) y que **no** sean `duplicado_bloqueado`.
4. Si hay alguno, o el padrón trae `yaIngreso: true`: guarda el intento como `DUP-...` con `duplicado_bloqueado` (bitácora, el sync lo ignora) y regresa `DOBLE_CHECKIN` con `horaPrevia`.
5. Si no hay: la vista revisa el aforo y llama `registrarIngreso`, que guarda `CHK-...` como `pendiente`. El siguiente escaneo del mismo folio ya lo encuentra en el paso 2.

### Aforo offline (RN-02)

```
aforo de la sala = sala.aforoActual (eventos.json)
                 + ingresos de hoy en outbox_accesos con ese idSala (sin duplicado_bloqueado)

aforo < cupoMaximo  ──▶ ok
aforo >= cupoMaximo ──▶ SALA_LLENA + salaAlterna (la primera con lugar, o null)
```

`aforoPorSala()` hace la misma cuenta para todas las salas con `Promise.all`; el tablero la usa para sus barras.

### Datos de prueba para la demo

| Dato | Archivo | Qué demuestra |
|---|---|---|
| `BOL-0001` (con foto) | `asistentes.json` | Entra sin cámara; al escanearlo otra vez en la misma sala: `DOBLE_CHECKIN` con la hora |
| `BOL-0002` (sin foto) | `asistentes.json` | `requiereFoto` → `requiere: true` (RN-03) |
| `SALA-C` (cupo 2) | `eventos.json` | Dos folios distintos entran; el tercero: `SALA_LLENA` con `salaAlterna` `SALA-A` |
| `MUE-01` (exterior) | `eventos.json` | Desde el salón: `dentro_zona` con `distanciaMetros` |
| `MUE-02` (`esInteriorSinGPS: true`) | `eventos.json` | `plan_b_manual` sin pedir GPS |
| `PRV-04` (4 pantallas pactadas) | `proveedores.json` | Recibir 3: `CANTIDAD_MENOR`, exige foto (RN-05) |

Todo se puede probar con **Network → Offline** en DevTools: las reglas solo leen IndexedDB y `eventos.json` en caché.

## Cómo probarla localmente

Los Service Workers necesitan `localhost` o HTTPS. Desde la raíz del repo:

```bash
python -m http.server 8080
# abrir http://localhost:8080
```
