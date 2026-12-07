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

## Cómo probarla localmente

Los Service Workers necesitan `localhost` o HTTPS. Desde la raíz del repo:

```bash
python -m http.server 8080
# abrir http://localhost:8080
```
